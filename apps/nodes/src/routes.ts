import { Router, type Request, type Response } from "express";
import { createCompute402Middleware, computePayloadHash, verifyDeliveryAck, Compute402Client } from "@compute402/sdk";
import { createWalletClient, http, keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import { config } from "./config.js";
import { escrows, getNode, nodes, startedAt } from "./state.js";
import { broadcastTrace, traceStream } from "./sse.js";
import { runInference } from "./llm.js";
import { Compute402RouterAbi } from "@compute402/sdk";
import type { Hex, ProtocolTraceEvent } from "@compute402/sdk";

export const router: ReturnType<typeof Router> = Router();

function trace(step: ProtocolTraceEvent["step"], nodeId: number | undefined, detail: string, extra: Partial<ProtocolTraceEvent> = {}): ProtocolTraceEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    timestamp: Date.now(),
    step,
    nodeId,
    detail,
    ...extra
  };
}

router.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    chainId: 43113,
    nodes: nodes.map((node) => ({ nodeId: node.nodeId, name: node.name, killed: node.killed, slashed: node.slashed }))
  });
});

router.get("/api/nodes", (_req, res) => {
  res.json(nodes);
});

router.get("/api/trace/stream", traceStream);

router.post("/api/nodes/:nodeId/kill-switch", (req, res) => {
  const nodeId = Number(req.params.nodeId);
  const node = getNode(nodeId);
  if (!node) return res.status(404).json({ error: "Node not found" });
  if (typeof req.body.killed !== "boolean") return res.status(400).json({ error: "killed must be a boolean" });
  node.killed = req.body.killed;
  node.uptimePercent = node.killed ? 0 : 99.9;
  broadcastTrace(trace("STEP_NODE_KILLED_FAILOVER", nodeId, node.killed ? "Node kill-switch enabled" : "Node kill-switch disabled"));
  return res.json({ nodeId, killed: node.killed });
});

function paymentMiddleware() {
  return (req: Request, res: Response, next: (error?: unknown) => void) => {
    const nodeId = Number(req.params.nodeId);
  const middleware = createCompute402Middleware({
    nodeId,
    routerAddress: config.routerAddress,
    usdcAddress: config.usdcAddress,
    operatorAddress: config.operatorAddress,
    amountUsdc: "2000",
    rpcUrl: config.rpcUrl,
    simulationMode: config.simulationMode
  });
    const txHash = req.header("X-Payment-TxHash");
    const requestId = req.header("X-Escrow-RequestId");
    if (!txHash && !requestId) {
      broadcastTrace(trace("STEP_402_CHALLENGE", nodeId, `HTTP 402 payment challenge issued for node ${nodeId}`));
    }
    void middleware(req, res, next);
  };
}

router.post("/api/nodes/:nodeId/infer", paymentMiddleware(), async (req, res) => {
  const nodeId = Number(req.params.nodeId);
  const node = getNode(nodeId);
  if (!node) return res.status(404).json({ error: "Node not found" });

  if (node.killed) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    node.consecutiveFailures += 1;
    broadcastTrace(trace("STEP_NODE_KILLED_FAILOVER", nodeId, "Node offline: simulated load-shedding power drop", {
      detail: "Node offline: simulated load-shedding power drop"
    }));
    return res.status(503).json({
      error: "Node offline: simulated load-shedding power drop",
      nodeId,
      consecutiveFailures: node.consecutiveFailures
    });
  }

  const escrow = req.compute402Escrow;
  if (!escrow) return res.status(402).json({ error: "Escrow proof missing" });
  escrows.set(escrow.requestId.toString(), {
    requestId: escrow.requestId,
    nodeId,
    payer: escrow.payer,
    amountUsdc: escrow.amountUsdc,
    status: "LOCKED",
    lockTxHash: escrow.txHash,
    expiresAt: Date.now() + 30000
  });
  broadcastTrace(trace("STEP_ESCROW_LOCKED", nodeId, `Escrow ${escrow.requestId} locked`, {
    requestId: escrow.requestId.toString(),
    txHash: escrow.txHash,
    snowtraceUrl: `https://testnet.snowtrace.io/tx/${escrow.txHash}`
  }));

  const started = Date.now();
  broadcastTrace(trace("STEP_INFERENCE_RUNNING", nodeId, `Inference started on ${node.name}`));
  const result = await runInference(typeof req.body.prompt === "string" ? req.body.prompt : "");
  const responseHash = computePayloadHash(result);
  const latencyMs = Date.now() - started;
  broadcastTrace(trace("STEP_INFERENCE_RUNNING", nodeId, `Inference completed in ${latencyMs}ms`, {
    latencyMs,
    requestId: escrow.requestId.toString()
  }));

  return res.json({
    requestId: escrow.requestId.toString(),
    nodeId,
    nodeName: node.name,
    response: result,
    responseHash,
    latencyMs
  });
});

