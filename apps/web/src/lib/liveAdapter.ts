import {
  formatEther,
  formatUnits,
  isHex,
  parseEther,
  parseUnits,
  type Address,
  type Hex,
} from "viem";
import { avalancheFuji } from "viem/chains";
import {
  ERC20_ABI,
  NODE_REGISTRY_AND_VAULT_ABI,
  NODE_REVENUE_TOKEN_ABI,
} from "@/lib/abis";
import { fujiConfig, normalizeWeb3Error } from "@/lib/config";
import { getBrowserWalletClient, publicClient } from "@/lib/fujiClient";
import type {
  Compute402Snapshot,
  ExecutePromptCallbacks,
  ExecutePromptResult,
  GpuNode,
  ICompute402Adapter,
  PromptMessage,
  ProtocolStats,
  RegisterNodeInput,
  TxActionResult,
  UserPosition,
  UserWalletState,
} from "@/lib/types";

const ESCROW_TTL_SECONDS = 8;
const SHARE_UNIT = BigInt("1000000000000000000");
const ZERO = BigInt(0);
const ONE = BigInt(1);
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as Address;

interface BackendNodeTelemetry {
  nodeId: number;
  name: string;
  gpu: string;
  location: string;
  priceUsdc: string;
  killed: boolean;
  consecutiveFailures: number;
  slashed: boolean;
  lastHeartbeat: number;
  heartbeatHash: Hex;
  uptimePercent: number;
}

interface BackendTraceEvent {
  id: string;
  timestamp: number;
  step: string;
  nodeId?: number;
  txHash?: Hex;
  requestId?: string;
  latencyMs?: number;
  detail: string;
  snowtraceUrl?: string;
}

interface LiveSignerState {
  useDemoSession: boolean;
  browserAddress: Address | null;
}

const DEFAULT_NODE_METADATA: Record<
  number,
  { name: string; location: string; gpuModel: string; apyPct: number }
> = {
  1: {
    name: "GIKI-RTX4060-Hostel11",
    location: "Topi, PK",
    gpuModel: "RTX 4060",
    apyPct: 24.8,
  },
  2: {
    name: "Islamabad-RTX4090-Backup",
    location: "Islamabad, PK",
    gpuModel: "RTX 4090",
    apyPct: 19.2,
  },
  3: {
    name: "LUMS-A100-Lab",
    location: "Lahore, PK",
    gpuModel: "NVIDIA A100",
    apyPct: 16.5,
  },
};

function numericIdToUiId(numericId: number): string {
  if (numericId === 1) return "node-giki-a";
  if (numericId === 2) return "node-isb-b";
  if (numericId === 3) return "node-lums-c";
  return `node-${numericId}`;
}

function uiIdToNumericId(uiId: string): number {
  if (uiId === "node-giki-a") return 1;
  if (uiId === "node-isb-b") return 2;
  if (uiId === "node-lums-c") return 3;
  const match = uiId.match(/(\d+)$/);
  return match ? Number(match[1]) : 1;
}

function parseMetadataUri(
  uri: string,
  numericId: number
): { name: string; location: string; gpuModel: string; pricePerPromptUsdc: number } {
  const fallback = DEFAULT_NODE_METADATA[numericId] ?? {
    name: `Fuji-GPU-Node-${numericId}`,
    location: "Avalanche Fuji",
    gpuModel: "NVIDIA GPU",
    apyPct: 18.0,
  };

  try {
    const cleaned = uri.startsWith("data:application/json,")
      ? decodeURIComponent(uri.slice("data:application/json,".length))
      : uri;
    if (cleaned.trim().startsWith("{")) {
      const parsed = JSON.parse(cleaned) as Partial<{
        name: string;
        location: string;
        gpuModel: string;
        gpu: string;
        pricePerPromptUsdc: number;
      }>;
      return {
        name: parsed.name || fallback.name,
        location: parsed.location || fallback.location,
        gpuModel: parsed.gpuModel || parsed.gpu || fallback.gpuModel,
        pricePerPromptUsdc: parsed.pricePerPromptUsdc ?? 0.002,
      };
    }
  } catch {
    // Non-JSON URI (e.g. ipfs:// or URL) — use readable defaults
  }

  return {
    name: fallback.name,
    location: fallback.location,
    gpuModel: fallback.gpuModel,
    pricePerPromptUsdc: 0.002,
  };
}

function round(value: number, precision = 6): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callDemoTx<T extends { txHash: Hex }>(
  payload: Record<string, unknown>
): Promise<T> {
  const res = await fetch("/api/demo-tx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<T> & {
    error?: string;
  };
  if (!res.ok || !data.txHash) {
    throw new Error(data.error || "Demo signer transaction failed");
  }
  return data as T;
}

