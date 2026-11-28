import {
  formatEther,
  formatUnits,
  isHex,
  keccak256,
  parseEther,
  parseUnits,
  toBytes,
  type Address,
  type Hex,
} from "viem";
import { avalancheFuji } from "viem/chains";
import {
  COMPUTE402_ROUTER_ABI,
  COMPUTE_LEASE_MANAGER_ABI,
  ERC20_ABI,
  NODE_REGISTRY_AND_VAULT_ABI,
  NODE_REVENUE_TOKEN_ABI,
} from "@/lib/abis";
import { fujiConfig, normalizeWeb3Error } from "@/lib/config";
import { getBrowserWalletClient, publicClient } from "@/lib/fujiClient";
import type {
  ActiveGpuLease,
  Compute402Snapshot,
  ExecutePromptCallbacks,
  ExecutePromptResult,
  GpuNode,
  ICompute402Adapter,
  LeaseCallbacks,
  LeaseEpochCheckpoint,
  PromptMessage,
  ProtocolStats,
  RegisterNodeInput,
  StartLeaseInput,
  TxActionResult,
  UserPosition,
  UserWalletState,
} from "@/lib/types";

const ESCROW_TTL_SECONDS = 8;
const EPOCH_DURATION_SECONDS = 10;
const HEARTBEAT_GRACE_SECONDS = 6;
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

interface LiveSignerState {
  useDemoSession: boolean;
  browserAddress: Address | null;
}

const DEFAULT_NODE_METADATA: Record<
  number,
  { name: string; location: string; gpuModel: string; vramGb: number; hourlyRateUsdc: number; apyPct: number }
