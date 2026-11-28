import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  toBytes,
  type Address,
  type Hex,
  type PrivateKeyAccount,
  type PublicClient,
  type WalletClient
} from "viem";
import { avalancheFuji } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import {
  Compute402RouterAbi,
  ComputeLeaseManagerAbi,
  FUJI_DEPLOYMENTS,
  FujiUsdcAbi,
  NodeRegistryAndVaultAbi
} from "./abi.js";
import { generateRequestId, signDeliveryAck } from "./signer.js";
import type {
  GpuLeaseResult,
  InferenceResult,
  NodeEndpointConfig,
  ProtocolTraceEvent,
  StartGpuLeaseOptions,
  X402Challenge
} from "./types.js";

const DEFAULT_ESCROW_TTL_MS = FUJI_DEPLOYMENTS.escrowTTLSeconds * 1000; // 8000ms on Fuji
const REFUND_BLOCK_BUFFER_MS = 1500; // +1500ms buffer = 9500ms default so refundExpired never reverts early
const MIN_BATCH_ALLOWANCE_USDC = 1_000_000n; // $1.00 USDC batch approval to avoid repeated approve txs

export interface Compute402ClientConfig {
  baseUrl?: string;
  nodes?: NodeEndpointConfig[];
  routerAddress?: Address;
  leaseManagerAddress?: Address;
  registryAddress?: Address;
  usdcAddress?: Address;
  rpcUrl?: string;
  privateKey?: Hex;
  escrowTtlMs?: number;
  simulationMode?: boolean;
}

interface LockedEscrowSession {
  requestId: Hex;
  txHash: Hex;
  lockedAtMs: number;
  escrowTtlMs: number;
}

export class Compute402Client {
  private readonly baseUrl: string;
  private readonly nodes: NodeEndpointConfig[];
  private readonly routerAddress: Address;
  private readonly leaseManagerAddress: Address;
  private readonly registryAddress: Address;
  private readonly usdcAddress: Address;
  private readonly rpcUrl: string;
  private readonly account?: PrivateKeyAccount;
  private readonly publicClient: PublicClient;
  private readonly walletClient?: WalletClient;
  private readonly simulationMode: boolean;
  private readonly configuredTtlMs?: number;

  constructor(config: Compute402ClientConfig = {}) {
    this.baseUrl = config.baseUrl ?? "http://localhost:4000";
    this.nodes = config.nodes ?? [
      { nodeId: 1, name: "GIKI-RTX4060-Hostel11", baseUrl: this.baseUrl, timeoutMs: 2500 },
      { nodeId: 2, name: "Islamabad-RTX4090-Backup", baseUrl: this.baseUrl, timeoutMs: 2500 }
    ];
    this.routerAddress =
      config.routerAddress && config.routerAddress !== "0x0000000000000000000000000000000000000000"
        ? config.routerAddress
        : FUJI_DEPLOYMENTS.router;
    this.leaseManagerAddress =
      config.leaseManagerAddress && config.leaseManagerAddress !== "0x0000000000000000000000000000000000000000"
        ? config.leaseManagerAddress
        : FUJI_DEPLOYMENTS.leaseManager;
    this.registryAddress =
      config.registryAddress && config.registryAddress !== "0x0000000000000000000000000000000000000000"
        ? config.registryAddress
        : FUJI_DEPLOYMENTS.registry;
    this.usdcAddress =
      config.usdcAddress && config.usdcAddress !== "0x0000000000000000000000000000000000000000"
        ? config.usdcAddress
        : FUJI_DEPLOYMENTS.usdc;
    this.rpcUrl = config.rpcUrl ?? FUJI_DEPLOYMENTS.rpcUrl;
    this.simulationMode = config.simulationMode ?? true;
    this.configuredTtlMs = config.escrowTtlMs;
    this.publicClient = createPublicClient({ chain: avalancheFuji, transport: http(this.rpcUrl) });
    if (config.privateKey || this.simulationMode) {
      const demoKey = ("0x" + "1".padStart(64, "0")) as Hex;
      this.account = privateKeyToAccount(config.privateKey ?? demoKey);
      this.walletClient = createWalletClient({
        account: this.account,
        chain: avalancheFuji,
        transport: http(this.rpcUrl)
      });
    }
  }

