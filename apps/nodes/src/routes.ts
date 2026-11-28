import { Router, type Request, type Response } from "express";
import {
  Compute402Client,
  Compute402RouterAbi,
  FUJI_DEPLOYMENTS,
  NodeRegistryAndVaultAbi,
  captureCompute402Payment,
  computePayloadHash,
  createCompute402Middleware,
  type Address,
  type Hex,
  type ProtocolTraceEvent
} from "@compute402/sdk";
import { createPublicClient, createWalletClient, http, isHex, keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import { config } from "./config.js";
import { escrows, getNode, leases, nodes, startedAt } from "./state.js";
import { broadcastTrace, traceStream } from "./sse.js";
import { runInference } from "./llm.js";
import {
  notifyNodeKilledForLeases,
  refundLeaseSession,
  serializeLease,
  startLeaseSession,
  stopLeaseSession,
  streamLeaseEvents
} from "./leaseEngine.js";

export const router: ReturnType<typeof Router> = Router();

function trace(
  step: ProtocolTraceEvent["step"],
  nodeId: number | undefined,
  detail: string,
  extra: Partial<ProtocolTraceEvent> = {}
): ProtocolTraceEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    timestamp: Date.now(),
    step,
    nodeId,
    detail,
    ...extra
  };
}

function isBytes32Hex(value: string | undefined): value is Hex {
  return Boolean(value && isHex(value) && value.length === 66);
}

function snowtraceTxUrl(txHash: Hex): string {
  return `${FUJI_DEPLOYMENTS.snowtraceBaseUrl}/tx/${txHash}`;
}

router.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    chainId: config.chainId,
    simulationMode: config.simulationMode,
    escrowTtlSeconds: config.escrowTtlSeconds,
    contracts: {
      router: config.routerAddress,
      leaseManager: config.leaseManagerAddress,
      registry: config.registryAddress,
      usdc: config.usdcAddress
    },
    epochDurationSeconds: config.epochDurationSeconds,
    heartbeatGraceSeconds: config.heartbeatGraceSeconds,
    nodes: nodes.map((node) => ({
      nodeId: node.nodeId,
      name: node.name,
      hourlyRateUsdc: node.hourlyRateUsdc,
      killed: node.killed,
      slashed: node.slashed,
      consecutiveFailures: node.consecutiveFailures
    }))
  });
});

router.get("/api/nodes", (_req, res) => {
  res.json(nodes);
});

router.get("/api/trace/stream", traceStream);
router.get("/events", traceStream);

router.post("/api/nodes/:nodeId/kill-switch", (req, res) => {
  const nodeId = Number(req.params.nodeId);
  const node = getNode(nodeId);
  if (!node) return res.status(404).json({ error: "Node not found" });
  if (typeof req.body.killed !== "boolean") return res.status(400).json({ error: "killed must be a boolean" });
  node.killed = req.body.killed;
  node.uptimePercent = node.killed ? 0 : 99.9;
  if (node.killed) {
    notifyNodeKilledForLeases(nodeId);
  }
  broadcastTrace(
    trace(
      "STEP_NODE_KILLED_FAILOVER",
      nodeId,
      node.killed ? `${node.name} kill-switch enabled` : `${node.name} kill-switch restored`
    )
  );
  return res.json({ nodeId, killed: node.killed });
});

// =============================================================================
// Sandboxed Hourly GPU Leasing Routes (Primary Protocol Model)
// =============================================================================

async function handleStartLease(req: Request, res: Response) {
  try {
    const body = req.body as {
      leaseId?: string;
      nodeId?: number;
      hours?: number;
      workloadType?: string;
      createTxHash?: string;
      renter?: Address;
      autoRefundOnPowerLoss?: boolean;
    };
    const leaseId: Hex = isBytes32Hex(body.leaseId)
      ? body.leaseId
      : keccak256(toBytes(`lease:${body.nodeId ?? 1}:${Date.now()}:${Math.random()}`));
    const nodeId = Number(body.nodeId ?? 1);
    const hours = Number(body.hours ?? 1);
    const workloadType = typeof body.workloadType === "string" && body.workloadType.trim()
      ? body.workloadType.trim()
      : "PyTorch LoRA Fine-Tune";

    const session = await startLeaseSession({
      leaseId,
      nodeId,
      hours,
      workloadType,
      createTxHash: isBytes32Hex(body.createTxHash) ? body.createTxHash : undefined,
      renter: body.renter,
      autoRefundOnPowerLoss: body.autoRefundOnPowerLoss
    });
    return res.json(serializeLease(session));
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Failed to start GPU lease" });
  }
}