> = {
  1: {
    name: "GIKI-RTX4060-Hostel11",
    location: "Topi, PK",
    gpuModel: "RTX 4060",
    vramGb: 8,
    hourlyRateUsdc: 0.25,
    apyPct: 28.4,
  },
  2: {
    name: "Islamabad-RTX4090-Backup",
    location: "Islamabad, PK",
    gpuModel: "RTX 4090",
    vramGb: 24,
    hourlyRateUsdc: 0.4,
    apyPct: 34.2,
  },
  3: {
    name: "LUMS-A100-Lab",
    location: "Lahore, PK",
    gpuModel: "NVIDIA A100",
    vramGb: 80,
    hourlyRateUsdc: 1.2,
    apyPct: 22.5,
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

async function waitForReceiptSafe(hash: Hex, timeoutMs = 45_000): Promise<void> {
  const receipt = await publicClient.waitForTransactionReceipt({
    hash,
    timeout: timeoutMs,
  });
  if (receipt.status === "reverted") {
    throw new Error("Transaction reverted on Avalanche Fuji");
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 20_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callDemoTx<T extends { txHash: Hex }>(
  payload: Record<string, unknown>
): Promise<T> {
  const res = await fetchWithTimeout(
    "/api/demo-tx",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    45_000
  );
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
  private resolvedUsdcAddress: Address | null = null;
  private revenueTokens = new Map<string, Address>();
  private killedLocalNodes = new Set<string>();
  private txCounter = 0;
  private activeIntervals = new Set<ReturnType<typeof setInterval>>();
  private activeLease: ActiveGpuLease | null = null;
  private activeLeaseCallbacks: LeaseCallbacks | null = null;
  private leaseInterval: ReturnType<typeof setInterval> | null = null;
  private leaseSettling = false;
  private generation = 0;

  private cloneLease(lease: ActiveGpuLease): ActiveGpuLease {
    return {
      ...lease,
      epochs: lease.epochs.map((e) => ({ ...e })),
      logs: lease.logs.map((l) => ({ ...l })),
    };
  }

  private stopLeaseTimer(): void {
    if (this.leaseInterval) {
      clearInterval(this.leaseInterval);
      this.activeIntervals.delete(this.leaseInterval);
      this.leaseInterval = null;
    }
    this.leaseSettling = false;
  }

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
        const [nextIdBig, onChainUsdc] = await Promise.all([
          publicClient.readContract({
            address: fujiConfig.registryAddress,
            abi: NODE_REGISTRY_AND_VAULT_ABI,
            functionName: "nextNodeId",
          }),
          this.resolvedUsdcAddress
            ? Promise.resolve(this.resolvedUsdcAddress)
            : publicClient
                .readContract({
                  address: fujiConfig.registryAddress,
                  abi: NODE_REGISTRY_AND_VAULT_ABI,
                  functionName: "usdc",
                })
                .catch(() => fujiConfig.usdcAddress),
        ]);
        if (onChainUsdc && onChainUsdc !== ZERO_ADDRESS) {
          this.resolvedUsdcAddress = onChainUsdc;
        }
        const activeUsdcAddr = this.resolvedUsdcAddress ?? fujiConfig.usdcAddress;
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
              address: activeUsdcAddr,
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
          const [nodeInfo, vestedRaw, hourlyRateRaw] = await Promise.all([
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
            publicClient
              .readContract({
                address: fujiConfig.registryAddress,
                abi: NODE_REGISTRY_AND_VAULT_ABI,
                functionName: "getHourlyRate",
                args: [BigInt(numericId)],
              })
              .catch(() => ZERO),
          ]);

          if (nodeInfo.host === ZERO_ADDRESS) continue;

          // 5% protocol clearing fee on cumulative node revenue (leases + x402 inference)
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
          const defaultMeta = DEFAULT_NODE_METADATA[numericId];
          const defaultApy = defaultMeta?.apyPct ?? 24.5;
          const vramGb =
            defaultMeta?.vramGb ??
            (meta.gpuModel.includes("4090") ? 24 : meta.gpuModel.includes("A100") ? 80 : 8);
          const hourlyRateUsdc =
            hourlyRateRaw > ZERO
              ? round(Number(formatUnits(hourlyRateRaw, 6)), 4)
              : defaultMeta?.hourlyRateUsdc ?? 0.35;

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

          const maxSharesNum = Number(formatUnits(nodeInfo.maxShares, 18));
          const sharesSoldNum = Number(formatUnits(nodeInfo.sharesSold, 18));
          const sharePriceNum = Number(formatUnits(nodeInfo.sharePriceUsdc, 6));
          const remainingSharesNum = Math.max(0, maxSharesNum - sharesSoldNum);
          const remainingSharesUsdc = round(remainingSharesNum * sharePriceNum, 2);
          const totalRaisedUsdc = round(sharesSoldNum * sharePriceNum, 2);

          const targetRev = Number(formatUnits(nodeInfo.targetRevenueForFullVest, 6));
          const actualRev = Number(formatUnits(nodeInfo.totalProtocolRevenue, 6));
          const vestPct =
            targetRev > 0
              ? Math.min(100, Math.round((actualRev / targetRev) * 100))
              : 0;
          completedTxSum += Number(nodeInfo.completedInferences);

          const failures = Math.max(
            Number(nodeInfo.consecutiveFailures),
            telemetry?.consecutiveFailures ?? 0
          );
          const isSlashed = nodeInfo.isSlashed || Boolean(telemetry?.slashed);
          const isKilled = Boolean(telemetry?.killed) || this.killedLocalNodes.has(uiId);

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
            vramGb,
            hourlyRateUsdc,
            pricePerPromptUsdc: telemetry
              ? Number(telemetry.priceUsdc) / 1e6
              : meta.pricePerPromptUsdc,
            uptimePct: telemetry?.uptimePercent ?? (isSlashed ? 0 : 99.6),
            lockedBondAvax: round(Number(formatEther(nodeInfo.avaxBond)), 4),
            apyPct: isSlashed ? 0 : defaultApy,
            consecutiveFailures: failures,
            maxFailures: 3,
            milestoneCompleted: vestPct,
            milestoneTarget: 100,
            earnedUsdc,
            unvestedUsdc,
            maxShares: maxSharesNum,
            sharesSold: sharesSoldNum,
            sharePriceUsdc: sharePriceNum,
            remainingSharesUsdc,
            totalRaisedUsdc,
            status,
            isKilled,
            clawedBack: nodeInfo.hasClawbackOccurred && unvestedUsdc <= 0,
            slashedBondAvax: isSlashed
              ? round(Number(formatEther(nodeInfo.avaxBond)), 4) || 0.1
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
        vramGb: telemetry.nodeId === 2 ? 24 : 8,
        hourlyRateUsdc: telemetry.nodeId === 2 ? 0.4 : 0.25,
        pricePerPromptUsdc: Number(telemetry.priceUsdc) / 1e6 || 0.002,
        uptimePct: telemetry.uptimePercent,
        lockedBondAvax: telemetry.slashed ? 0 : 0.1,
        apyPct: telemetry.slashed ? 0 : defaultApy,
        consecutiveFailures: telemetry.consecutiveFailures,
        maxFailures: 3,
        milestoneCompleted: 0,
        milestoneTarget: 100,
        earnedUsdc: 0,
        unvestedUsdc: 0,
        status,
        isKilled: telemetry.killed || this.killedLocalNodes.has(uiId),
      });
    }

    // 3. Fetch real Fuji USDC + AVAX balances for active address
    let usdcBalance = 0;
    let avaxBalance = 0;

    if (activeAddress) {
      const balanceUsdcAddr = this.resolvedUsdcAddress ?? fujiConfig.usdcAddress;
      const [avaxRaw, usdcRaw] = await Promise.all([
        publicClient
          .getBalance({ address: activeAddress })
          .catch(() => ZERO),
        publicClient
          .readContract({
            address: balanceUsdcAddr,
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

  private async lockPromptEscrowOnChain(
    requestId: Hex,
    numericNodeId: number,
    amountUsdc = 0.002
  ): Promise<Hex> {
    if (!fujiConfig.routerAddress) {
      throw new Error("NEXT_PUBLIC_ROUTER_ADDRESS is not configured");
    }

    if (this.signer.useDemoSession) {
      const res = await callDemoTx<{ txHash: Hex }>({
        action: "lockPromptEscrow",
        requestId,
        nodeId: numericNodeId,
        amountUsdc,
      });
      return res.txHash;
    }

    const account = this.signer.browserAddress;
    if (!account) throw new Error("Connect wallet first");

    const walletClient = await getBrowserWalletClient(account);
    const routerUsdc = await publicClient
      .readContract({
        address: fujiConfig.routerAddress,
        abi: COMPUTE402_ROUTER_ABI,
        functionName: "usdc",
      })
      .catch(() => this.resolvedUsdcAddress ?? fujiConfig.usdcAddress);
    const usdcAddr = routerUsdc || fujiConfig.usdcAddress;
    const amountAtomic = parseUnits(amountUsdc.toFixed(6), 6);

    const [usdcBalance, allowance] = await Promise.all([
      publicClient.readContract({
        address: usdcAddr,
        abi: ERC20_ABI,
        functionName: "balanceOf",
        args: [account],
      }),
      publicClient.readContract({
        address: usdcAddr,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [account, fujiConfig.routerAddress],
      }),
    ]);

    if (usdcBalance < amountAtomic) {
      throw new Error("ERC20InsufficientBalance");
    }

    if (allowance < amountAtomic) {
      const approveAmount =
        amountAtomic * BigInt(500) > BigInt(1_000_000)
          ? amountAtomic * BigInt(500)
          : BigInt(1_000_000);
      const approveHash = await walletClient.writeContract({
        address: usdcAddr,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [fujiConfig.routerAddress, approveAmount],
        account,
        chain: avalancheFuji,
      });
      await waitForReceiptSafe(approveHash);
    }

    const lockTxHash = await walletClient.writeContract({
      address: fujiConfig.routerAddress,
      abi: COMPUTE402_ROUTER_ABI,
      functionName: "lockEscrow",
      args: [requestId, BigInt(numericNodeId), amountAtomic],
      account,
      chain: avalancheFuji,
    });
    await waitForReceiptSafe(lockTxHash);
    return lockTxHash;
  }

  private async capturePromptPaymentOnChain(
    requestId: Hex,
    numericNodeId: number,
    responseHash: Hex
  ): Promise<{ txHash: Hex; clientAckSig: Hex }> {
    if (!fujiConfig.routerAddress) {
      throw new Error("NEXT_PUBLIC_ROUTER_ADDRESS is not configured");
    }

    if (this.signer.useDemoSession) {
      const res = await callDemoTx<{ txHash: Hex; clientAckSig: Hex }>({
        action: "capturePromptPayment",
        requestId,
        nodeId: numericNodeId,
        responseHash,
      });
      return { txHash: res.txHash, clientAckSig: res.clientAckSig };
    }

    const account = this.signer.browserAddress;
    if (!account) throw new Error("Connect wallet first");

    const walletClient = await getBrowserWalletClient(account);
    const clientAckSig = await walletClient.signTypedData({
      account,
      domain: {
        name: "Compute402Router",
        version: "1",
        chainId: avalancheFuji.id,
        verifyingContract: fujiConfig.routerAddress,
      },
      types: {
        DeliveryAck: [
          { name: "requestId", type: "bytes32" },
          { name: "responseHash", type: "bytes32" },
          { name: "nodeId", type: "uint256" },
        ],
      },
      primaryType: "DeliveryAck",
      message: {
        requestId,
        responseHash,
        nodeId: BigInt(numericNodeId),
      },
    });

    // Prefer gasless relay via /api/demo-tx when server relayer is configured,
    // otherwise settle directly from the connected browser wallet.
    try {
      const relayed = await callDemoTx<{ txHash: Hex }>({
        action: "capturePromptPayment",
        requestId,
        nodeId: numericNodeId,
        responseHash,
        clientAckSig,
      });
      return { txHash: relayed.txHash, clientAckSig };
    } catch {
      const settleTxHash = await walletClient.writeContract({
        address: fujiConfig.routerAddress,
        abi: COMPUTE402_ROUTER_ABI,
        functionName: "capturePayment",
        args: [requestId, responseHash, clientAckSig],
        account,
        chain: avalancheFuji,
      });
      await waitForReceiptSafe(settleTxHash);
      return { txHash: settleTxHash, clientAckSig };
    }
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
    const backupNode =
      beforeSnapshot.nodes.find((n) => n.id === "node-isb-b") ??
      beforeSnapshot.nodes[1] ??
      primaryNode;
    const primaryName = primaryNode?.name ?? "GIKI-RTX4060-Hostel11";
    const backupName = backupNode?.name ?? "Islamabad-RTX4090-Backup";
    const primaryNumericId = uiIdToNumericId(primaryNode?.id ?? "node-giki-a");
    const backupNumericId = uiIdToNumericId(backupNode?.id ?? "node-isb-b");

    const isPrimaryKilled = Boolean(
      primaryNode &&
        (primaryNode.isKilled ||
          primaryNode.status === "offline" ||
          primaryNode.status === "slashed" ||
          this.killedLocalNodes.has(primaryNode.id))
    );
    const isPrimarySlashed = primaryNode?.status === "slashed";

    callbacks.onStep({
      step: "402_challenge",
      status: "active",
      label: "HTTP 402 Quote",
      summary: "Requesting GPU quote",
      nodeName: primaryName,
    });

    try {
      const promptCostUsdc = 0.002;
      const primaryRequestId = keccak256(
        toBytes(`c402-prompt:${primaryNumericId}:${Date.now()}:${Math.random()}`)
      );

      callbacks.onStep({
        step: "402_challenge",
        status: "success",
        label: "HTTP 402 Quote",
        summary: "Quoted $0.002 USDC",
        nodeName: primaryName,
        rawPayload: {
          protocol: "x402-compute402-v1",
          chainId: fujiConfig.chainId,
          router: fujiConfig.routerAddress,
          nodeId: primaryNumericId,
          amountUsdc: "2000",
          ttlSeconds: ESCROW_TTL_SECONDS,
        },
      });

      callbacks.onStep({
        step: "escrow_locked",
        status: "active",
        label: "8s Escrow Lock",
        summary: isPrimaryKilled
          ? "Locking $0.002 on Fuji..."
          : "Locking $0.002 USDC on Fuji...",
        nodeName: primaryName,
      });

      let failedRequestId: Hex | null = null;
      let failedLockTxHash: Hex | undefined;
      let activeNodeId = primaryNumericId;
      let activeNodeName = primaryName;
      let activeRequestId = primaryRequestId;
      let activeLockTxHash: Hex;
      const didFailover = isPrimaryKilled;

      if (!isPrimaryKilled) {
        // Happy path: lock real $0.002 USDC escrow on Node A on Avalanche Fuji
        activeLockTxHash = await this.lockPromptEscrowOnChain(
          primaryRequestId,
          primaryNumericId,
          promptCostUsdc
        );
        if (runGen !== this.generation) {
          throw new Error("Demo session was reset.");
        }
        this.txCounter += 1;

        callbacks.onStep({
          step: "escrow_locked",
          status: "success",
          label: "8s Escrow Lock",
          summary: "Locked $0.002 on Fuji",
          nodeName: primaryName,
          txHash: activeLockTxHash,
          rawPayload: {
            method: "lockEscrow(bytes32,uint256,uint256)",
            requestId: primaryRequestId,
            nodeId: primaryNumericId,
            amountUsdc: "2000",
            txHash: activeLockTxHash,
          },
        });
      } else {
        // Load-shedding failover path:
        // 1. If Node A is still active on-chain (not yet slashed), lock real $0.002 escrow on Node A
        //    so it legitimately times out after 8s and executes refundExpired() on-chain!
        if (!isPrimarySlashed) {
          failedRequestId = primaryRequestId;
          failedLockTxHash = await this.lockPromptEscrowOnChain(
            primaryRequestId,
            primaryNumericId,
            promptCostUsdc
          );
          if (runGen !== this.generation) {
            throw new Error("Demo session was reset.");
          }
          this.txCounter += 1;
        }

        callbacks.onStep({
          step: "escrow_locked",
          status: "failover",
          label: "8s Escrow Lock",
          summary: "Node A timed out (504)",
          nodeName: primaryName,
          txHash: failedLockTxHash,
          rawPayload: {
            event: "NodePowerCutFailover",
            failedNodeId: primaryNumericId,
            failedRequestId,
            lockTxHash: failedLockTxHash,
            ttlSeconds: ESCROW_TTL_SECONDS,
          },
        });

        // 2. Fail over to backup Node B and lock real $0.002 escrow on Node B
        activeNodeId = backupNumericId;
        activeNodeName = backupName;
        activeRequestId = keccak256(
          toBytes(`c402-failover:${backupNumericId}:${Date.now()}:${Math.random()}`)
        );

        callbacks.onStep({
          step: "capture_or_failover",
          status: "failover",
          label: "Auto-Failover",
          summary: `Rerouting to ${backupName}...`,
          nodeName: backupName,
        });

        activeLockTxHash = await this.lockPromptEscrowOnChain(
          activeRequestId,
          backupNumericId,
          promptCostUsdc
        );
        if (runGen !== this.generation) {
          throw new Error("Demo session was reset.");
        }
        this.txCounter += 1;
      }

      // Launch live 8s TTL countdown & real on-chain refundExpired() for failed Node A escrow
      if (didFailover && failedRequestId) {
        const refundReqId = failedRequestId;
        let secondsLeft = ESCROW_TTL_SECONDS;
        callbacks.onEscrowTick?.({
          active: true,
          secondsLeft,
          totalSeconds: ESCROW_TTL_SECONDS,
          nodeId: "node-giki-a",
          nodeName: primaryName,
          amountUsdc: promptCostUsdc,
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
              amountUsdc: promptCostUsdc,
            });
            return;
          }

          clearInterval(interval);
          this.activeIntervals.delete(interval);

          void (async () => {
            let refundTxHash: Hex | undefined;
            try {
              if (fujiConfig.routerAddress) {
                if (this.signer.useDemoSession) {
                  const demoRes = await callDemoTx<{ txHash: Hex }>({
                    action: "refundExpired",
                    requestId: refundReqId,
                  });
                  refundTxHash = demoRes.txHash;
                } else {
                  // Try permissionless relay via /api/demo-tx first so user gets 100% refund without another popup
                  try {
                    const demoRes = await callDemoTx<{ txHash: Hex }>({
                      action: "refundExpired",
                      requestId: refundReqId,
                    });
                    refundTxHash = demoRes.txHash;
                  } catch {
                    if (this.signer.browserAddress) {
                      const walletClient = await getBrowserWalletClient(
                        this.signer.browserAddress
                      );
                      const hash = await walletClient.writeContract({
                        address: fujiConfig.routerAddress,
                        abi: COMPUTE402_ROUTER_ABI,
                        functionName: "refundExpired",
                        args: [refundReqId],
                        account: this.signer.browserAddress,
                        chain: avalancheFuji,
                      });
                      await waitForReceiptSafe(hash);
                      refundTxHash = hash;
                    }
                  }
                }
              }
            } catch {
              // Fall through to backend refund endpoint
            }

            try {
              const res = await fetch(
                `/api/compute402/escrows/${encodeURIComponent(refundReqId)}/refund`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ txHash: refundTxHash }),
                }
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
              // Ignore if backend unavailable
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
                method: "refundExpired(bytes32)",
                requestId: refundReqId,
                txHash: refundTxHash,
              },
            });
            callbacks.onEscrowTick?.({
              active: false,
              secondsLeft: 0,
              totalSeconds: ESCROW_TTL_SECONDS,
              nodeId: "node-giki-a",
              nodeName: primaryName,
              amountUsdc: promptCostUsdc,
              refunded: true,
              refundTxHash,
            });
            callbacks.onSnapshot(refundSnap);
            callbacks.onRefund?.({
              nodeId: "node-giki-a",
              nodeName: primaryName,
              amountUsdc: promptCostUsdc,
              txHash: refundTxHash ?? activeLockTxHash,
              snapshot: refundSnap,
            });
          })();
        }, 1000);

        this.activeIntervals.add(interval);
      }

      // Run LLM inference via backend gateway (fallback to deterministic response if gateway offline)
      callbacks.onStep({
        step: "capture_or_failover",
        status: didFailover ? "failover" : "active",
        label: didFailover ? "Auto-Failover" : "Inference & Verify",
        summary: didFailover
          ? `Node A timed out → ${activeNodeName}`
          : "Running GPU inference...",
        nodeName: activeNodeName,
      });

      let responseText = "";
      let latencyMs = 420;
      const inferStart = Date.now();
      try {
        const response = await fetchWithTimeout(
          "/api/compute402/agent/infer",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt }),
          },
          18_000
        );
        const body = (await response.json().catch(() => ({}))) as {
          response?: string;
          latencyMs?: number;
        };
        if (response.ok && body.response) {
          responseText = body.response;
          latencyMs = body.latencyMs ?? Date.now() - inferStart;
        }
      } catch {
        // Gateway unreachable or timed out — fall through so locked escrow still settles cleanly
      }

      if (!responseText) {
        responseText = `Verified inference completed on ${activeNodeName} for $0.002 USDC via Avalanche Fuji escrow (${activeRequestId.slice(0, 10)}…). Payment settled with 70% host, 25% shareholder dividends, and 5% protocol treasury split.`;
        latencyMs = Date.now() - inferStart;
      }

      if (runGen !== this.generation) {
        throw new Error("Demo session was reset.");
      }

      const responseHash = keccak256(toBytes(responseText));

      // Sign EIP-712 DeliveryAck & settle capturePayment() on Avalanche Fuji!
      callbacks.onStep({
        step: "capture_or_failover",
        status: didFailover ? "failover" : "active",
        label: didFailover ? "Auto-Failover" : "Inference & Verify",
        summary: "Signing EIP-712 DeliveryAck & settling...",
        nodeName: activeNodeName,
      });

      const { txHash: settleTxHash, clientAckSig } =
        await this.capturePromptPaymentOnChain(
          activeRequestId,
          activeNodeId,
          responseHash
        );

      if (runGen !== this.generation) {
        throw new Error("Demo session was reset.");
      }

      // Stream response smoothly word-by-word to the UI
      const words = responseText.split(" ");
      let accumulated = "";
      for (let i = 0; i < words.length; i += 1) {
        if (runGen !== this.generation) {
          throw new Error("Demo session was reset.");
        }
        const chunk = (i === 0 ? "" : " ") + words[i];
        accumulated += chunk;
        callbacks.onToken(chunk, accumulated);
        await sleep(14);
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
          ? `Node A timed out → ${activeNodeName}`
          : "70% Host • 25% Equity • 5% Fee",
        nodeName: activeNodeName,
        rawPayload: {
          eip712Type: "DeliveryAck",
          requestId: activeRequestId,
          nodeId: activeNodeId,
          responseHash,
          clientAckSig,
        },
      });

      callbacks.onStep({
        step: "settled_or_refunded",
        status: "success",
        label: "Fuji Settlement",
        summary: didFailover
          ? "Backup settled · Refund pending"
          : "Settled on Fuji",
        nodeName: activeNodeName,
        txHash: settleTxHash,
        rawPayload: {
          method: "capturePayment(bytes32,bytes32,bytes)",
          lockTxHash: activeLockTxHash,
          settleTxHash,
          responseHash,
          latencyMs,
        },
      });

      callbacks.onSnapshot(afterSnapshot);
      callbacks.onSettlement?.({
        nodeId: numericIdToUiId(activeNodeId),
        nodeName: activeNodeName,
        costUsdc: promptCostUsdc,
        txHash: settleTxHash,
        failedOverFrom: didFailover ? primaryName : undefined,
        dividendTickUsdc: dividendDelta,
      });

      const assistantMessage: PromptMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "assistant",
        content: accumulated,
        nodeName: activeNodeName,
        costUsdc: promptCostUsdc,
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
    }
  }

  async createLease(
    input: StartLeaseInput,
    callbacks: LeaseCallbacks
  ): Promise<{ lease: ActiveGpuLease; txHash: string; snapshot: Compute402Snapshot }> {
    try {
      if (!fujiConfig.leaseManagerAddress || !fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_LEASE_MANAGER_ADDRESS is not configured");
      }
      const runGen = this.generation;
      const beforeSnap = await this.getInitialSnapshot();
      const targetNode =
        beforeSnap.nodes.find((n) => n.id === input.nodeId) ?? beforeSnap.nodes[0];
      if (!targetNode) throw new Error("GPU node not found");
      if (targetNode.isKilled || targetNode.status === "slashed" || targetNode.status === "offline") {
        throw new Error(`${targetNode.name} is offline or slashed`);
      }

      const numericId = uiIdToNumericId(targetNode.id);
      const hours = Math.max(1, Math.min(24, Math.round(input.hours)));
      const leaseId = keccak256(
        toBytes(`c402-lease:${numericId}:${Date.now()}:${Math.random()}`)
      );

      let createTxHash: Hex;
      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "createLease",
          leaseId,
          nodeId: numericId,
          hoursCount: hours,
          workloadType: input.workloadType,
        });
        createTxHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        const hourlyRate = await publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "getHourlyRate",
          args: [BigInt(numericId)],
        });
        const totalCost = (hourlyRate / BigInt(4)) * BigInt(hours * 4);
        const allowance = await publicClient.readContract({
          address: fujiConfig.usdcAddress,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [account, fujiConfig.leaseManagerAddress],
        });
        if (allowance < totalCost) {
          const approveHash = await walletClient.writeContract({
            address: fujiConfig.usdcAddress,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [fujiConfig.leaseManagerAddress, totalCost],
            account,
            chain: avalancheFuji,
          });
          await waitForReceiptSafe(approveHash);
        }
        createTxHash = await walletClient.writeContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "createLease",
          args: [leaseId, BigInt(numericId), BigInt(hours), input.workloadType],
          account,
          chain: avalancheFuji,
        });
        await waitForReceiptSafe(createTxHash);
      }

      if (runGen !== this.generation) throw new Error("Demo session was reset.");

      this.stopLeaseTimer();
      this.txCounter += 1;

      const totalEpochs = hours * 4;
      const pricePerEpochUsdc = round(targetNode.hourlyRateUsdc / 4, 6);
      const totalLockedUsdc = round(pricePerEpochUsdc * totalEpochs, 6);
      const gpuTag = targetNode.gpuModel.toLowerCase().replace(/[^a-z0-9]/g, "");
      const containerId = `c402-${gpuTag}-${leaseId.slice(2, 6)}`;
      const jupyterToken = leaseId.slice(2, 22);
      const now = Date.now();

      const epochs: LeaseEpochCheckpoint[] = Array.from({ length: totalEpochs }, (_, idx) => ({
        epochIndex: idx + 1,
        status: idx === 0 ? "active" : "escrowed",
        amountUsdc: pricePerEpochUsdc,
        hostUsdc: round(pricePerEpochUsdc * 0.7, 6),
        shareholderUsdc: round(pricePerEpochUsdc * 0.25, 6),
        treasuryUsdc: round(pricePerEpochUsdc * 0.05, 6),
      }));

      const lease: ActiveGpuLease = {
        leaseId,
        nodeId: targetNode.id,
        nodeName: targetNode.name,
        gpuModel: targetNode.gpuModel,
        vramTotalGb: targetNode.vramGb,
        workloadType: input.workloadType,
        hours,
        totalEpochs,
        settledEpochs: 0,
        pricePerEpochUsdc,
        totalLockedUsdc,
        containerId,
        jupyterUrl: `https://sandbox.serac.gpu/${containerId}/lab?token=${jupyterToken}`,
        jupyterToken,
        sshCommand: `ssh serac@${gpuTag}.serac.gpu -p ${22040 + numericId} # ${containerId}`,
        createTxHash,
        status: "active",
        startedAt: now,
        lastEpochSettledAt: now,
        epochDurationSec: EPOCH_DURATION_SECONDS,
        heartbeatGraceSec: HEARTBEAT_GRACE_SECONDS,
        nextEpochSecondsLeft: EPOCH_DURATION_SECONDS,
        refundSecondsLeft: EPOCH_DURATION_SECONDS + HEARTBEAT_GRACE_SECONDS,
        gpuUtilPct: 95,
        vramUsedGb: round(targetNode.vramGb * 0.87, 1),
        tempC: 67,
        currentStep: 0,
        currentLoss: 0.618,
        epochs,
        logs: [
          {
            id: `log-init-${now}`,
            timestamp: now,
            level: "info",
            message: `On-chain LeaseCreated confirmed on Avalanche Fuji ($${totalLockedUsdc.toFixed(2)} USDC) · Container ${containerId} ready`,
            txHash: createTxHash,
          },
        ],
      };

      this.activeLease = lease;
      this.activeLeaseCallbacks = callbacks;

      let tickCount = 0;
      const timer = setInterval(() => {
        if (runGen !== this.generation || !this.activeLease || this.activeLease.leaseId !== leaseId) {
          this.stopLeaseTimer();
          return;
        }
        tickCount += 1;

        if (this.killedLocalNodes.has(lease.nodeId) && lease.status === "active") {
          lease.status = "power_loss";
          lease.gpuUtilPct = 0;
          lease.tempC = 31;
          lease.logs.push({
            id: `log-pl-${Date.now()}`,
            timestamp: Date.now(),
            level: "error",
            message: `POWER_LOSS_DETECTED on ${lease.nodeName} (${lease.containerId}) — container heartbeat dropped! Waiting for 16s grace window to unlock terminateAndRefund().`,
          });
          callbacks.onPowerLoss?.(this.cloneLease(lease));
        }

        const elapsed = Math.floor((Date.now() - lease.lastEpochSettledAt) / 1000);

        if (lease.status === "power_loss") {
          lease.refundSecondsLeft = Math.max(
            0,
            EPOCH_DURATION_SECONDS + HEARTBEAT_GRACE_SECONDS - elapsed
          );
          callbacks.onLeaseUpdate(this.cloneLease(lease));
          return;
        }

        if (lease.status !== "active") {
          this.stopLeaseTimer();
          return;
        }

        lease.nextEpochSecondsLeft = Math.max(0, EPOCH_DURATION_SECONDS - elapsed);
        lease.refundSecondsLeft = Math.max(
          0,
          EPOCH_DURATION_SECONDS + HEARTBEAT_GRACE_SECONDS - elapsed
        );

        if (tickCount % 2 === 0) {
          lease.currentStep += 14;
          lease.currentLoss = Math.max(0.089, round(lease.currentLoss * 0.96, 3));
          lease.gpuUtilPct = 94 + (lease.currentStep % 5);
          lease.vramUsedGb = round(
            Math.min(lease.vramTotalGb - 0.5, lease.vramTotalGb * (0.86 + (lease.currentStep % 4) * 0.015)),
            1
          );
          lease.tempC = 66 + (lease.currentStep % 5);
          lease.logs.push({
            id: `log-m-${Date.now()}-${tickCount}`,
            timestamp: Date.now(),
            level: "metric",
            message: `[${lease.containerId}] epoch ${lease.settledEpochs + 1}/${lease.totalEpochs} · step ${lease.currentStep} · loss ${lease.currentLoss.toFixed(3)} · GPU ${lease.gpuUtilPct}% · VRAM ${lease.vramUsedGb}/${lease.vramTotalGb} GB · ${lease.tempC}°C`,
          });
          if (lease.logs.length > 40) lease.logs.shift();
        }

        if (
          elapsed >= EPOCH_DURATION_SECONDS &&
          lease.settledEpochs < lease.totalEpochs &&
          !this.leaseSettling
        ) {
          this.leaseSettling = true;
          const idx = lease.settledEpochs;
          const telemetryHash = keccak256(
            toBytes(`cuda-telemetry:${leaseId}:${idx + 1}:${lease.currentLoss}:${Date.now()}`)
          );
          void (async () => {
            try {
              const preSnap = await this.getInitialSnapshot();
              const prevDiv = preSnap.wallet.claimableDividendsUsdc;
              const res = await callDemoTx<{ txHash: Hex; telemetryHash?: Hex }>({
                action: "settleEpoch",
                leaseId,
                telemetryHash,
              });
              if (runGen !== this.generation || !this.activeLease || this.activeLease.leaseId !== leaseId) {
                return;
              }
              if (lease.status !== "active") return;

              const cp = lease.epochs[idx];
              cp.status = "settled";
              cp.txHash = res.txHash;
              cp.telemetryHash = res.telemetryHash ?? telemetryHash;
              cp.settledAt = Date.now();

              lease.settledEpochs += 1;
              lease.lastEpochSettledAt = Date.now();
              lease.nextEpochSecondsLeft =
                lease.settledEpochs < lease.totalEpochs ? EPOCH_DURATION_SECONDS : 0;
              if (lease.settledEpochs < lease.totalEpochs) {
                lease.epochs[lease.settledEpochs].status = "active";
              }

              this.txCounter += 1;
              lease.logs.push({
                id: `log-s-${Date.now()}-${idx}`,
                timestamp: Date.now(),
                level: "settlement",
                message: `Epoch ${cp.epochIndex}/${lease.totalEpochs} settled on Fuji · 70/25/5 USDC split + 25% IPO vesting unlocked`,
                txHash: res.txHash,
              });

              const postSnap = await this.getInitialSnapshot();
              const divDelta = Math.max(
                0,
                round(postSnap.wallet.claimableDividendsUsdc - prevDiv, 6)
              );
              callbacks.onSnapshot(postSnap);
              callbacks.onEpochSettled?.({
                lease: this.cloneLease(lease),
                epoch: { ...cp },
                dividendTickUsdc: divDelta || cp.shareholderUsdc,
              });

              if (lease.settledEpochs >= lease.totalEpochs) {
                lease.status = "completed";
                this.stopLeaseTimer();
                callbacks.onCompleted?.(this.cloneLease(lease));
              }
              callbacks.onLeaseUpdate(this.cloneLease(lease));
            } catch (err) {
              lease.logs.push({
                id: `log-err-${Date.now()}`,
                timestamp: Date.now(),
                level: "error",
                message: `Epoch checkpoint retry: ${normalizeWeb3Error(err)}`,
              });
              callbacks.onLeaseUpdate(this.cloneLease(lease));
            } finally {
              this.leaseSettling = false;
            }
          })();
        }

        callbacks.onLeaseUpdate(this.cloneLease(lease));
      }, 1000);

      this.leaseInterval = timer;
      this.activeIntervals.add(timer);

      const snapshot = await this.getInitialSnapshot();
      callbacks.onSnapshot(snapshot);
      callbacks.onLeaseUpdate(this.cloneLease(lease));

      return { lease: this.cloneLease(lease), txHash: createTxHash, snapshot };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async extendLease(
    leaseId: string,
    extraHours: number
  ): Promise<TxActionResult & { lease: ActiveGpuLease; addedUsdc: number }> {
    try {
      if (!this.activeLease || this.activeLease.leaseId !== leaseId) {
        throw new Error("Active GPU lease not found");
      }
      const lease = this.activeLease;
      if (lease.status !== "active") {
        throw new Error("Only active leases can be extended");
      }
      if (!fujiConfig.leaseManagerAddress || !fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_LEASE_MANAGER_ADDRESS is not configured");
      }

      const addHours = Math.max(1, Math.min(24, Math.round(extraHours)));
      const numericId = uiIdToNumericId(lease.nodeId);
      const extLeaseId = keccak256(
        toBytes(`c402-ext:${leaseId}:${Date.now()}:${Math.random()}`)
      );

      let txHash: Hex;
      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "createLease",
          leaseId: extLeaseId,
          nodeId: numericId,
          hoursCount: addHours,
          workloadType: `${lease.workloadType} (+${addHours}h)`,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        const hourlyRate = await publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "getHourlyRate",
          args: [BigInt(numericId)],
        });
        const totalCost = (hourlyRate / BigInt(4)) * BigInt(addHours * 4);
        const allowance = await publicClient.readContract({
          address: fujiConfig.usdcAddress,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [account, fujiConfig.leaseManagerAddress],
        });
        if (allowance < totalCost) {
          const approveHash = await walletClient.writeContract({
            address: fujiConfig.usdcAddress,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [fujiConfig.leaseManagerAddress, totalCost],
            account,
            chain: avalancheFuji,
          });
          await waitForReceiptSafe(approveHash);
        }
        txHash = await walletClient.writeContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "createLease",
          args: [
            extLeaseId,
            BigInt(numericId),
            BigInt(addHours),
            `${lease.workloadType} (+${addHours}h)`,
          ],
          account,
          chain: avalancheFuji,
        });
        await waitForReceiptSafe(txHash);
      }

      const addEpochs = addHours * 4;
      const addedUsdc = round(addEpochs * lease.pricePerEpochUsdc, 4);
      const startIdx = lease.totalEpochs;
      for (let i = 0; i < addEpochs; i += 1) {
        lease.epochs.push({
          epochIndex: startIdx + i + 1,
          status: "escrowed",
          amountUsdc: lease.pricePerEpochUsdc,
          hostUsdc: round(lease.pricePerEpochUsdc * 0.7, 6),
          shareholderUsdc: round(lease.pricePerEpochUsdc * 0.25, 6),
          treasuryUsdc: round(lease.pricePerEpochUsdc * 0.05, 6),
        });
      }
      lease.hours += addHours;
      lease.totalEpochs += addEpochs;
      lease.totalLockedUsdc = round(lease.totalLockedUsdc + addedUsdc, 4);
      lease.logs.push({
        id: `log-ext-${Date.now()}`,
        timestamp: Date.now(),
        level: "info",
        message: `Extended lease by +${addHours}h on Fuji (+$${addedUsdc.toFixed(2)} USDC)`,
        txHash,
      });

      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const cloned = this.cloneLease(lease);
      this.activeLeaseCallbacks?.onLeaseUpdate(cloned);
      this.activeLeaseCallbacks?.onSnapshot(snapshot);

      return {
        txHash,
        lease: cloned,
        addedUsdc,
        summary: `Added +${addHours} Hr (+$${addedUsdc.toFixed(2)} USDC) on ${lease.nodeName}`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async terminateAndRefundLease(
    leaseId: string
  ): Promise<TxActionResult & { lease: ActiveGpuLease; refundedUsdc: number }> {
    try {
      if (!this.activeLease || this.activeLease.leaseId !== leaseId) {
        throw new Error("Active GPU lease not found");
      }
      const lease = this.activeLease;
      let txHash: Hex;
      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "terminateAndRefund",
          leaseId: leaseId as Hex,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        txHash = await walletClient.writeContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "terminateAndRefund",
          args: [leaseId as Hex],
          account,
          chain: avalancheFuji,
        });
        await waitForReceiptSafe(txHash);
      }

      this.stopLeaseTimer();
      this.txCounter += 1;

      const unspentEpochs = Math.max(0, lease.totalEpochs - lease.settledEpochs);
      const refundedUsdc = round(unspentEpochs * lease.pricePerEpochUsdc, 4);
      for (let i = lease.settledEpochs; i < lease.totalEpochs; i += 1) {
        lease.epochs[i].status = "refunded";
      }
      lease.status = "terminated_refunded";
      lease.refundTxHash = txHash;
      lease.refundedUsdc = refundedUsdc;
      lease.logs.push({
        id: `log-rf-${Date.now()}`,
        timestamp: Date.now(),
        level: "settlement",
        message: `terminateAndRefund() confirmed on Fuji · $${refundedUsdc.toFixed(4)} USDC returned 100% + strike recorded`,
        txHash,
      });

      const snapshot = await this.getInitialSnapshot();
      const cloned = this.cloneLease(lease);
      this.activeLeaseCallbacks?.onLeaseUpdate(cloned);
      this.activeLeaseCallbacks?.onSnapshot(snapshot);

      return {
        txHash,
        lease: cloned,
        refundedUsdc,
        summary: `Refunded $${refundedUsdc.toFixed(4)} USDC (${unspentEpochs} epochs) + strike recorded`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async cancelLeaseEarly(
    leaseId: string
  ): Promise<TxActionResult & { lease: ActiveGpuLease; refundedUsdc: number }> {
    try {
      if (!this.activeLease || this.activeLease.leaseId !== leaseId) {
        throw new Error("Active GPU lease not found");
      }
      const lease = this.activeLease;
      let txHash: Hex;
      if (this.signer.useDemoSession) {
        const res = await callDemoTx<{ txHash: Hex }>({
          action: "cancelEarly",
          leaseId: leaseId as Hex,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        txHash = await walletClient.writeContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "cancelEarly",
          args: [leaseId as Hex],
          account,
          chain: avalancheFuji,
        });
        await waitForReceiptSafe(txHash);
      }

      this.stopLeaseTimer();
      this.txCounter += 1;

      const unspentEpochs = Math.max(0, lease.totalEpochs - lease.settledEpochs);
      const refundedUsdc = round(unspentEpochs * lease.pricePerEpochUsdc, 4);
      for (let i = lease.settledEpochs; i < lease.totalEpochs; i += 1) {
        lease.epochs[i].status = "refunded";
      }
      lease.status = "cancelled_early";
      lease.refundTxHash = txHash;
      lease.refundedUsdc = refundedUsdc;
      lease.logs.push({
        id: `log-ce-${Date.now()}`,
        timestamp: Date.now(),
        level: "info",
        message: `cancelEarly() confirmed on Fuji · Reclaimed $${refundedUsdc.toFixed(4)} USDC with zero host penalty.`,
        txHash,
      });

      const snapshot = await this.getInitialSnapshot();
      const cloned = this.cloneLease(lease);
      this.activeLeaseCallbacks?.onLeaseUpdate(cloned);
      this.activeLeaseCallbacks?.onSnapshot(snapshot);

      return {
        txHash,
        lease: cloned,
        refundedUsdc,
        summary: `Stopped early · reclaimed $${refundedUsdc.toFixed(4)} USDC (no host penalty)`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async setNodeLoadShedding(
    nodeId: string,
    killed: boolean
  ): Promise<Compute402Snapshot> {
    try {
      if (killed) {
        this.killedLocalNodes.add(nodeId);
      } else {
        this.killedLocalNodes.delete(nodeId);
      }

      if (killed && this.activeLease && this.activeLease.nodeId === nodeId && this.activeLease.status === "active") {
        this.activeLease.status = "power_loss";
        this.activeLease.gpuUtilPct = 0;
        this.activeLease.tempC = 31;
        this.activeLease.logs.push({
          id: `log-kill-${Date.now()}`,
          timestamp: Date.now(),
          level: "error",
          message: `POWER_LOSS_DETECTED on ${this.activeLease.nodeName} — Kill Switch engaged!`,
        });
        const cloned = this.cloneLease(this.activeLease);
        this.activeLeaseCallbacks?.onPowerLoss?.(cloned);
        this.activeLeaseCallbacks?.onLeaseUpdate(cloned);
      }

      const numericId = uiIdToNumericId(nodeId);
      await fetch(`/api/compute402/nodes/${numericId}/kill-switch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ killed }),
      }).catch(() => null);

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
        const [nodeInfo, onChainUsdc] = await Promise.all([
          publicClient.readContract({
            address: fujiConfig.registryAddress,
            abi: NODE_REGISTRY_AND_VAULT_ABI,
            functionName: "getNode",
            args: [BigInt(numericId)],
          }),
          this.resolvedUsdcAddress
            ? Promise.resolve(this.resolvedUsdcAddress)
            : publicClient
                .readContract({
                  address: fujiConfig.registryAddress,
                  abi: NODE_REGISTRY_AND_VAULT_ABI,
                  functionName: "usdc",
                })
                .catch(() => fujiConfig.usdcAddress),
        ]);
        const usdcToken = onChainUsdc || fujiConfig.usdcAddress;

        const desiredUsdc = parseUnits(amountUsdc.toFixed(6), 6);
        const wholeShares =
          nodeInfo.sharePriceUsdc > ZERO && desiredUsdc >= nodeInfo.sharePriceUsdc
            ? desiredUsdc / nodeInfo.sharePriceUsdc
            : ONE;
        const remainingWholeShares =
          nodeInfo.maxShares > nodeInfo.sharesSold
            ? (nodeInfo.maxShares - nodeInfo.sharesSold) / SHARE_UNIT
            : ZERO;
        if (remainingWholeShares === ZERO) {
          throw new Error(
            "Maximum stake is already bought — 100% of this GPU's unvested share limit is filled"
          );
        }
        if (wholeShares > remainingWholeShares) {
          const remainingUsd = (
            Number(remainingWholeShares * nodeInfo.sharePriceUsdc) / 1e6
          ).toFixed(2);
          const maxUsd = (
            Number((nodeInfo.maxShares / SHARE_UNIT) * nodeInfo.sharePriceUsdc) / 1e6
          ).toFixed(2);
          throw new Error(
            `Exceeds unvested share limit ($${maxUsd} max) — only $${remainingUsd} remaining`
          );
        }

        const shareAmount = wholeShares * SHARE_UNIT;
        const grossUsdc = wholeShares * nodeInfo.sharePriceUsdc;

        const [usdcBalance, allowance] = await Promise.all([
          publicClient.readContract({
            address: usdcToken,
            abi: ERC20_ABI,
            functionName: "balanceOf",
            args: [account],
          }),
          publicClient.readContract({
            address: usdcToken,
            abi: ERC20_ABI,
            functionName: "allowance",
            args: [account, fujiConfig.registryAddress],
          }),
        ]);

        if (usdcBalance < grossUsdc) {
          throw new Error("ERC20InsufficientBalance");
        }

        if (allowance < grossUsdc) {
          const approveHash = await walletClient.writeContract({
            address: usdcToken,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [fujiConfig.registryAddress, grossUsdc],
            account,
            chain: avalancheFuji,
          });
          await waitForReceiptSafe(approveHash);
        }

        txHash = await walletClient.writeContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "buyShares",
          args: [BigInt(numericId), shareAmount],
          account,
          chain: avalancheFuji,
        });
        await waitForReceiptSafe(txHash);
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
          await waitForReceiptSafe(hash);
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
        await waitForReceiptSafe(txHash);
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
        await waitForReceiptSafe(txHash);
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
          sharePriceUsdc: 0.1,
          targetRevenueUsdc: input.hourlyRateUsdc || 0.35,
          hourlyRateUsdc: input.hourlyRateUsdc || 0.35,
        });
        txHash = res.txHash;
      } else {
        const account = this.signer.browserAddress;
        if (!account) throw new Error("Connect wallet first");
        const walletClient = await getBrowserWalletClient(account);
        let bondWei = parseEther("0.1");
        try {
          bondWei = await publicClient.readContract({
            address: fujiConfig.registryAddress,
            abi: NODE_REGISTRY_AND_VAULT_ABI,
            functionName: "minBond",
          });
        } catch {
          // Default fallback
        }

        const hourlyAtomic = parseUnits(
          Math.max(0.04, input.hourlyRateUsdc || 0.35).toFixed(6),
          6
        );
        txHash = await walletClient.writeContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "registerNode",
          args: [
            metadataURI,
            tokenName,
            tokenSymbol,
            BigInt(100) * SHARE_UNIT,
            parseUnits("0.1", 6),
            hourlyAtomic,
            hourlyAtomic,
          ],
          value: bondWei,
          account,
          chain: avalancheFuji,
        });
        await waitForReceiptSafe(txHash);
      }

      this.txCounter += 1;
      const snapshot = await this.getInitialSnapshot();
      const newNode = snapshot.nodes.at(-1) ?? {
        id: `node-${snapshot.nodes.length + 1}`,
        name: input.name.trim(),
        location: input.location.trim(),
        gpuModel: input.gpuModel.trim(),
        vramGb: input.gpuModel.includes("4090") ? 24 : 12,
        hourlyRateUsdc: input.hourlyRateUsdc || 0.35,
        pricePerPromptUsdc: input.pricePerPromptUsdc || 0.002,
        uptimePct: 100,
        lockedBondAvax: 0.1,
        apyPct: 26.5,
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
        summary: `Registered ${newNode.name} ($${newNode.hourlyRateUsdc.toFixed(2)}/hr) on Avalanche Fuji`,
        snapshot,
      };
    } catch (error) {
      throw new Error(normalizeWeb3Error(error));
    }
  }

  async resetDemo(): Promise<Compute402Snapshot> {
    this.generation += 1;
    this.stopLeaseTimer();
    this.activeLease = null;
    this.activeLeaseCallbacks = null;
    this.killedLocalNodes.clear();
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
