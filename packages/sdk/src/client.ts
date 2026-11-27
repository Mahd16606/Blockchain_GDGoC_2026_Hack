import {
  createPublicClient,
  createWalletClient,
  http,
  type Hex,
  type PrivateKeyAccount,
  type PublicClient,
  type WalletClient
} from "viem";
import { avalancheFuji } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { Compute402RouterAbi } from "./abi.js";
import { signDeliveryAck, computePayloadHash } from "./signer.js";
import type { InferenceResult, NodeEndpointConfig, ProtocolTraceEvent, X402Challenge } from "./types.js";

export interface Compute402ClientConfig {
  baseUrl?: string;
  nodes?: NodeEndpointConfig[];
  routerAddress?: `0x${string}`;
  rpcUrl?: string;
  privateKey?: `0x${string}`;
  simulationMode?: boolean;
}

export class Compute402Client {
  private readonly baseUrl: string;
  private readonly nodes: NodeEndpointConfig[];
  private readonly routerAddress?: `0x${string}`;
  private readonly rpcUrl: string;
  private readonly account?: PrivateKeyAccount;
  private readonly publicClient: PublicClient;
  private readonly walletClient?: WalletClient;
  private readonly simulationMode: boolean;

  constructor(config: Compute402ClientConfig = {}) {
    this.baseUrl = config.baseUrl ?? "http://localhost:4000";
    this.nodes = config.nodes ?? [
      { nodeId: 1, name: "GIKI-RTX4060-Hostel11", baseUrl: this.baseUrl, timeoutMs: 2500 },
      { nodeId: 2, name: "Islamabad-RTX4090-Backup", baseUrl: this.baseUrl, timeoutMs: 2500 }
    ];
    this.routerAddress = config.routerAddress;
    this.rpcUrl = config.rpcUrl ?? "https://api.avax-test.network/ext/bc/C/rpc";
    this.simulationMode = config.simulationMode ?? true;
    this.publicClient = createPublicClient({ chain: avalancheFuji, transport: http(this.rpcUrl) });
    if (config.privateKey || this.simulationMode) {
      const demoKey = "0x" + "1".padStart(64, "0") as `0x${string}`;
      this.account = privateKeyToAccount(config.privateKey ?? demoKey);
      this.walletClient = createWalletClient({ account: this.account, chain: avalancheFuji, transport: http(this.rpcUrl) });
    }
  }