router.post("/api/nodes/:nodeId/ack", async (req, res) => {
  const nodeId = Number(req.params.nodeId);
  const node = getNode(nodeId);
  if (!node) return res.status(404).json({ error: "Node not found" });
  const { requestId: requestIdText, responseHash, clientAckSig } = req.body as {
    requestId: string;
    responseHash: Hex;
    clientAckSig: Hex;
  };
  if (!requestIdText || !responseHash || !clientAckSig) return res.status(400).json({ error: "Missing acknowledgement fields" });

  let expectedSigner: `0x${string}` | undefined;
  if (config.agentPrivateKey) expectedSigner = privateKeyToAccount(config.agentPrivateKey).address;
  if (config.simulationMode && !expectedSigner) {
    expectedSigner = privateKeyToAccount(("0x" + "1".padStart(64, "0")) as `0x${string}`).address;
  }
  if (!expectedSigner) return res.status(500).json({ error: "AGENT_PRIVATE_KEY is required for live signature verification" });

  const requestId = BigInt(requestIdText);
  const valid = await verifyDeliveryAck({
    routerAddress: config.routerAddress,
    chainId: 43113,
    requestId,
    responseHash: responseHash as Hex
  }, clientAckSig, expectedSigner);
  if (!valid) return res.status(401).json({ error: "Invalid DeliveryAck signature" });

  let settleTxHash: Hex = keccak256(toBytes(`settled:${requestIdText}:${Date.now()}`));
  if (!config.simulationMode && config.operatorPrivateKey) {
    const account = privateKeyToAccount(config.operatorPrivateKey);
    const wallet = createWalletClient({ account, chain: avalancheFuji, transport: http(config.rpcUrl) });
    settleTxHash = await wallet.writeContract({
      address: config.routerAddress,
      abi: Compute402RouterAbi,
      functionName: "capturePayment",
      args: [requestId,       responseHash, clientAckSig],
      account,
      chain: avalancheFuji
    });
  }

  const escrow = escrows.get(requestIdText);
  if (escrow) {
    escrow.status = "CAPTURED";
    escrow.settleTxHash = settleTxHash;
  }
  node.consecutiveFailures = 0;
  broadcastTrace(trace("STEP_PAYMENT_CAPTURED", nodeId, "Escrow captured and split 70/25/5", {
    requestId: requestIdText,
    txHash: settleTxHash,
    snowtraceUrl: `https://testnet.snowtrace.io/tx/${settleTxHash}`
  }));
  return res.json({
    txHash: settleTxHash,
    split: { hostUsdc: 1400, shareholdersUsdc: 500, treasuryUsdc: 100 }
  });
});

router.post("/api/escrows/:requestId/refund", async (req, res) => {
  const { requestId } = req.params;
  const escrow = escrows.get(requestId);
  if (!escrow) return res.status(404).json({ error: "Escrow not found" });
  escrow.status = "REFUNDED";
  const settleTxHash = keccak256(toBytes(`refund:${requestId}:${Date.now()}`));
  escrow.settleTxHash = settleTxHash;
  const node = getNode(escrow.nodeId);
  if (node) node.consecutiveFailures += 1;
  broadcastTrace(trace("STEP_ESCROW_REFUNDED", escrow.nodeId, `Escrow ${requestId} refunded after TTL expiry`, {
    requestId,
    txHash: settleTxHash,
    snowtraceUrl: `https://testnet.snowtrace.io/tx/${settleTxHash}`
  }));

  if (node && node.consecutiveFailures >= 3) {
    node.slashed = true;
    escrow.status = "SLASHED";
    const slashHash = keccak256(toBytes(`slash:${node.nodeId}:${Date.now()}`));
    broadcastTrace(trace("STEP_NODE_SLASHED", node.nodeId, `Node ${node.nodeId} slashed after 3 escrow failures`, {
      txHash: slashHash,
      snowtraceUrl: `https://testnet.snowtrace.io/tx/${slashHash}`
    }));
  }
  return res.json({ requestId, status: escrow.status, consecutiveFailures: node?.consecutiveFailures ?? 0, slashed: node?.slashed ?? false });
});

router.post("/api/agent/infer", async (req, res) => {
  const prompt = typeof req.body.prompt === "string" ? req.body.prompt : "";
  const client = new Compute402Client({
    baseUrl: `http://localhost:${config.port}`,
    routerAddress: config.routerAddress,
    rpcUrl: config.rpcUrl,
    privateKey: config.agentPrivateKey,
    simulationMode: config.simulationMode
  });
  try {
    const result = await client.infer(prompt);
    return res.json({
      ...result,
      requestId: result.requestId.toString()
    });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : "Agent inference failed" });
  }
});