async function handleRefundLease(req: Request, res: Response) {
  const leaseId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!isBytes32Hex(leaseId)) {
    return res.status(400).json({ error: "leaseId must be a valid bytes32 hex string" });
  }
  try {
    const txHash = (req.body as { txHash?: string } | undefined)?.txHash;
    const result = await refundLeaseSession(leaseId, isBytes32Hex(txHash) ? txHash : undefined);
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Failed to refund GPU lease" });
  }
}

async function handleStopLease(req: Request, res: Response) {
  const leaseId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!isBytes32Hex(leaseId)) {
    return res.status(400).json({ error: "leaseId must be a valid bytes32 hex string" });
  }
  try {
    const txHash = (req.body as { txHash?: string } | undefined)?.txHash;
    const result = await stopLeaseSession(leaseId, isBytes32Hex(txHash) ? txHash : undefined);
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Failed to stop GPU lease" });
  }
}

router.get(["/leases", "/api/leases"], (_req, res) => {
  res.json(Array.from(leases.values()).map(serializeLease));
});

router.get(["/leases/:id", "/api/leases/:id"], (req, res) => {
  const leaseId = req.params.id as Hex;
  const session = leases.get(leaseId);
  if (!session) return res.status(404).json({ error: "Lease not found" });
  return res.json(serializeLease(session));
});

router.get(["/leases/:id/stream", "/api/leases/:id/stream"], streamLeaseEvents);
router.post(["/leases/start", "/api/leases/start"], (req, res) => void handleStartLease(req, res));
router.post(["/leases/:id/refund", "/api/leases/:id/refund"], (req, res) => void handleRefundLease(req, res));
router.post(["/leases/:id/stop", "/api/leases/:id/stop"], (req, res) => void handleStopLease(req, res));