  private trace(
    step: ProtocolTraceEvent["step"],
    nodeId: number,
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

  private async resolveEscrowTtlMs(challenge?: X402Challenge): Promise<number> {
    if (this.configuredTtlMs && this.configuredTtlMs > 0) {
      return this.configuredTtlMs;
    }
    if (this.simulationMode) {
      return (challenge?.escrowTtlSeconds ?? FUJI_DEPLOYMENTS.escrowTTLSeconds) * 1000;
    }
    try {
      const onChainTtl = await this.publicClient.readContract({
        address: this.routerAddress,
        abi: Compute402RouterAbi,
        functionName: "escrowTTL"
      });
      if (Number(onChainTtl) > 0) {
        return Number(onChainTtl) * 1000;
      }
    } catch {
      // Fallback to 402 challenge or Fuji default (8000ms)
    }
    return challenge?.escrowTtlSeconds ? challenge.escrowTtlSeconds * 1000 : DEFAULT_ESCROW_TTL_MS;
  }

  private async ensureUsdcAllowance(usdcToken: Address, routerTarget: Address, requiredAmount: bigint): Promise<void> {
    if (!this.walletClient || !this.account) return;
    const currentAllowance = await this.publicClient.readContract({
      address: usdcToken,
      abi: FujiUsdcAbi,
      functionName: "allowance",
      args: [this.account.address, routerTarget]
    });
    if (currentAllowance < requiredAmount) {
      const approveAmount = requiredAmount > MIN_BATCH_ALLOWANCE_USDC ? requiredAmount : MIN_BATCH_ALLOWANCE_USDC;
      const approveHash = await this.walletClient.writeContract({
        address: usdcToken,
        abi: FujiUsdcAbi,
        functionName: "approve",
        args: [routerTarget, approveAmount],
        account: this.account,
        chain: avalancheFuji
      });
      await this.publicClient.waitForTransactionReceipt({ hash: approveHash });
    }
  }

  private async lockEscrow(
    nodeId: number,
    amountUsdc: bigint,
    challenge?: X402Challenge
  ): Promise<LockedEscrowSession> {
    const requestId = generateRequestId(`node-${nodeId}`);
    const escrowTtlMs = await this.resolveEscrowTtlMs(challenge);

    if (this.simulationMode) {
      const simTxHash = keccak256(toBytes(`sim-escrow-lock:${requestId}:${nodeId}:${Date.now()}`));
      return {
        requestId,
        txHash: simTxHash,
        lockedAtMs: Date.now(),
        escrowTtlMs
      };
    }

    if (!this.walletClient || !this.account) {
      throw new Error("AGENT_PRIVATE_KEY is required for live Fuji escrow locking");
    }

    const routerTarget =
      challenge?.routerAddress && challenge.routerAddress !== "0x0000000000000000000000000000000000000000"
        ? challenge.routerAddress
        : this.routerAddress;
    const usdcToken =
      challenge?.usdcAddress && challenge.usdcAddress !== "0x0000000000000000000000000000000000000000"
        ? challenge.usdcAddress
        : this.usdcAddress;

    await this.ensureUsdcAllowance(usdcToken, routerTarget, amountUsdc);

    const txHash = await this.walletClient.writeContract({
      address: routerTarget,
      abi: Compute402RouterAbi,
      functionName: "lockEscrow",
      args: [requestId, BigInt(nodeId), amountUsdc],
      account: this.account,
      chain: avalancheFuji
    });
    await this.publicClient.waitForTransactionReceipt({ hash: txHash });

    return {
      requestId,
      txHash,
      lockedAtMs: Date.now(),
      escrowTtlMs
    };
  }

  private async callInference(node: NodeEndpointConfig, prompt: string, receipt: LockedEscrowSession): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), node.timeoutMs ?? 2500);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Payment-TxHash": receipt.txHash,
        "X-Escrow-RequestId": receipt.requestId
      };
      if (this.account) {
        headers["X-Payer-Address"] = this.account.address;
      }
      return await fetch(`${node.baseUrl}/api/nodes/${node.nodeId}/infer`, {
        method: "POST",
        headers,
        body: JSON.stringify({ prompt }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  async infer(
    prompt: string,
    options: { preferredNodeId?: number; maxSpendUsdc?: bigint } = {}
  ): Promise<InferenceResult> {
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
      let challenge: X402Challenge | undefined;
      try {
        challenge = await this.getChallenge(node);
      } catch {
        trace.push(
          this.trace("STEP_NODE_TIMEOUT_DETECTED", node.nodeId, `Node ${node.nodeId} unreachable on 402 quote`)
        );
        continue;
      }

      trace.push(this.trace("STEP_402_CHALLENGE", node.nodeId, `402 challenge received from ${node.name}`));
      const amountUsdc = challenge ? BigInt(challenge.amountUsdc) : 2000n;
      if (amountUsdc > maxSpend) throw new Error("Inference amount exceeds maxSpendUsdc");

      const activeRouter =
        challenge?.routerAddress && challenge.routerAddress !== "0x0000000000000000000000000000000000000000"
          ? challenge.routerAddress
          : this.routerAddress;

      let receipt: LockedEscrowSession;
      try {
        receipt = await this.lockEscrow(node.nodeId, amountUsdc, challenge);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("NodeNotActive") || msg.includes("NodeNotFound")) {
          trace.push(
            this.trace(
              "STEP_NODE_KILLED_FAILOVER",
              node.nodeId,
              `Node ${node.nodeId} inactive/slashed on-chain — routing to backup node`
            )
          );
          continue;
        }
        throw err;
      }

      trace.push(
        this.trace("STEP_ESCROW_LOCKED", node.nodeId, `Escrow ${receipt.requestId.slice(0, 10)}… locked`, {
          event: "EscrowLocked",
          requestId: receipt.requestId,
          txHash: receipt.txHash,
          snowtraceUrl: `${FUJI_DEPLOYMENTS.snowtraceBaseUrl}/tx/${receipt.txHash}`
        })
      );

      let response: Response;
      try {
        response = await this.callInference(node, prompt, receipt);
      } catch {
        trace.push(
          this.trace("STEP_NODE_TIMEOUT_DETECTED", node.nodeId, `Node ${node.nodeId} exceeded ${node.timeoutMs ?? 2500}ms timeout`, {
            requestId: receipt.requestId,
            txHash: receipt.txHash,
            snowtraceUrl: `${FUJI_DEPLOYMENTS.snowtraceBaseUrl}/tx/${receipt.txHash}`
          })
        );
        this.scheduleRefund(receipt, activeRouter);
        continue;
      }

      if (response.status === 502 || response.status === 503 || response.status === 504) {
        trace.push(
          this.trace(
            "STEP_NODE_TIMEOUT_DETECTED",
            node.nodeId,
            `Node ${node.nodeId} offline (HTTP ${response.status}) — failing over & scheduling ${Math.round(receipt.escrowTtlMs / 1000)}s TTL refund`,
            {
              requestId: receipt.requestId,
              txHash: receipt.txHash,
              snowtraceUrl: `${FUJI_DEPLOYMENTS.snowtraceBaseUrl}/tx/${receipt.txHash}`
            }
          )
        );
        this.scheduleRefund(receipt, activeRouter);
        continue;
      }

      if (!response.ok) throw new Error(`Inference request failed with HTTP ${response.status}`);

      const body = (await response.json()) as {
        requestId: Hex;
        nodeId: number;
        nodeName: string;
        response: string;
        responseHash: Hex;
        latencyMs: number;
      };
      if (!this.walletClient || !this.account) {
        throw new Error("AGENT_PRIVATE_KEY is required to sign delivery acknowledgements");
      }

      const requestId = (body.requestId || receipt.requestId) as Hex;
      const signature = await signDeliveryAck(this.walletClient, {
        routerAddress: activeRouter,
        chainId: FUJI_DEPLOYMENTS.chainId,
        requestId,
        responseHash: body.responseHash,
        nodeId: BigInt(node.nodeId)
      });

      trace.push(
        this.trace("STEP_DELIVERY_ACK_SIGNED", node.nodeId, "Client signed 3-field EIP-712 DeliveryAck", {
          requestId
        })
      );

      const ack = await fetch(`${node.baseUrl}/api/nodes/${node.nodeId}/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          responseHash: body.responseHash,
          clientAckSig: signature
        })
      });
      if (!ack.ok) throw new Error(`Payment capture failed with HTTP ${ack.status}`);
      const ackBody = (await ack.json()) as { txHash?: Hex };

      trace.push(
        this.trace("STEP_PAYMENT_CAPTURED", node.nodeId, "Escrow captured: 70% host, 25% shareholders, 5% treasury", {
          event: "PaymentCaptured",
          requestId,
          txHash: ackBody.txHash,
          snowtraceUrl: ackBody.txHash ? `${FUJI_DEPLOYMENTS.snowtraceBaseUrl}/tx/${ackBody.txHash}` : undefined
        })
      );

      return { ...body, requestId, txHash: ackBody.txHash, trace };
    }
    throw new Error("All GPU nodes failed");
  }

  /**
   * Starts a sandboxed hourly GPU lease: escrows USDC in `ComputeLeaseManager.createLease`
   * on Avalanche Fuji and provisions an isolated Docker/Jupyter/SSH session on the node gateway.
   */
  async startGpuLease(options: StartGpuLeaseOptions): Promise<GpuLeaseResult> {
    const leaseId = generateRequestId(`lease-node-${options.nodeId}`);
    const hoursCount = Math.max(1, Math.min(24, Math.round(options.hours)));
    let createTxHash: Hex;

    if (this.simulationMode) {
      createTxHash = keccak256(toBytes(`sim-lease-create:${leaseId}:${options.nodeId}:${Date.now()}`));
    } else {
      if (!this.walletClient || !this.account) {
        throw new Error("privateKey is required for live Fuji GPU leasing");
      }
      const hourlyRate = await this.publicClient.readContract({
        address: this.registryAddress,
        abi: NodeRegistryAndVaultAbi,
        functionName: "getHourlyRate",
        args: [BigInt(options.nodeId)]
      });
      const pricePerEpoch = hourlyRate / 4n;
      const totalCost = pricePerEpoch * BigInt(hoursCount * 4);
      await this.ensureUsdcAllowance(this.usdcAddress, this.leaseManagerAddress, totalCost);

      createTxHash = await this.walletClient.writeContract({
        address: this.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "createLease",
        args: [leaseId, BigInt(options.nodeId), BigInt(hoursCount), options.workloadType],
        account: this.account,
        chain: avalancheFuji
      });
      await this.publicClient.waitForTransactionReceipt({ hash: createTxHash });
    }

    const res = await fetch(`${this.baseUrl}/leases/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leaseId,
        nodeId: options.nodeId,
        hours: hoursCount,
        workloadType: options.workloadType,
        createTxHash,
        renter: this.account?.address
      })
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Failed to provision sandboxed lease (HTTP ${res.status})`);
    }
    return (await res.json()) as GpuLeaseResult;
  }

  /**
   * Permissionlessly terminates a stalled GPU lease after a missed heartbeat window,
   * refunding 100% of unspent epochs on-chain and incrementing the node's failure strike.
   */
  async terminateLease(leaseId: Hex): Promise<{ leaseId: Hex; txHash: Hex; snowtraceUrl: string; refundUsdc: number }> {
    let txHash: Hex | undefined;
    if (!this.simulationMode && this.walletClient && this.account) {
      txHash = await this.walletClient.writeContract({
        address: this.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "terminateAndRefund",
        args: [leaseId],
        account: this.account,
        chain: avalancheFuji
      });
      await this.publicClient.waitForTransactionReceipt({ hash: txHash });
    }

    const res = await fetch(`${this.baseUrl}/leases/${encodeURIComponent(leaseId)}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash })
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Failed to terminate lease (HTTP ${res.status})`);
    }
    return (await res.json()) as { leaseId: Hex; txHash: Hex; snowtraceUrl: string; refundUsdc: number };
  }

  /**
   * Voluntarily stops an active GPU lease early without penalizing the host (`cancelEarly`).
   */
  async stopLeaseEarly(leaseId: Hex): Promise<{ leaseId: Hex; txHash: Hex; snowtraceUrl: string; refundUsdc: number }> {
    let txHash: Hex | undefined;
    if (!this.simulationMode && this.walletClient && this.account) {
      txHash = await this.walletClient.writeContract({
        address: this.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "cancelEarly",
        args: [leaseId],
        account: this.account,
        chain: avalancheFuji
      });
      await this.publicClient.waitForTransactionReceipt({ hash: txHash });
    }

    const res = await fetch(`${this.baseUrl}/leases/${encodeURIComponent(leaseId)}/stop`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ txHash })
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Failed to stop lease (HTTP ${res.status})`);
    }
    return (await res.json()) as { leaseId: Hex; txHash: Hex; snowtraceUrl: string; refundUsdc: number };
  }

  private async getChallenge(node: NodeEndpointConfig): Promise<X402Challenge | undefined> {
    const response = await fetch(`${node.baseUrl}/api/nodes/${node.nodeId}/infer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "" })
    });
    if (response.status !== 402) return undefined;
    return (await response.json()) as X402Challenge;
  }

  private scheduleRefund(receipt: LockedEscrowSession, routerTarget: Address): void {
    const targetWakeMs = receipt.lockedAtMs + receipt.escrowTtlMs + REFUND_BLOCK_BUFFER_MS;
    const waitMs = Math.max(1000, targetWakeMs - Date.now());

    setTimeout(() => {
      void (async () => {
        let refundTxHash: Hex | undefined;
        try {
          if (!this.simulationMode && this.walletClient && this.account) {
            const [, , , expiresAtSec, status] = await this.publicClient.readContract({
              address: routerTarget,
              abi: Compute402RouterAbi,
              functionName: "escrows",
              args: [receipt.requestId]
            });

            // Only submit if still Locked (status === 1)
            if (Number(status) === 1) {
              const latestBlock = await this.publicClient.getBlock();
              if (latestBlock.timestamp < expiresAtSec) {
                const extraSec = Number(expiresAtSec - latestBlock.timestamp) + 1;
                await new Promise((resolve) => setTimeout(resolve, extraSec * 1000));
              }

              const [, , , , recheckStatus] = await this.publicClient.readContract({
                address: routerTarget,
                abi: Compute402RouterAbi,
                functionName: "escrows",
                args: [receipt.requestId]
              });

              if (Number(recheckStatus) === 1) {
                const txHash = await this.walletClient.writeContract({
                  address: routerTarget,
                  abi: Compute402RouterAbi,
                  functionName: "refundExpired",
                  args: [receipt.requestId],
                  account: this.account,
                  chain: avalancheFuji
                });
                await this.publicClient.waitForTransactionReceipt({ hash: txHash });
                refundTxHash = txHash;
              }
            }
          }

          await fetch(`${this.baseUrl}/api/escrows/${receipt.requestId}/refund`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ txHash: refundTxHash })
          });
        } catch {
          // Refund remains permissionless through /api/escrows/:requestId/refund or on-chain call.
        }
      })();
    }, waitMs);
  }
}