  private trace(step: ProtocolTraceEvent["step"], nodeId: number, detail: string, extra: Partial<ProtocolTraceEvent> = {}): ProtocolTraceEvent {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      timestamp: Date.now(),
      step,
      nodeId,
      detail,
      ...extra
    };
  }

  private async lockEscrow(nodeId: number, promptHash: Hex, amountUsdc: bigint): Promise<{ requestId: bigint; txHash: Hex }> {
    if (this.simulationMode || !this.routerAddress) {
      return {
        requestId: BigInt(`${Date.now()}${nodeId}`),
        txHash: `0x${"1".padStart(64, "0")}` as Hex
      };
    }
    if (!this.walletClient || !this.account) throw new Error("AGENT_PRIVATE_KEY is required for live escrow");
    const txHash = await this.walletClient.writeContract({
      address: this.routerAddress,
      abi: Compute402RouterAbi,
      functionName: "lockEscrow",
      args: [BigInt(nodeId), amountUsdc, promptHash],
      account: this.account,
      chain: avalancheFuji
    });
    await this.publicClient.waitForTransactionReceipt({ hash: txHash });
    return { requestId: BigInt(Date.now()), txHash };
  }

  private async callInference(node: NodeEndpointConfig, prompt: string, receipt: { requestId: bigint; txHash: Hex }): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), node.timeoutMs ?? 2500);
    try {
      return await fetch(`${node.baseUrl}/api/nodes/${node.nodeId}/infer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Payment-TxHash": receipt.txHash,
          "X-Escrow-RequestId": receipt.requestId.toString()
        },
        body: JSON.stringify({ prompt }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  async infer(prompt: string, options: { preferredNodeId?: number; maxSpendUsdc?: bigint } = {}): Promise<InferenceResult> {
    const maxSpend = options.maxSpendUsdc ?? 100000n;
    if (maxSpend > 100000n) throw new Error("maxSpendUsdc exceeds the 100000 atomic-unit guardrail");

    const nodes = [...this.nodes].sort((a, b) => {
      if (!options.preferredNodeId) return 0;
      if (a.nodeId === options.preferredNodeId) return -1;
      if (b.nodeId === options.preferredNodeId) return 1;
      return 0;
    });
    const trace: ProtocolTraceEvent[] = [];

    for (const node of nodes) {
      const challenge = await this.getChallenge(node);
      trace.push(this.trace("STEP_402_CHALLENGE", node.nodeId, `402 challenge received from ${node.name}`));
      const amountUsdc = challenge ? BigInt(challenge.amountUsdc) : 2000n;
      if (amountUsdc > maxSpend) throw new Error("Inference amount exceeds maxSpendUsdc");

      const receipt = await this.lockEscrow(node.nodeId, computePayloadHash(prompt), amountUsdc);
      trace.push(this.trace("STEP_ESCROW_LOCKED", node.nodeId, `Escrow ${receipt.requestId} locked`, {
        requestId: receipt.requestId.toString(),
        txHash: receipt.txHash,
        snowtraceUrl: `https://testnet.snowtrace.io/tx/${receipt.txHash}`
      }));

      let response: Response;
      try {
        response = await this.callInference(node, prompt, receipt);
      } catch {
        trace.push(this.trace("STEP_NODE_TIMEOUT_DETECTED", node.nodeId, `Node ${node.nodeId} exceeded 2500ms timeout`));
        await this.scheduleRefund(receipt.requestId);
        continue;
      }
      if (response.status === 502 || response.status === 503 || response.status === 504) {
        trace.push(this.trace("STEP_NODE_TIMEOUT_DETECTED", node.nodeId, `Node ${node.nodeId} returned HTTP ${response.status}`));
        await this.scheduleRefund(receipt.requestId);
        continue;
      }
      if (!response.ok) throw new Error(`Inference request failed with HTTP ${response.status}`);

      const body = await response.json() as {
        requestId: bigint | string;
        nodeId: number;
        nodeName: string;
        response: string;
        responseHash: Hex;
        latencyMs: number;
      };
      if (!this.walletClient || !this.account) throw new Error("AGENT_PRIVATE_KEY is required to sign delivery acknowledgements");

      const requestId = BigInt(body.requestId);
      const signature = await signDeliveryAck(this.walletClient, {
        routerAddress: this.routerAddress ?? "0x0000000000000000000000000000000000000000",
        chainId: 43113,
        requestId,
        responseHash: body.responseHash
      });
      trace.push(this.trace("STEP_DELIVERY_ACK_SIGNED", node.nodeId, "Client signed EIP-712 DeliveryAck"));
      const ack = await fetch(`${node.baseUrl}/api/nodes/${node.nodeId}/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: requestId.toString(), responseHash: body.responseHash, clientAckSig: signature })
      });
      if (!ack.ok) throw new Error(`Payment capture failed with HTTP ${ack.status}`);
      const ackBody = await ack.json() as { txHash?: Hex };
      trace.push(this.trace("STEP_PAYMENT_CAPTURED", node.nodeId, "Escrow captured: 70% host, 25% shareholders, 5% treasury", {
        txHash: ackBody.txHash,
        snowtraceUrl: ackBody.txHash ? `https://testnet.snowtrace.io/tx/${ackBody.txHash}` : undefined
      }));
      return { ...body, requestId, trace };
    }
    throw new Error("All GPU nodes failed");
  }

  private async getChallenge(node: NodeEndpointConfig): Promise<X402Challenge | undefined> {
    const response = await fetch(`${node.baseUrl}/api/nodes/${node.nodeId}/infer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "" })
    });
    if (response.status !== 402) return undefined;
    return await response.json() as X402Challenge;
  }

  private async scheduleRefund(requestId: bigint): Promise<void> {
    setTimeout(async () => {
      try {
        if (this.routerAddress && this.walletClient && this.account) {
          await this.walletClient.writeContract({
            address: this.routerAddress,
            abi: Compute402RouterAbi,
            functionName: "refundExpired",
            args: [requestId],
            account: this.account,
            chain: avalancheFuji
          });
        }
        await fetch(`${this.baseUrl}/api/escrows/${requestId}/refund`, { method: "POST" });
      } catch {
        // Refund remains permissionless through the REST endpoint.
      }
    }, 30000);
  }
}