function paymentMiddleware() {
  return (req: Request, res: Response, next: (error?: unknown) => void) => {
    const nodeId = Number(req.params.nodeId);
    const middleware = createCompute402Middleware({
      nodeId,
      routerAddress: config.routerAddress,
      usdcAddress: config.usdcAddress,
      operatorAddress: config.operatorAddress,
      amountUsdc: "2000",
      escrowTtlSeconds: config.escrowTtlSeconds,
      rpcUrl: config.rpcUrl,
      relayerPrivateKey: config.operatorPrivateKey ?? config.agentPrivateKey,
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

  const escrow = req.compute402Escrow;
  if (!escrow) return res.status(402).json({ error: "Escrow proof missing" });

  // Always record the locked escrow and emit EscrowLocked BEFORE checking kill-switch
  // so failover refunds can look up the active escrow and broadcast EscrowRefunded after the 8s TTL.
  escrows.set(escrow.requestId, {
    requestId: escrow.requestId,
    nodeId,
    payer: escrow.payer,
    amountUsdc: escrow.amountUsdc,
    status: "LOCKED",
    lockTxHash: escrow.txHash,
    expiresAt: escrow.expiresAt ?? Date.now() + config.escrowTtlSeconds * 1000
  });

  broadcastTrace(
    trace("STEP_ESCROW_LOCKED", nodeId, `Escrow ${escrow.requestId.slice(0, 10)}… locked on ${node.name}`, {
      event: "EscrowLocked",
      requestId: escrow.requestId,
      txHash: escrow.txHash,
      snowtraceUrl: snowtraceTxUrl(escrow.txHash)
    })
  );

  if (node.killed) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    broadcastTrace(
      trace("STEP_NODE_KILLED_FAILOVER", nodeId, `${node.name} offline: simulated load-shedding power drop`, {
        requestId: escrow.requestId,
        txHash: escrow.txHash,
        snowtraceUrl: snowtraceTxUrl(escrow.txHash)
      })
    );
    return res.status(503).json({
      error: "Node offline: simulated load-shedding power drop",
      nodeId,
      requestId: escrow.requestId,
      consecutiveFailures: node.consecutiveFailures
    });
  }

  const started = Date.now();
  broadcastTrace(
    trace("STEP_INFERENCE_RUNNING", nodeId, `Inference started on ${node.name}`, {
      requestId: escrow.requestId
    })
  );
  const result = await runInference(typeof req.body.prompt === "string" ? req.body.prompt : "");
  const responseHash = computePayloadHash(result);
  const latencyMs = Date.now() - started;

  broadcastTrace(
    trace("STEP_INFERENCE_RUNNING", nodeId, `Inference completed in ${latencyMs}ms`, {
      latencyMs,
      requestId: escrow.requestId
    })
  );

  return res.json({
    requestId: escrow.requestId,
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

  const { requestId, responseHash, clientAckSig } = req.body as {
    requestId?: string;
    responseHash?: Hex;
    clientAckSig?: Hex;
  };
  if (!isBytes32Hex(requestId) || !isBytes32Hex(responseHash) || !clientAckSig) {
    return res.status(400).json({ error: "Missing or invalid bytes32 acknowledgement fields" });
  }

  const trackedEscrow = escrows.get(requestId);
  let expectedSigner: Address | undefined =
    trackedEscrow && trackedEscrow.payer !== "0x0000000000000000000000000000000000000000"
      ? trackedEscrow.payer
      : undefined;

  if (!expectedSigner && config.agentPrivateKey) {
    expectedSigner = privateKeyToAccount(config.agentPrivateKey).address;
  }
  if (!expectedSigner && config.simulationMode) {
    expectedSigner = privateKeyToAccount(("0x" + "1".padStart(64, "0")) as Hex).address;
  }
  if (!expectedSigner) {
    return res.status(500).json({ error: "Unable to resolve expected payer address for DeliveryAck verification" });
  }

  let settleTxHash: Hex;
  try {
    settleTxHash = await captureCompute402Payment({
      requestId,
      nodeId,
      responseHash,
      clientAckSig,
      expectedPayer: expectedSigner,
      routerAddress: config.routerAddress,
      rpcUrl: config.rpcUrl,
      relayerPrivateKey: config.operatorPrivateKey ?? config.agentPrivateKey,
      simulationMode: config.simulationMode
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "capturePayment failed";
    const status = message.includes("Invalid EIP-712") ? 401 : 502;
    return res.status(status).json({ error: message });
  }

  if (trackedEscrow) {
    trackedEscrow.status = "CAPTURED";
    trackedEscrow.settleTxHash = settleTxHash;
  }
  node.consecutiveFailures = 0;

  broadcastTrace(
    trace("STEP_PAYMENT_CAPTURED", nodeId, "Escrow captured and split 70% Host / 25% Shareholders / 5% Treasury", {
      event: "PaymentCaptured",
      requestId,
      txHash: settleTxHash,
      snowtraceUrl: snowtraceTxUrl(settleTxHash)
    })
  );

  return res.json({
    txHash: settleTxHash,
    snowtraceUrl: snowtraceTxUrl(settleTxHash),
    split: { hostUsdc: 1400, shareholdersUsdc: 500, treasuryUsdc: 100 }
  });
});

router.post("/api/escrows/:requestId/refund", async (req, res) => {
  const { requestId: rawRequestId } = req.params;
  if (!isBytes32Hex(rawRequestId)) {
    return res.status(400).json({ error: "requestId must be a valid bytes32 hex string" });
  }

  const escrow = escrows.get(rawRequestId);
  const node = escrow ? getNode(escrow.nodeId) : undefined;

  // Idempotent return if already refunded or slashed
  if (escrow && (escrow.status === "REFUNDED" || escrow.status === "SLASHED")) {
    return res.json({
      requestId: rawRequestId,
      txHash: escrow.settleTxHash,
      snowtraceUrl: escrow.settleTxHash ? snowtraceTxUrl(escrow.settleTxHash) : undefined,
      status: escrow.status,
      consecutiveFailures: node?.consecutiveFailures ?? 0,
      slashed: node?.slashed ?? false
    });
  }

  const bodyTxHash = (req.body as { txHash?: string } | undefined)?.txHash;
  let settleTxHash: Hex | undefined = isBytes32Hex(bodyTxHash) ? bodyTxHash : undefined;

  if (!config.simulationMode && !settleTxHash) {
    const relayerKey = config.operatorPrivateKey ?? config.agentPrivateKey;
    if (relayerKey) {
      try {
        const account = privateKeyToAccount(relayerKey);
        const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
        const walletClient = createWalletClient({ account, chain: avalancheFuji, transport: http(config.rpcUrl) });

        const [, , , expiresAtSec, status] = await publicClient.readContract({
          address: config.routerAddress,
          abi: Compute402RouterAbi,
          functionName: "escrows",
          args: [rawRequestId]
        });

        if (Number(status) === 1) {
          const latestBlock = await publicClient.getBlock();
          if (latestBlock.timestamp < expiresAtSec) {
            const waitSec = Math.min(10, Number(expiresAtSec - latestBlock.timestamp) + 1);
            await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
          }
          const txHash = await walletClient.writeContract({
            address: config.routerAddress,
            abi: Compute402RouterAbi,
            functionName: "refundExpired",
            args: [rawRequestId],
            account,
            chain: avalancheFuji
          });
          await publicClient.waitForTransactionReceipt({ hash: txHash });
          settleTxHash = txHash;
        }
      } catch {
        // Already refunded by client / demo-tx relayer on-chain
      }
    }
  }

  if (!settleTxHash && config.simulationMode) {
    settleTxHash = keccak256(toBytes(`refund:${rawRequestId}:${Date.now()}`));
  }

  if (!escrow && !settleTxHash && config.simulationMode) {
    return res.status(404).json({ error: "Escrow not found" });
  }

  if (escrow) {
    escrow.status = "REFUNDED";
    if (settleTxHash) escrow.settleTxHash = settleTxHash;
  }
  if (node) {
    node.consecutiveFailures += 1;
  }

  const resolvedNodeId = escrow?.nodeId ?? 1;
  broadcastTrace(
    trace("STEP_ESCROW_REFUNDED", resolvedNodeId, `Escrow ${rawRequestId.slice(0, 10)}… refunded after 8s TTL expiry`, {
      event: "EscrowRefunded",
      requestId: rawRequestId,
      txHash: settleTxHash,
      snowtraceUrl: settleTxHash ? snowtraceTxUrl(settleTxHash) : undefined
    })
  );

  if (node && node.consecutiveFailures >= 3 && !node.slashed) {
    let slashHash: Hex | undefined;
    if (config.simulationMode) {
      node.slashed = true;
      if (escrow) escrow.status = "SLASHED";
      slashHash = keccak256(toBytes(`slash:${node.nodeId}:${Date.now()}`));
      broadcastTrace(
        trace("STEP_NODE_SLASHED", node.nodeId, `Node ${node.nodeId} slashed 50% AVAX bond after 3 escrow failures`, {
          event: "NodeSlashed",
          txHash: slashHash,
          snowtraceUrl: snowtraceTxUrl(slashHash)
        })
      );
    } else if (config.operatorPrivateKey) {
      // Note: In Live Fuji mode, slashing remains callable permissionlessly via the UI "Slash Delinquent Node" button
      // unless auto-slash is triggered; check if already slashed on-chain to sync telemetry.
      try {
        const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
        const [, , isActive] = await publicClient.readContract({
          address: config.registryAddress,
          abi: NodeRegistryAndVaultAbi,
          functionName: "getNodeExecutionInfo",
          args: [BigInt(node.nodeId)]
        });
        if (!isActive) {
          node.slashed = true;
        }
      } catch {
        // Ignore read errors
      }
    }
  }

  return res.json({
    requestId: rawRequestId,
    txHash: settleTxHash,
    snowtraceUrl: settleTxHash ? snowtraceTxUrl(settleTxHash) : undefined,
    status: escrow?.status ?? "REFUNDED",
    consecutiveFailures: node?.consecutiveFailures ?? 0,
    slashed: node?.slashed ?? false
  });
});

router.post("/api/agent/infer", async (req, res) => {
  const prompt = typeof req.body.prompt === "string" ? req.body.prompt : "";
  const client = new Compute402Client({
    baseUrl: `http://localhost:${config.port}`,
    routerAddress: config.routerAddress,
    usdcAddress: config.usdcAddress,
    rpcUrl: config.rpcUrl,
    privateKey: config.agentPrivateKey,
    escrowTtlMs: config.escrowTtlSeconds * 1000,
    simulationMode: config.simulationMode
  });
  try {
    const result = await client.infer(prompt);
    return res.json(result);
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : "Agent inference failed" });
  }
});