class LiveCompute402Adapter implements ICompute402Adapter {
  private signer: LiveSignerState = {
    useDemoSession: true,
    browserAddress: null,
  };
  private demoAgentAddress: Address | null = null;
  private revenueTokens = new Map<string, Address>();
  private txCounter = 0;
  private activeIntervals = new Set<ReturnType<typeof setInterval>>();
  private generation = 0;

  configureSigner(next: Partial<LiveSignerState>): void {
    this.signer = { ...this.signer, ...next };
  }

  private clearTimers(): void {
    for (const timer of this.activeIntervals) {
      clearInterval(timer);
    }
    this.activeIntervals.clear();
  }

  private async resolveActiveAddress(): Promise<Address | null> {
    if (!this.signer.useDemoSession) {
      return this.signer.browserAddress;
    }

    if (this.demoAgentAddress) {
      return this.demoAgentAddress;
    }

    try {
      const res = await fetch("/api/demo-tx", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          configured?: boolean;
          address?: Address | null;
        };
        if (data.configured && data.address) {
          this.demoAgentAddress = data.address;
          return data.address;
        }
      }
    } catch {
      // Server route unreachable
    }
    return this.signer.browserAddress;
  }

  private async fetchBackendNodes(): Promise<BackendNodeTelemetry[]> {
    try {
      const res = await fetch("/api/compute402/nodes", { cache: "no-store" });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        reachable?: boolean;
        nodes?: BackendNodeTelemetry[];
      };
      return Array.isArray(data.nodes) ? data.nodes : [];
    } catch {
      return [];
    }
  }

  async getInitialSnapshot(): Promise<Compute402Snapshot> {
    const [activeAddress, backendNodes] = await Promise.all([
      this.resolveActiveAddress(),
      this.fetchBackendNodes(),
    ]);

    const backendByNumericId = new Map<number, BackendNodeTelemetry>(
      backendNodes.map((item) => [item.nodeId, item])
    );

    const nodes: GpuNode[] = [];
    const positions: Record<string, UserPosition> = {};
    let totalEquityUsdc = 0;
    let claimableDividendsUsdc = 0;
    let protocolTreasuryUsdc = 0;
    let protocolRevenueUsdc = 0;
    let protocolRevenueAvax = 0;
    let completedTxSum = 0;

    // 1. Read on-chain registered nodes from NodeRegistryAndVault if configured
    if (fujiConfig.registryAddress) {
      try {
        const nextIdBig = await publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "nextNodeId",
        });
        const count = Math.max(0, Number(nextIdBig) - 1);

        const treasuryAddr =
          fujiConfig.treasuryAddress ??
          (await publicClient
            .readContract({
              address: fujiConfig.registryAddress,
              abi: NODE_REGISTRY_AND_VAULT_ABI,
              functionName: "treasury",
            })
            .catch(() => null));

        const deployerMintWallet = "0xbc86d78ad3c807cb9bfc1ae6212164937c8fba09";
        let rawTreasuryUsdcBal: number | null = null;
        if (treasuryAddr && treasuryAddr !== ZERO_ADDRESS) {
          const treasuryBal = await publicClient
            .readContract({
              address: fujiConfig.usdcAddress,
              abi: ERC20_ABI,
              functionName: "balanceOf",
              args: [treasuryAddr],
            })
            .catch(() => ZERO);
          // Only treat raw balanceOf(treasury) as pure fee balance when treasury is distinct from the deployer mint wallet
          if (treasuryAddr.toLowerCase() !== deployerMintWallet) {
            rawTreasuryUsdcBal = Number(formatUnits(treasuryBal, 6));
          }
        }

        let computedFeeUsdc = 0;
        let computedSlashFeeAvax = 0;

        for (let numericId = 1; numericId <= count; numericId += 1) {
          const [nodeInfo, vestedRaw] = await Promise.all([
            publicClient.readContract({
              address: fujiConfig.registryAddress,
              abi: NODE_REGISTRY_AND_VAULT_ABI,
              functionName: "getNode",
              args: [BigInt(numericId)],
            }),
            publicClient
              .readContract({
                address: fujiConfig.registryAddress,
                abi: NODE_REGISTRY_AND_VAULT_ABI,
                functionName: "vestedAmount",
                args: [BigInt(numericId)],
              })
              .catch(() => ZERO),
          ]);

          if (nodeInfo.host === ZERO_ADDRESS) continue;

          // 5% protocol clearing fee on cumulative node inference revenue
          const inferenceFeeBig =
            (nodeInfo.totalProtocolRevenue * BigInt(500)) / BigInt(10000);
          // 2% protocol IPO fee on GPU shares sold
          const grossIpoBig =
            (nodeInfo.sharesSold * nodeInfo.sharePriceUsdc) / SHARE_UNIT;
          const ipoFeeBig = (grossIpoBig * BigInt(200)) / BigInt(10000);
          computedFeeUsdc += Number(
            formatUnits(inferenceFeeBig + ipoFeeBig, 6)
          );

          // 10% protocol treasury share of the 50% slashed AVAX bond (remaining avaxBond == slashed 50%)
          if (nodeInfo.isSlashed && nodeInfo.avaxBond > ZERO) {
            const slashTreasuryWei =
              (nodeInfo.avaxBond * BigInt(1000)) / BigInt(10000);
            computedSlashFeeAvax += Number(formatEther(slashTreasuryWei));
          }

          const uiId = numericIdToUiId(numericId);
          this.revenueTokens.set(uiId, nodeInfo.revenueToken);

          const meta = parseMetadataUri(nodeInfo.metadataURI, numericId);
          const telemetry = backendByNumericId.get(numericId);
          const defaultApy = DEFAULT_NODE_METADATA[numericId]?.apyPct ?? 19.5;

          const earnedUsdc = round(
            Number(formatUnits(nodeInfo.totalProtocolRevenue, 6)) * 0.7,
            4
          );
          const unvestedBig = nodeInfo.isSlashed
            ? nodeInfo.remainingUnvestedUsdc
            : nodeInfo.totalRaisedNetUsdc > vestedRaw
              ? nodeInfo.totalRaisedNetUsdc - vestedRaw
              : ZERO;
          const unvestedUsdc = round(Number(formatUnits(unvestedBig, 6)), 2);

          const targetPrompts = Math.max(
            1,
            Math.round(
              Number(formatUnits(nodeInfo.targetRevenueForFullVest, 6)) / 0.002
            )
          );
          const completedPrompts = Number(nodeInfo.completedInferences);
          completedTxSum += completedPrompts;

          const failures = Math.max(
            Number(nodeInfo.consecutiveFailures),
            telemetry?.consecutiveFailures ?? 0
          );
          const isSlashed = nodeInfo.isSlashed || Boolean(telemetry?.slashed);
          const isKilled = Boolean(telemetry?.killed);

          const status: GpuNode["status"] = isSlashed
            ? "slashed"
            : isKilled || !nodeInfo.isActive
              ? "offline"
              : failures > 0
                ? "degraded"
                : "healthy";

          nodes.push({
            id: uiId,
            name: telemetry?.name || meta.name,
            location: telemetry?.location || meta.location,
            gpuModel: telemetry?.gpu || meta.gpuModel,
            pricePerPromptUsdc: telemetry
              ? Number(telemetry.priceUsdc) / 1e6
              : meta.pricePerPromptUsdc,
            uptimePct: telemetry?.uptimePercent ?? (isSlashed ? 0 : 99.6),
            lockedBondAvax: round(Number(formatEther(nodeInfo.avaxBond)), 4),
            apyPct: isSlashed ? 0 : defaultApy,
            consecutiveFailures: failures,
            maxFailures: 3,
            milestoneCompleted: Math.min(targetPrompts, completedPrompts),
            milestoneTarget: targetPrompts,
            earnedUsdc,
            unvestedUsdc,
            status,
            isKilled,
            clawedBack: nodeInfo.hasClawbackOccurred && unvestedUsdc <= 0,
            slashedBondAvax: isSlashed
              ? round(Number(formatEther(nodeInfo.avaxBond)), 4) || 1.0
              : undefined,
          });

          // Fetch user shares and pending O(1) dividends from NodeRevenueToken
          if (activeAddress && nodeInfo.revenueToken !== ZERO_ADDRESS) {
            const [shareBal, pending] = await Promise.all([
              publicClient
                .readContract({
                  address: nodeInfo.revenueToken,
                  abi: NODE_REVENUE_TOKEN_ABI,
                  functionName: "balanceOf",
                  args: [activeAddress],
                })
                .catch(() => ZERO),
              publicClient
                .readContract({
                  address: nodeInfo.revenueToken,
                  abi: NODE_REVENUE_TOKEN_ABI,
                  functionName: "pendingDividends",
                  args: [activeAddress],
                })
                .catch(() => [ZERO, ZERO] as const),
            ]);

            const shares = Number(formatUnits(shareBal, 18));
            const sharePriceUsdc = Number(
              formatUnits(nodeInfo.sharePriceUsdc, 6)
            );
            const equityUsdc = round(shares * sharePriceUsdc, 4);
            const claimableUsdc = round(Number(formatUnits(pending[0], 6)), 6);

            if (shares > 0 || claimableUsdc > 0) {
              positions[uiId] = { shares, equityUsdc, claimableUsdc };
              totalEquityUsdc = round(totalEquityUsdc + equityUsdc, 4);
              claimableDividendsUsdc = round(
                claimableDividendsUsdc + claimableUsdc,
                6
              );
            }
          }
        }

        protocolRevenueUsdc = round(
          rawTreasuryUsdcBal !== null
            ? Math.max(rawTreasuryUsdcBal, computedFeeUsdc)
            : computedFeeUsdc,
          6
        );
        protocolTreasuryUsdc = protocolRevenueUsdc;
        protocolRevenueAvax = round(computedSlashFeeAvax, 4);
      } catch {
        // Fallback to backend telemetry below if RPC read fails
      }
    }

    // 2. Include any backend nodes not yet returned by registry (e.g. registry env not set yet)
    for (const telemetry of backendNodes) {
      const uiId = numericIdToUiId(telemetry.nodeId);
      if (nodes.some((n) => n.id === uiId)) continue;

      const defaultApy = DEFAULT_NODE_METADATA[telemetry.nodeId]?.apyPct ?? 20;
      const status: GpuNode["status"] = telemetry.slashed
        ? "slashed"
        : telemetry.killed
          ? "offline"
          : telemetry.consecutiveFailures > 0
            ? "degraded"
            : "healthy";

      nodes.push({
        id: uiId,
        name: telemetry.name,
        location: telemetry.location,
        gpuModel: telemetry.gpu,
        pricePerPromptUsdc: Number(telemetry.priceUsdc) / 1e6 || 0.002,
        uptimePct: telemetry.uptimePercent,
        lockedBondAvax: telemetry.slashed ? 0 : telemetry.nodeId === 1 ? 1.0 : 2.0,
        apyPct: telemetry.slashed ? 0 : defaultApy,
        consecutiveFailures: telemetry.consecutiveFailures,
        maxFailures: 3,
        milestoneCompleted: 0,
        milestoneTarget: 100,
        earnedUsdc: 0,
        unvestedUsdc: 0,
        status,
        isKilled: telemetry.killed,
      });
    }

    // 3. Fetch real Fuji USDC + AVAX balances for active address
    let usdcBalance = 0;
    let avaxBalance = 0;

    if (activeAddress) {
      const [avaxRaw, usdcRaw] = await Promise.all([
        publicClient
          .getBalance({ address: activeAddress })
          .catch(() => ZERO),
        publicClient
          .readContract({
            address: fujiConfig.usdcAddress,
            abi: ERC20_ABI,
            functionName: "balanceOf",
            args: [activeAddress],
          })
          .catch(() => ZERO),
      ]);
      avaxBalance = round(Number(formatEther(avaxRaw)), 4);
      usdcBalance = round(Number(formatUnits(usdcRaw, 6)), 4);
    }

    const wallet: UserWalletState = {
      address: activeAddress ?? ZERO_ADDRESS,
      isConnected: Boolean(activeAddress),
      isDemoSession: this.signer.useDemoSession,
      usdcBalance,
      avaxBalance,
      totalEquityUsdc,
      claimableDividendsUsdc,
      positions,
    };

    const activeNodes = nodes.filter(
      (n) => !n.isKilled && n.status !== "offline" && n.status !== "slashed"
    ).length;

    const stats: ProtocolStats = {
      totalFujiTxs: Math.max(this.txCounter, completedTxSum),
      protocolTreasuryUsdc: round(protocolTreasuryUsdc, 6),
      protocolRevenueUsdc: round(protocolRevenueUsdc, 6),
      protocolRevenueAvax: round(protocolRevenueAvax, 4),
      activeNodes,
      avgSettlementMs: 840,
    };

    return { nodes, wallet, stats };
  }

  async executePrompt(
    prompt: string,
    callbacks: ExecutePromptCallbacks
  ): Promise<ExecutePromptResult> {
    const runGen = this.generation;
    const beforeSnapshot = await this.getInitialSnapshot();
    const prevDividends = beforeSnapshot.wallet.claimableDividendsUsdc;

    const primaryNode =
      beforeSnapshot.nodes.find((n) => n.id === "node-giki-a") ??
      beforeSnapshot.nodes[0];
    const primaryName = primaryNode?.name ?? "GIKI-RTX4060-Hostel11";

    callbacks.onStep({
      step: "402_challenge",
      status: "active",
      label: "HTTP 402 Quote",
      summary: "Requesting GPU quote",
      nodeName: primaryName,
    });

    // Attach optional live SSE trace listener while inference executes
    let eventSource: EventSource | null = null;
    if (typeof window !== "undefined" && typeof EventSource !== "undefined") {
      try {
        eventSource = new EventSource("/api/compute402/trace/stream");
        eventSource.onmessage = (evt) => {
          if (runGen !== this.generation) return;
          try {
            const traceEvt = JSON.parse(evt.data) as BackendTraceEvent;
            if (traceEvt.step === "STEP_402_CHALLENGE") {
              callbacks.onStep({
                step: "402_challenge",
                status: "success",
                label: "HTTP 402 Quote",
                summary: "Quoted $0.002 USDC",
                nodeName: primaryName,
                rawPayload: traceEvt as unknown as Record<string, unknown>,
              });
            } else if (traceEvt.step === "STEP_ESCROW_LOCKED") {
              callbacks.onStep({
                step: "escrow_locked",
                status: "active",
                label: "8s Escrow Lock",
                summary: "Protected by Fuji Router",
                nodeName: primaryName,
                txHash: traceEvt.txHash,
                rawPayload: traceEvt as unknown as Record<string, unknown>,
              });
            }
          } catch {
            // Ignore malformed SSE frames
          }
        };
      } catch {
        eventSource = null;
      }
    }

    try {
      const response = await fetch("/api/compute402/agent/infer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        requestId?: string;
        nodeId?: number;
        nodeName?: string;
        response?: string;
        responseHash?: Hex;
        latencyMs?: number;
        trace?: BackendTraceEvent[];
        error?: string;
      };

      if (!response.ok || !body.response) {
        throw new Error(
          normalizeWeb3Error(body.error || `Inference failed (${response.status})`)
        );
      }
      if (runGen !== this.generation) {
        throw new Error("Demo session was reset.");
      }

      const traceList = Array.isArray(body.trace) ? body.trace : [];
      const challengeEvt = traceList.find((e) => e.step === "STEP_402_CHALLENGE");
      const lockEvents = traceList.filter((e) => e.step === "STEP_ESCROW_LOCKED");
      const timeoutEvt = traceList.find(
        (e) =>
          e.step === "STEP_NODE_TIMEOUT_DETECTED" ||
          e.step === "STEP_NODE_KILLED_FAILOVER"
      );
      const ackEvt = traceList.find((e) => e.step === "STEP_DELIVERY_ACK_SIGNED");
      const captureEvt = traceList.find((e) => e.step === "STEP_PAYMENT_CAPTURED");

      const didFailover = Boolean(timeoutEvt || (body.nodeId && body.nodeId !== 1));
      const resolvedNodeName = body.nodeName || primaryName;
      const settleTxHash = captureEvt?.txHash ?? lockEvents.at(-1)?.txHash ?? "";

      callbacks.onStep({
        step: "402_challenge",
        status: "success",
        label: "HTTP 402 Quote",
        summary: "Quoted $0.002 USDC",
        nodeName: primaryName,
        rawPayload: (challengeEvt ?? {
          protocol: "x402-compute402-v1",
          chainId: fujiConfig.chainId,
          amountUsdc: "2000",
        }) as unknown as Record<string, unknown>,
      });

      callbacks.onStep({
        step: "escrow_locked",
        status: didFailover ? "failover" : "success",
        label: "8s Escrow Lock",
        summary: didFailover ? "Node A timed out (504)" : "Protected by Fuji Router",
        nodeName: primaryName,
        txHash: lockEvents[0]?.txHash,
        rawPayload: (timeoutEvt ?? lockEvents[0] ?? {
          requestId: body.requestId,
          ttlSeconds: ESCROW_TTL_SECONDS,
        }) as unknown as Record<string, unknown>,
      });

      callbacks.onStep({
        step: "capture_or_failover",
        status: didFailover ? "failover" : "active",
        label: didFailover ? "Auto-Failover" : "Inference & Verify",
        summary: didFailover
          ? `Node A timed out → ${resolvedNodeName}`
          : "Streaming verified output...",
        nodeName: resolvedNodeName,
        rawPayload: (ackEvt ?? timeoutEvt) as unknown as Record<string, unknown>,
      });

      // If failover occurred, launch live 8s TTL countdown & trigger refund on expiry
      const failedRequestId =
        didFailover && lockEvents[0]?.requestId ? lockEvents[0].requestId : null;
      if (didFailover && failedRequestId) {
        let secondsLeft = ESCROW_TTL_SECONDS;
        callbacks.onEscrowTick?.({
          active: true,
          secondsLeft,
          totalSeconds: ESCROW_TTL_SECONDS,
          nodeId: "node-giki-a",
          nodeName: primaryName,
          amountUsdc: 0.002,
        });

        const interval = setInterval(() => {
          if (runGen !== this.generation) {
            clearInterval(interval);
            this.activeIntervals.delete(interval);
            return;
          }
          secondsLeft -= 1;
          if (secondsLeft > 0) {
            callbacks.onEscrowTick?.({
              active: true,
              secondsLeft,
              totalSeconds: ESCROW_TTL_SECONDS,
              nodeId: "node-giki-a",
              nodeName: primaryName,
              amountUsdc: 0.002,
            });
            return;
          }

          clearInterval(interval);
          this.activeIntervals.delete(interval);

          void (async () => {
            let refundTxHash: Hex | undefined;
            try {
              if (
                fujiConfig.routerAddress &&
                this.signer.useDemoSession &&
                isHex(failedRequestId) &&
                failedRequestId.length === 66
              ) {
                const demoRes = await callDemoTx<{ txHash: Hex }>({
                  action: "refundExpired",
                  requestId: failedRequestId,
                });
                refundTxHash = demoRes.txHash;
              }
            } catch {
              // Fall through to backend refund endpoint
            }

            try {
              const res = await fetch(
                `/api/compute402/escrows/${encodeURIComponent(failedRequestId)}/refund`,
                { method: "POST" }
              );
              if (!refundTxHash && res.ok) {
                const refundBody = (await res.json().catch(() => ({}))) as {
                  txHash?: Hex;
                };
                if (refundBody.txHash && isHex(refundBody.txHash)) {
                  refundTxHash = refundBody.txHash;
                }
              }
            } catch {
              // Ignore if already refunded by backend timer
            }

            if (runGen !== this.generation) return;
            this.txCounter += 1;
            const refundSnap = await this.getInitialSnapshot();
            callbacks.onStep({
              step: "settled_or_refunded",
              status: "refunded",
              label: "Escrow Auto-Refund",
              summary: "Auto-refunded $0.002 USDC",
              nodeName: primaryName,
              txHash: refundTxHash,
              rawPayload: {
                method: "refundExpired",
                requestId: failedRequestId,
                txHash: refundTxHash,
              },
            });
            callbacks.onEscrowTick?.({
              active: false,
              secondsLeft: 0,
              totalSeconds: ESCROW_TTL_SECONDS,
              nodeId: "node-giki-a",
              nodeName: primaryName,
              amountUsdc: 0.002,
              refunded: true,
              refundTxHash,
            });
            callbacks.onSnapshot(refundSnap);
            callbacks.onRefund?.({
              nodeId: "node-giki-a",
              nodeName: primaryName,
              amountUsdc: 0.002,
              txHash: refundTxHash ?? settleTxHash,
              snapshot: refundSnap,
            });
          })();
        }, 1000);

        this.activeIntervals.add(interval);
      }

      // Stream response smoothly word-by-word to the UI
      const words = body.response.split(" ");
      let accumulated = "";
      for (let i = 0; i < words.length; i += 1) {
        if (runGen !== this.generation) {
          throw new Error("Demo session was reset.");
        }
        const chunk = (i === 0 ? "" : " ") + words[i];
        accumulated += chunk;
        callbacks.onToken(chunk, accumulated);
        await sleep(16);
      }

      this.txCounter += 1;
      const afterSnapshot = await this.getInitialSnapshot();
      const dividendDelta = Math.max(
        0,
        round(afterSnapshot.wallet.claimableDividendsUsdc - prevDividends, 6)
      );

      callbacks.onStep({
        step: "capture_or_failover",
        status: didFailover ? "failover" : "success",
        label: didFailover ? "Auto-Failover" : "Inference & Verify",
        summary: didFailover
          ? `Node A timed out → ${resolvedNodeName}`
          : "70% Host • 25% Equity • 5% Fee",
        nodeName: resolvedNodeName,
        rawPayload: (ackEvt ?? captureEvt) as unknown as Record<string, unknown>,
      });

      callbacks.onStep({
        step: "settled_or_refunded",
        status: "success",
        label: "Fuji Settlement",
        summary: didFailover ? "Backup settled · Refund pending" : "Settled on Fuji",
        nodeName: resolvedNodeName,
        txHash: settleTxHash || undefined,
        rawPayload: (captureEvt ?? {
          txHash: settleTxHash,
          responseHash: body.responseHash,
          latencyMs: body.latencyMs,
        }) as unknown as Record<string, unknown>,
      });

      callbacks.onSnapshot(afterSnapshot);
      callbacks.onSettlement?.({
        nodeId: numericIdToUiId(body.nodeId ?? 1),
        nodeName: resolvedNodeName,
        costUsdc: 0.002,
        txHash: settleTxHash,
        failedOverFrom: didFailover ? primaryName : undefined,
        dividendTickUsdc: dividendDelta,
      });

      const assistantMessage: PromptMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "assistant",
        content: accumulated,
        nodeName: resolvedNodeName,
        costUsdc: 0.002,
        failedOverFrom: didFailover ? primaryName : undefined,
        timestamp: Date.now(),
      };

      return {
        assistantMessage,
        txHash: settleTxHash,
        failedOverFrom: didFailover ? primaryName : undefined,
        snapshot: afterSnapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    } finally {
      eventSource?.close();
    }
  }

  async setNodeLoadShedding(
    nodeId: string,
    killed: boolean
  ): Promise<Compute402Snapshot> {
    try {
      const numericId = uiIdToNumericId(nodeId);
      const res = await fetch(
        `/api/compute402/nodes/${numericId}/kill-switch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ killed }),
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Kill-switch failed (${res.status})`);
      }
      return await this.getInitialSnapshot();
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async triggerSimulatedFailure(nodeId: string): Promise<Compute402Snapshot> {
    try {
      const numericId = uiIdToNumericId(nodeId);
      const bytes = new Uint8Array(32);
      if (typeof globalThis.crypto?.getRandomValues === "function") {
        globalThis.crypto.getRandomValues(bytes);
      }
      bytes[0] = numericId;
      const simBytes32 = `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
      await fetch(
        `/api/compute402/escrows/${simBytes32}/refund`,
        { method: "POST" }
      ).catch(() => null);
      return await this.getInitialSnapshot();
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async buyShares(
    nodeId: string,
    amountUsdc: number
  ): Promise<TxActionResult> {
    try {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      const numericId = uiIdToNumericId(nodeId);
      let txHash: Hex;

      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "buyShares",
          nodeId: numericId,
          amountUsdc,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");

        const walletClient = await getBrowserWalletClient(account);
        const nodeInfo = await publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "getNode",
          args: [BigInt(numericId)],
        });

        const desiredUsdc = parseUnits(amountUsdc.toFixed(6), 6);
        const wholeShares =
          nodeInfo.sharePriceUsdc > ZERO && desiredUsdc >= nodeInfo.sharePriceUsdc
            ? desiredUsdc / nodeInfo.sharePriceUsdc
            : ONE;
        const shareAmount = wholeShares * SHARE_UNIT;
        const grossUsdc = wholeShares * nodeInfo.sharePriceUsdc;

        const allowance = await publicClient.readContract({
          address: fujiConfig.usdcAddress,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [account, fujiConfig.registryAddress],
        });

        if (allowance < grossUsdc) {
          const approveHash = await walletClient.writeContract({
            address: fujiConfig.usdcAddress,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [fujiConfig.registryAddress, grossUsdc],
            account,
            chain: avalancheFuji,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });
        }

        txHash = await walletClient.writeContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "buyShares",
          args: [BigInt(numericId), shareAmount],
          account,
          chain: avalancheFuji,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }

      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const targetNode = snapshot.nodes.find((n) => n.id === nodeId);

      return {
        txHash,
        summary: `Bought $${amountUsdc.toFixed(2)} share in ${targetNode?.name ?? nodeId}`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async claimDividends(
    nodeId?: string
  ): Promise<TxActionResult & { claimedUsdc: number }> {
    try {
      const before = await this.getInitialSnapshot();
      const tokensToClaim: Address[] = [];

      if (nodeId) {
        const addr = this.revenueTokens.get(nodeId);
        if (addr && addr !== ZERO_ADDRESS) tokensToClaim.push(addr);
      } else {
        for (const [id, addr] of this.revenueTokens.entries()) {
          const pos = before.wallet.positions[id];
          if (addr !== ZERO_ADDRESS && pos && pos.claimableUsdc > 0) {
            tokensToClaim.push(addr);
          }
        }
      }

      if (tokensToClaim.length === 0) {
        throw new Error("NothingToClaim");
      }

      let lastTxHash: Hex | null = null;
      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "claimDividends",
          revenueTokenAddresses: tokensToClaim,
        });
        lastTxHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);

        for (const tokenAddress of tokensToClaim) {
          const hash = await walletClient.writeContract({
            address: tokenAddress,
            abi: NODE_REVENUE_TOKEN_ABI,
            functionName: "claimDividends",
            account,
            chain: avalancheFuji,
          });
          await publicClient.waitForTransactionReceipt({ hash });
          lastTxHash = hash;
        }
      }

      if (!lastTxHash) throw new Error("NothingToClaim");
      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const claimedUsdc = Math.max(
        0,
        round(
          before.wallet.claimableDividendsUsdc -
            snapshot.wallet.claimableDividendsUsdc,
          4
        )
      );

      return {
        txHash: lastTxHash,
        claimedUsdc: claimedUsdc || before.wallet.claimableDividendsUsdc,
        summary: `Claimed $${(claimedUsdc || before.wallet.claimableDividendsUsdc).toFixed(4)} USDC`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async slashNode(
    nodeId: string
  ): Promise<TxActionResult & { slashedAvax: number }> {
    try {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      const before = await this.getInitialSnapshot();
      const prevBond =
        before.nodes.find((n) => n.id === nodeId)?.lockedBondAvax ?? 1.0;
      const numericId = uiIdToNumericId(nodeId);
      let txHash: Hex;

      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "slashNode",
          nodeId: numericId,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        txHash = await walletClient.writeContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "slashNode",
          args: [BigInt(numericId)],
          account,
          chain: avalancheFuji,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }

      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const slashedAvax = round(prevBond * 0.5, 4);

      return {
        txHash,
        slashedAvax,
        summary: `Slashed ${slashedAvax.toFixed(2)} AVAX bond to shareholders`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async clawbackUnvested(
    nodeId: string
  ): Promise<TxActionResult & { recoveredUsdc: number }> {
    try {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      const before = await this.getInitialSnapshot();
      const numericId = uiIdToNumericId(nodeId);
      let txHash: Hex;

      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "clawbackUnvested",
          nodeId: numericId,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        const tokenAddr = this.revenueTokens.get(nodeId);
        if (!tokenAddr) throw new Error("InsufficientShares");

        const shareBal = await publicClient.readContract({
          address: tokenAddr,
          abi: NODE_REVENUE_TOKEN_ABI,
          functionName: "balanceOf",
          args: [account],
        });
        if (shareBal === ZERO) throw new Error("InsufficientShares");

        txHash = await walletClient.writeContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "clawbackUnvested",
          args: [BigInt(numericId), shareBal],
          account,
          chain: avalancheFuji,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }

      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const recoveredUsdc = Math.max(
        0,
        round(snapshot.wallet.usdcBalance - before.wallet.usdcBalance, 2)
      );

      return {
        txHash,
        recoveredUsdc,
        summary: `Recovered $${recoveredUsdc.toFixed(2)} unvested USDC`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async registerNode(
    input: RegisterNodeInput
  ): Promise<TxActionResult & { node: GpuNode }> {
    try {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      const metadataURI = `data:application/json,${encodeURIComponent(
        JSON.stringify({
          name: input.name.trim(),
          location: input.location.trim(),
          gpuModel: input.gpuModel.trim(),
          pricePerPromptUsdc: input.pricePerPromptUsdc || 0.002,
        })
      )}`;
      const cleanSlug = input.name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      const tokenSymbol = `C402${cleanSlug.slice(0, 4) || "GPU"}`;
      const tokenName = `${input.name.trim()} Revenue Share`;

      let txHash: Hex;
      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "registerNode",
          metadataURI,
          tokenName,
          tokenSymbol,
          maxShares: 100,
          sharePriceUsdc: 5,
          targetRevenueUsdc: 20,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        let bondWei = parseEther("1.0");
        try {
          bondWei = await publicClient.readContract({
            address: fujiConfig.registryAddress,
            abi: NODE_REGISTRY_AND_VAULT_ABI,
            functionName: "minBond",
          });
        } catch {
          // Default to 1.0 AVAX
        }

        txHash = await walletClient.writeContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "registerNode",
          args: [
            metadataURI,
            tokenName,
            tokenSymbol,
            BigInt(100) * SHARE_UNIT,
            parseUnits("5", 6),
            parseUnits("20", 6),
          ],
          value: bondWei,
          account,
          chain: avalancheFuji,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }

      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const newNode = snapshot.nodes.at(-1) ?? {
        id: `node-${snapshot.nodes.length + 1}`,
        name: input.name.trim(),
        location: input.location.trim(),
        gpuModel: input.gpuModel.trim(),
        pricePerPromptUsdc: input.pricePerPromptUsdc || 0.002,
        uptimePct: 100,
        lockedBondAvax: 1.0,
        apyPct: 21.5,
        consecutiveFailures: 0,
        maxFailures: 3,
        milestoneCompleted: 0,
        milestoneTarget: 100,
        earnedUsdc: 0,
        unvestedUsdc: 0,
        status: "healthy",
        isKilled: false,
      };

      return {
        txHash,
        node: newNode,
        summary: `Registered ${newNode.name} on Avalanche Fuji`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async resetDemo(): Promise<Compute402Snapshot> {
    this.generation += 1;
    this.clearTimers();
    await fetch("/api/compute402/nodes/1/kill-switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ killed: false }),
    }).catch(() => null);
    return await this.getInitialSnapshot();
  }
}

export const liveAdapterInstance = new LiveCompute402Adapter();
export const liveAdapter: ICompute402Adapter = liveAdapterInstance;
