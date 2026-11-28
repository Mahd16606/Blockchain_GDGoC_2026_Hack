import { generateMockTxHash } from "@/lib/format";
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
  UserWalletState,
} from "@/lib/types";

const ESCROW_TTL_SECONDS = 8;
const EPOCH_DURATION_SECONDS = 10;
const HEARTBEAT_GRACE_SECONDS = 6;
const PRIMARY_NODE_ID = "node-giki-a";
const BACKUP_NODE_ID = "node-isb-b";
const DEMO_DIVIDEND_VISIBLE_TICK = 0.0025; // Amplified from $0.0005 base pool for clear live stage visibility
const OPERATOR_SHARE_RATIO = 0.7;
const SHAREHOLDER_SHARE_RATIO = 0.25;
const TREASURY_SHARE_RATIO = 0.05;
const NODE_BOND_AVAX = 0.2;

function round(value: number, precision = 6): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createInitialMockSnapshot(): Compute402Snapshot {
  const nodes: GpuNode[] = [
    {
      id: "node-giki-a",
      name: "GIKI-RTX4060-Hostel11",
      location: "Topi, PK",
      gpuModel: "RTX 4060",
      vramGb: 8,
      hourlyRateUsdc: 0.25,
      pricePerPromptUsdc: 0.002,
      uptimePct: 99.4,
      lockedBondAvax: 0.2,
      apyPct: 28.4,
      consecutiveFailures: 0,
      maxFailures: 3,
      milestoneCompleted: 25,
      milestoneTarget: 100,
      earnedUsdc: 184.6,
      unvestedUsdc: 420,
      status: "healthy",
      isKilled: false,
    },
    {
      id: "node-isb-b",
      name: "Islamabad-RTX4090-Backup",
      location: "Islamabad, PK",
      gpuModel: "RTX 4090",
      vramGb: 24,
      hourlyRateUsdc: 0.4,
      pricePerPromptUsdc: 0.002,
      uptimePct: 99.9,
      lockedBondAvax: 0.2,
      apyPct: 34.2,
      consecutiveFailures: 0,
      maxFailures: 3,
      milestoneCompleted: 50,
      milestoneTarget: 100,
      earnedUsdc: 312.4,
      unvestedUsdc: 610,
      status: "healthy",
      isKilled: false,
    },
    {
      id: "node-lums-c",
      name: "LUMS-A100-Lab",
      location: "Lahore, PK",
      gpuModel: "NVIDIA A100",
      vramGb: 80,
      hourlyRateUsdc: 1.2,
      pricePerPromptUsdc: 0.002,
      uptimePct: 99.8,
      lockedBondAvax: 1.0,
      apyPct: 22.5,
      consecutiveFailures: 0,
      maxFailures: 3,
      milestoneCompleted: 75,
      milestoneTarget: 100,
      earnedUsdc: 540.2,
      unvestedUsdc: 950,
      status: "healthy",
      isKilled: false,
    },
  ];

  const wallet: UserWalletState = {
    address: "0x71C4e8a93B20f17d56c4E8A1b29D4f0c3e7A9A2F",
    isConnected: true,
    isDemoSession: true,
    usdcBalance: 25.0,
    avaxBalance: 4.25,
    totalEquityUsdc: 20.0,
    claimableDividendsUsdc: 0.142,
    positions: {
      "node-giki-a": {
        shares: 20,
        equityUsdc: 20.0,
        claimableUsdc: 0.142,
      },
    },
  };

  const stats: ProtocolStats = {
    totalFujiTxs: 142,
    protocolTreasuryUsdc: 12.84,
    protocolRevenueUsdc: 12.84,
    protocolRevenueAvax: 0.05,
    activeNodes: 3,
    avgSettlementMs: 840,
  };

  return { nodes, wallet, stats };
}

function cloneSnapshot(snapshot: Compute402Snapshot): Compute402Snapshot {
  return {
    nodes: snapshot.nodes.map((node) => ({ ...node })),
    wallet: {
      ...snapshot.wallet,
      positions: Object.fromEntries(
        Object.entries(snapshot.wallet.positions).map(([key, pos]) => [
          key,
          { ...pos },
        ])
      ),
    },
    stats: { ...snapshot.stats },
  };
}

function buildMockResponseText(
  prompt: string,
  node: GpuNode,
  failedOverFrom?: string
): string {
  const lower = prompt.toLowerCase();
  if (failedOverFrom) {
    return `Completed via ${node.name} after ${failedOverFrom} timed out during a power cut. Your $0.002 USDC escrow on the primary node is auto-refunded when its 8-second timer expires, while this response settled cleanly on Avalanche Fuji.`;
  }
  if (lower.includes("avalanche") || lower.includes("fuji") || lower.includes("x402")) {
    return `SERAC pairs HTTP 402 micropayments with an 8-second Avalanche Fuji USDC escrow. Each $0.002 prompt locks funds atomically, verifies an EIP-712 DeliveryAck, and streams 70% to ${node.name}, 25% to GPU shareholders, and 5% to the protocol treasury.`;
  }
  if (lower.includes("gpu") || lower.includes("equity") || lower.includes("dividend")) {
    return `GPU micro-equities let anyone co-own idle Pakistani GPUs starting at $5 USDC. Every verified prompt on ${node.name} automatically streams 25% of revenue into shareholder dividends while keeping operator milestones and AVAX bonds accountable on-chain.`;
  }
  return `Processed on ${node.name} (${node.gpuModel}, ${node.location}) for $0.002 USDC with 8-second escrow protection. Delivery was verified via EIP-712 and settled on Avalanche Fuji with instant 70/25/5 revenue distribution.`;
}

class MockCompute402Adapter implements ICompute402Adapter {
  private state: Compute402Snapshot = createInitialMockSnapshot();
  private generation = 0;
  private activeIntervals = new Set<ReturnType<typeof setInterval>>();
  private activeLease: ActiveGpuLease | null = null;
  private activeLeaseCallbacks: LeaseCallbacks | null = null;
  private leaseInterval: ReturnType<typeof setInterval> | null = null;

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
  }

  private getSnapshot(): Compute402Snapshot {
    return cloneSnapshot(this.state);
  }

  private recomputeWalletTotals(): void {
    let totalEquity = 0;
    let totalClaimable = 0;
    for (const pos of Object.values(this.state.wallet.positions)) {
      totalEquity += pos.equityUsdc;
      totalClaimable += pos.claimableUsdc;
    }
    this.state.wallet.totalEquityUsdc = round(totalEquity, 4);
    this.state.wallet.claimableDividendsUsdc = round(totalClaimable, 4);
  }

  private recomputeActiveNodes(): void {
    this.state.stats.activeNodes = this.state.nodes.filter(
      (n) => !n.isKilled && n.status !== "offline" && n.status !== "slashed"
    ).length;
  }

  private clearAllTimers(): void {
    for (const timer of this.activeIntervals) {
      clearInterval(timer);
    }
    this.activeIntervals.clear();
  }

  private bumpUserDividends(nodeId: string, baseShareUsdc: number): number {
    const ownedPos =
      this.state.wallet.positions[nodeId] ??
      this.state.wallet.positions[PRIMARY_NODE_ID];

    if (!ownedPos || ownedPos.shares <= 0) {
      return 0;
    }

    const tick = Math.max(baseShareUsdc, DEMO_DIVIDEND_VISIBLE_TICK);
    ownedPos.claimableUsdc = round(ownedPos.claimableUsdc + tick, 4);
    this.recomputeWalletTotals();
    return tick;
  }

  async getInitialSnapshot(): Promise<Compute402Snapshot> {
    return this.getSnapshot();
  }

  async createLease(
    input: StartLeaseInput,
    callbacks: LeaseCallbacks
  ): Promise<{ lease: ActiveGpuLease; txHash: string; snapshot: Compute402Snapshot }> {
    const runGen = this.generation;
    const node =
      this.state.nodes.find((n) => n.id === input.nodeId) ?? this.state.nodes[0];
    if (!node) throw new Error("Selected GPU node not found.");
    if (node.isKilled || node.status === "offline" || node.status === "slashed") {
      throw new Error(`${node.name} is offline or slashed — choose a healthy GPU.`);
    }

    const hours = Math.max(1, Math.min(24, Math.round(input.hours)));
    const totalEpochs = hours * 4;
    const pricePerEpochUsdc = round(node.hourlyRateUsdc / 4, 6);
    const totalLockedUsdc = round(pricePerEpochUsdc * totalEpochs, 6);

    if (this.state.wallet.usdcBalance < totalLockedUsdc) {
      throw new Error("Insufficient USDC balance to escrow GPU lease.");
    }

    await sleep(320);
    if (runGen !== this.generation) throw new Error("Demo session was reset.");

    this.stopLeaseTimer();
    this.state.wallet.usdcBalance = round(
      this.state.wallet.usdcBalance - totalLockedUsdc,
      4
    );
    this.state.stats.totalFujiTxs += 1;

    const leaseId = generateMockTxHash();
    const createTxHash = generateMockTxHash();
    const gpuTag = node.gpuModel.toLowerCase().replace(/[^a-z0-9]/g, "");
    const containerId = `c402-${gpuTag}-${leaseId.slice(2, 6)}`;
    const jupyterToken = leaseId.slice(2, 22);
    const now = Date.now();

    const epochs: LeaseEpochCheckpoint[] = Array.from({ length: totalEpochs }, (_, idx) => ({
      epochIndex: idx + 1,
      status: idx === 0 ? "active" : "escrowed",
      amountUsdc: pricePerEpochUsdc,
      hostUsdc: round(pricePerEpochUsdc * OPERATOR_SHARE_RATIO, 6),
      shareholderUsdc: round(pricePerEpochUsdc * SHAREHOLDER_SHARE_RATIO, 6),
      treasuryUsdc: round(pricePerEpochUsdc * TREASURY_SHARE_RATIO, 6),
    }));

    const lease: ActiveGpuLease = {
      leaseId,
      nodeId: node.id,
      nodeName: node.name,
      gpuModel: node.gpuModel,
      vramTotalGb: node.vramGb,
      workloadType: input.workloadType,
      hours,
      totalEpochs,
      settledEpochs: 0,
      pricePerEpochUsdc,
      totalLockedUsdc,
      containerId,
      jupyterUrl: `https://sandbox.serac.gpu/${containerId}/lab?token=${jupyterToken}`,
      jupyterToken,
      sshCommand: `ssh serac@${gpuTag}.serac.gpu -p 4022 # ${containerId}`,
      createTxHash,
      status: "active",
      startedAt: now,
      lastEpochSettledAt: now,
      epochDurationSec: EPOCH_DURATION_SECONDS,
      heartbeatGraceSec: HEARTBEAT_GRACE_SECONDS,
      nextEpochSecondsLeft: EPOCH_DURATION_SECONDS,
      refundSecondsLeft: EPOCH_DURATION_SECONDS + HEARTBEAT_GRACE_SECONDS,
      gpuUtilPct: 94,
      vramUsedGb: round(node.vramGb * 0.86, 1),
      tempC: 67,
      currentStep: 0,
      currentLoss: 0.624,
      epochs,
      logs: [
        {
          id: `log-${now}`,
          timestamp: now,
          level: "info",
          message: `Escrowed $${totalLockedUsdc.toFixed(2)} USDC on ComputeLeaseManager · Provisioned sandboxed container ${containerId} (${node.gpuModel})`,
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
      const targetNode = this.state.nodes.find((n) => n.id === lease.nodeId);
      const isKilled = Boolean(targetNode?.isKilled || targetNode?.status === "slashed");

      if (isKilled && lease.status === "active") {
        lease.status = "power_loss";
        lease.gpuUtilPct = 0;
        lease.tempC = 31;
        lease.logs.push({
          id: `log-pl-${Date.now()}`,
          timestamp: Date.now(),
          level: "error",
          message: `POWER_LOSS_DETECTED on ${lease.nodeName} (${lease.containerId}) — heartbeat dropped! Grace countdown active for 100% unspent refund.`,
        });
        callbacks.onPowerLoss?.(this.cloneLease(lease));
      }

      const elapsedSinceLast = Math.floor((Date.now() - lease.lastEpochSettledAt) / 1000);

      if (lease.status === "power_loss") {
        lease.refundSecondsLeft = Math.max(
          0,
          EPOCH_DURATION_SECONDS + HEARTBEAT_GRACE_SECONDS - elapsedSinceLast
        );
        callbacks.onLeaseUpdate(this.cloneLease(lease));
        return;
      }

      if (lease.status !== "active") {
        this.stopLeaseTimer();
        return;
      }

      lease.nextEpochSecondsLeft = Math.max(0, EPOCH_DURATION_SECONDS - elapsedSinceLast);
      lease.refundSecondsLeft = Math.max(
        0,
        EPOCH_DURATION_SECONDS + HEARTBEAT_GRACE_SECONDS - elapsedSinceLast
      );

      // Emit CUDA training logs every 2 seconds
      if (tickCount % 2 === 0) {
        lease.currentStep += 16;
        lease.currentLoss = Math.max(0.088, round(lease.currentLoss * 0.955, 3));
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

      // Settle epoch every 10 seconds
      if (elapsedSinceLast >= EPOCH_DURATION_SECONDS && lease.settledEpochs < lease.totalEpochs) {
        const idx = lease.settledEpochs;
        const cp = lease.epochs[idx];
        const settleHash = generateMockTxHash();
        const telemetryHash = generateMockTxHash();

        cp.status = "settled";
        cp.txHash = settleHash;
        cp.telemetryHash = telemetryHash;
        cp.settledAt = Date.now();

        lease.settledEpochs += 1;
        lease.lastEpochSettledAt = Date.now();
        lease.nextEpochSecondsLeft =
          lease.settledEpochs < lease.totalEpochs ? EPOCH_DURATION_SECONDS : 0;

        if (lease.settledEpochs < lease.totalEpochs) {
          lease.epochs[lease.settledEpochs].status = "active";
        }

        // Apply 70/25/5 economics & +25% vesting milestone jump
        if (targetNode) {
          targetNode.earnedUsdc = round(targetNode.earnedUsdc + cp.hostUsdc, 4);
          targetNode.milestoneCompleted = Math.min(
            targetNode.milestoneTarget,
            targetNode.milestoneCompleted + 25
          );
          targetNode.consecutiveFailures = 0;
        }
        this.state.stats.totalFujiTxs += 1;
        this.state.stats.protocolTreasuryUsdc = round(
          this.state.stats.protocolTreasuryUsdc + cp.treasuryUsdc,
          6
        );
        this.state.stats.protocolRevenueUsdc = this.state.stats.protocolTreasuryUsdc;

        const dividendTickUsdc = this.bumpUserDividends(lease.nodeId, cp.shareholderUsdc);

        lease.logs.push({
          id: `log-s-${Date.now()}-${idx}`,
          timestamp: Date.now(),
          level: "settlement",
          message: `Epoch ${cp.epochIndex}/${lease.totalEpochs} settled on Fuji · 70% Host ($${cp.hostUsdc.toFixed(4)}) / 25% Shareholders ($${cp.shareholderUsdc.toFixed(4)}) / 5% Treasury ($${cp.treasuryUsdc.toFixed(4)}) · +25% IPO Vesting unlocked`,
          txHash: settleHash,
        });

        const updatedSnap = this.getSnapshot();
        callbacks.onSnapshot(updatedSnap);
        callbacks.onEpochSettled?.({
          lease: this.cloneLease(lease),
          epoch: { ...cp },
          dividendTickUsdc,
        });

        if (lease.settledEpochs >= lease.totalEpochs) {
          lease.status = "completed";
          this.stopLeaseTimer();
          lease.logs.push({
            id: `log-c-${Date.now()}`,
            timestamp: Date.now(),
            level: "settlement",
            message: `Lease completed (${lease.totalEpochs}/${lease.totalEpochs} epochs). Container archived cleanly.`,
            txHash: settleHash,
          });
          callbacks.onCompleted?.(this.cloneLease(lease));
        }
      }

      callbacks.onLeaseUpdate(this.cloneLease(lease));
    }, 1000);

    this.leaseInterval = timer;
    this.activeIntervals.add(timer);

    const snapshot = this.getSnapshot();
    callbacks.onSnapshot(snapshot);
    callbacks.onLeaseUpdate(this.cloneLease(lease));

    return { lease: this.cloneLease(lease), txHash: createTxHash, snapshot };
  }

  async extendLease(
    leaseId: string,
    extraHours: number
  ): Promise<TxActionResult & { lease: ActiveGpuLease; addedUsdc: number }> {
    if (!this.activeLease || this.activeLease.leaseId !== leaseId) {
      throw new Error("Active GPU lease not found.");
    }
    const lease = this.activeLease;
    if (lease.status !== "active") {
      throw new Error("Only running leases can be extended.");
    }

    const addHours = Math.max(1, Math.min(24, Math.round(extraHours)));
    const addEpochs = addHours * 4;
    const addedUsdc = round(addEpochs * lease.pricePerEpochUsdc, 4);

    if (this.state.wallet.usdcBalance < addedUsdc) {
      throw new Error("Insufficient USDC balance to extend GPU lease.");
    }

    await sleep(260);

    const txHash = generateMockTxHash();
    const startIdx = lease.totalEpochs;
    for (let i = 0; i < addEpochs; i += 1) {
      lease.epochs.push({
        epochIndex: startIdx + i + 1,
        status: "escrowed",
        amountUsdc: lease.pricePerEpochUsdc,
        hostUsdc: round(lease.pricePerEpochUsdc * OPERATOR_SHARE_RATIO, 6),
        shareholderUsdc: round(lease.pricePerEpochUsdc * SHAREHOLDER_SHARE_RATIO, 6),
        treasuryUsdc: round(lease.pricePerEpochUsdc * TREASURY_SHARE_RATIO, 6),
      });
    }

    lease.hours += addHours;
    lease.totalEpochs += addEpochs;
    lease.totalLockedUsdc = round(lease.totalLockedUsdc + addedUsdc, 4);
    lease.logs.push({
      id: `log-ext-${Date.now()}`,
      timestamp: Date.now(),
      level: "info",
      message: `Extended lease by +${addHours}h (+$${addedUsdc.toFixed(2)} USDC locked in escrow)`,
      txHash,
    });

    this.state.wallet.usdcBalance = round(this.state.wallet.usdcBalance - addedUsdc, 4);
    this.state.stats.totalFujiTxs += 1;

    const snapshot = this.getSnapshot();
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
  }

  async terminateAndRefundLease(
    leaseId: string
  ): Promise<TxActionResult & { lease: ActiveGpuLease; refundedUsdc: number }> {
    if (!this.activeLease || this.activeLease.leaseId !== leaseId) {
      throw new Error("Active GPU lease not found.");
    }
    const lease = this.activeLease;
    if (lease.status !== "power_loss" && lease.status !== "active") {
      throw new Error("Lease already finalized.");
    }
    if (lease.refundSecondsLeft > 0) {
      throw new Error(`Wait ${lease.refundSecondsLeft}s for heartbeat grace window.`);
    }

    await sleep(320);
    this.stopLeaseTimer();

    const unspentEpochs = lease.totalEpochs - lease.settledEpochs;
    const refundedUsdc = round(unspentEpochs * lease.pricePerEpochUsdc, 4);
    const txHash = generateMockTxHash();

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
      message: `terminateAndRefund() confirmed · $${refundedUsdc.toFixed(4)} USDC (${unspentEpochs} unused epochs) returned 100% + failure strike recorded`,
      txHash,
    });

    this.state.wallet.usdcBalance = round(this.state.wallet.usdcBalance + refundedUsdc, 4);
    this.state.stats.totalFujiTxs += 1;

    const targetNode = this.state.nodes.find((n) => n.id === lease.nodeId);
    if (targetNode && targetNode.status !== "slashed") {
      targetNode.consecutiveFailures = Math.min(
        targetNode.maxFailures,
        targetNode.consecutiveFailures + 1
      );
      targetNode.status = targetNode.isKilled ? "offline" : "degraded";
    }

    const snapshot = this.getSnapshot();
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
  }

  async cancelLeaseEarly(
    leaseId: string
  ): Promise<TxActionResult & { lease: ActiveGpuLease; refundedUsdc: number }> {
    if (!this.activeLease || this.activeLease.leaseId !== leaseId) {
      throw new Error("Active GPU lease not found.");
    }
    const lease = this.activeLease;
    if (lease.status !== "active" && lease.status !== "power_loss") {
      throw new Error("Lease already finalized.");
    }

    await sleep(280);
    this.stopLeaseTimer();

    const txHash = generateMockTxHash();

    // If stopped before the first 10s checkpoint completed, settle elapsed usage on epoch 1
    // so hosts, shareholders, and the treasury reflect live usage immediately while refunding the rest.
    if (lease.settledEpochs === 0 && lease.totalEpochs > 1) {
      const cp = lease.epochs[0];
      cp.status = "settled";
      cp.txHash = txHash;
      cp.settledAt = Date.now();
      lease.settledEpochs = 1;

      const targetNode = this.state.nodes.find((n) => n.id === lease.nodeId);
      if (targetNode) {
        targetNode.earnedUsdc = round(targetNode.earnedUsdc + cp.hostUsdc, 4);
      }
      this.state.stats.protocolTreasuryUsdc = round(
        this.state.stats.protocolTreasuryUsdc + cp.treasuryUsdc,
        6
      );
      this.state.stats.protocolRevenueUsdc = this.state.stats.protocolTreasuryUsdc;
      this.bumpUserDividends(lease.nodeId, cp.shareholderUsdc);
    }

    const unspentEpochs = lease.totalEpochs - lease.settledEpochs;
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
      message: `cancelEarly() confirmed · Reclaimed $${refundedUsdc.toFixed(4)} USDC (${unspentEpochs} unused epochs) with zero host penalty.`,
      txHash,
    });

    this.state.wallet.usdcBalance = round(this.state.wallet.usdcBalance + refundedUsdc, 4);
    this.state.stats.totalFujiTxs += 1;

    const snapshot = this.getSnapshot();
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
  }

  async executePrompt(
    prompt: string,
    callbacks: ExecutePromptCallbacks
  ): Promise<ExecutePromptResult> {
    const runGen = this.generation;
    const primaryNode =
      this.state.nodes.find((n) => n.id === PRIMARY_NODE_ID) ??
      this.state.nodes[0];
    const backupNode =
      this.state.nodes.find(
        (n) =>
          n.id === BACKUP_NODE_ID &&
          !n.isKilled &&
          n.status !== "slashed" &&
          n.status !== "offline"
      ) ??
      this.state.nodes.find(
        (n) =>
          n.id !== primaryNode.id &&
          !n.isKilled &&
          n.status !== "slashed" &&
          n.status !== "offline"
      ) ??
      this.state.nodes[1];

    const cost = primaryNode.pricePerPromptUsdc;
    if (this.state.wallet.usdcBalance < cost) {
      throw new Error("Insufficient USDC balance to lock x402 escrow.");
    }

    const isPrimaryDown =
      primaryNode.isKilled ||
      primaryNode.status === "offline" ||
      primaryNode.status === "slashed";

    // Step 1: HTTP 402 Payment Challenge
    callbacks.onStep({
      step: "402_challenge",
      status: "active",
      label: "HTTP 402 Quote",
      summary: "Requesting GPU quote",
      nodeName: primaryNode.name,
    });
    await sleep(180);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }

    callbacks.onStep({
      step: "402_challenge",
      status: "success",
      label: "HTTP 402 Quote",
      summary: "Quote accepted ($0.002)",
      nodeName: primaryNode.name,
      rawPayload: {
        status: 402,
        scheme: "x402-avalanche-escrow",
        chainId: 43113,
        nodeId: primaryNode.id,
        asset: "USDC",
        amountWei: "2000",
        priceUsd: cost,
        escrowTtlSeconds: ESCROW_TTL_SECONDS,
      },
    });

    // Step 2: Lock Escrow on Primary Node
    const primaryLockHash = generateMockTxHash();
    this.state.wallet.usdcBalance = round(
      this.state.wallet.usdcBalance - cost,
      4
    );
    callbacks.onSnapshot(this.getSnapshot());

    callbacks.onStep({
      step: "escrow_locked",
      status: "active",
      label: "8s Escrow Lock",
      summary: "Protected by 8s Escrow",
      nodeName: primaryNode.name,
      txHash: primaryLockHash,
      rawPayload: {
        method: "lockEscrow(bytes32,address,uint256,uint64)",
        nodeId: primaryNode.id,
        amountUsdc: cost,
        ttlSeconds: ESCROW_TTL_SECONDS,
        txHash: primaryLockHash,
      },
    });

    if (!isPrimaryDown) {
      // === HAPPY PATH (Node A Alive) ===
      await sleep(240);
      if (runGen !== this.generation) {
        throw new Error("Demo session was reset.");
      }

      callbacks.onStep({
        step: "escrow_locked",
        status: "success",
        label: "8s Escrow Lock",
        summary: "Protected by 8s Escrow",
        nodeName: primaryNode.name,
        txHash: primaryLockHash,
      });

      callbacks.onStep({
        step: "capture_or_failover",
        status: "active",
        label: "Inference & Verify",
        summary: "Streaming AI response",
        nodeName: primaryNode.name,
      });

      const responseText = buildMockResponseText(prompt, primaryNode);
      const words = responseText.split(" ");
      let accumulated = "";
      for (let i = 0; i < words.length; i += 1) {
        if (runGen !== this.generation) {
          throw new Error("Demo session was reset.");
        }
        const chunk = (i === 0 ? "" : " ") + words[i];
        accumulated += chunk;
        callbacks.onToken(chunk, accumulated);
        await sleep(20);
      }

      const settleHash = generateMockTxHash();
      const operatorCut = round(cost * OPERATOR_SHARE_RATIO, 6);
      const shareholderCut = round(cost * SHAREHOLDER_SHARE_RATIO, 6);
      const treasuryCut = round(cost * TREASURY_SHARE_RATIO, 6);

      primaryNode.earnedUsdc = round(primaryNode.earnedUsdc + operatorCut, 4);
      primaryNode.milestoneCompleted = Math.min(
        primaryNode.milestoneTarget,
        primaryNode.milestoneCompleted + 1
      );
      this.state.stats.totalFujiTxs += 1;
      this.state.stats.protocolTreasuryUsdc = round(
        this.state.stats.protocolTreasuryUsdc + treasuryCut,
        6
      );
      this.state.stats.protocolRevenueUsdc =
        this.state.stats.protocolTreasuryUsdc;
      const dividendTickUsdc = this.bumpUserDividends(
        primaryNode.id,
        shareholderCut
      );

      callbacks.onStep({
        step: "capture_or_failover",
        status: "success",
        label: "Inference & Verify",
        summary: "Delivery verified · 70/25/5",
        nodeName: primaryNode.name,
        rawPayload: {
          eip712Type: "DeliveryAck",
          nodeId: primaryNode.id,
          split: {
            operatorUsdc: operatorCut,
            shareholdersUsdc: shareholderCut,
            treasuryUsdc: treasuryCut,
          },
          signer: primaryNode.name,
        },
      });

      callbacks.onStep({
        step: "settled_or_refunded",
        status: "success",
        label: "Fuji Settlement",
        summary: "Settled on Fuji",
        nodeName: primaryNode.name,
        txHash: settleHash,
        rawPayload: {
          txHash: settleHash,
          chainId: 43113,
          settledUsdc: cost,
          dividendTickUsdc,
        },
      });

      const snapshot = this.getSnapshot();
      callbacks.onSnapshot(snapshot);
      callbacks.onSettlement?.({
        nodeId: primaryNode.id,
        nodeName: primaryNode.name,
        costUsdc: cost,
        txHash: settleHash,
        dividendTickUsdc,
      });

      const assistantMessage: PromptMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "assistant",
        content: accumulated,
        nodeName: primaryNode.name,
        costUsdc: cost,
        timestamp: Date.now(),
      };

      return {
        assistantMessage,
        txHash: settleHash,
        snapshot,
      };
    }

    // === LOAD-SHEDDING FAILOVER PATH (Node A Killed) ===
    // Start real 8s escrow countdown for Node A immediately
    let secondsLeft = ESCROW_TTL_SECONDS;
    callbacks.onEscrowTick?.({
      active: true,
      secondsLeft,
      totalSeconds: ESCROW_TTL_SECONDS,
      nodeId: primaryNode.id,
      nodeName: primaryNode.name,
      amountUsdc: cost,
    });

    const countdownInterval = setInterval(() => {
      if (runGen !== this.generation) {
        clearInterval(countdownInterval);
        this.activeIntervals.delete(countdownInterval);
        return;
      }

      secondsLeft -= 1;

      if (secondsLeft > 0) {
        callbacks.onEscrowTick?.({
          active: true,
          secondsLeft,
          totalSeconds: ESCROW_TTL_SECONDS,
          nodeId: primaryNode.id,
          nodeName: primaryNode.name,
          amountUsdc: cost,
        });
        return;
      }

      // Countdown reached 0s -> fire refundExpired()
      clearInterval(countdownInterval);
      this.activeIntervals.delete(countdownInterval);

      const refundTxHash = generateMockTxHash();
      this.state.wallet.usdcBalance = round(
        this.state.wallet.usdcBalance + cost,
        4
      );
      this.state.stats.totalFujiTxs += 1;
      const refundSnapshot = this.getSnapshot();

      callbacks.onStep({
        step: "settled_or_refunded",
        status: "refunded",
        label: "Escrow Auto-Refund",
        summary: "Auto-refunded $0.002 USDC",
        nodeName: primaryNode.name,
        txHash: refundTxHash,
        rawPayload: {
          method: "refundExpired(bytes32)",
          nodeId: primaryNode.id,
          refundedUsdc: cost,
          txHash: refundTxHash,
          chainId: 43113,
        },
      });

      callbacks.onEscrowTick?.({
        active: false,
        secondsLeft: 0,
        totalSeconds: ESCROW_TTL_SECONDS,
        nodeId: primaryNode.id,
        nodeName: primaryNode.name,
        amountUsdc: cost,
        refunded: true,
        refundTxHash,
      });

      callbacks.onSnapshot(refundSnapshot);
      callbacks.onRefund?.({
        nodeId: primaryNode.id,
        nodeName: primaryNode.name,
        amountUsdc: cost,
        txHash: refundTxHash,
        snapshot: refundSnapshot,
      });
    }, 1000);

    this.activeIntervals.add(countdownInterval);

    // Wait 700ms before detecting HTTP 504 timeout on Node A
    await sleep(700);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }

    primaryNode.consecutiveFailures = Math.min(
      primaryNode.maxFailures,
      primaryNode.consecutiveFailures + 1
    );
    if (primaryNode.status !== "slashed") {
      primaryNode.status = primaryNode.isKilled ? "offline" : "degraded";
    }

    callbacks.onStep({
      step: "escrow_locked",
      status: "failover",
      label: "8s Escrow Lock",
      summary: "Node A timed out",
      nodeName: primaryNode.name,
      txHash: primaryLockHash,
      rawPayload: {
        error: "HTTP 504 Gateway Timeout",
        nodeId: primaryNode.id,
        consecutiveFailures: primaryNode.consecutiveFailures,
        maxFailures: primaryNode.maxFailures,
        escrowAction: "Awaiting 8s TTL refundExpired()",
      },
    });

    // Lock backup escrow on Node B and reroute via @compute402/sdk in <1.5s
    if (this.state.wallet.usdcBalance >= backupNode.pricePerPromptUsdc) {
      this.state.wallet.usdcBalance = round(
        this.state.wallet.usdcBalance - backupNode.pricePerPromptUsdc,
        4
      );
    }
    callbacks.onSnapshot(this.getSnapshot());

    callbacks.onStep({
      step: "capture_or_failover",
      status: "failover",
      label: "Auto-Failover",
      summary: "Switched to Islamabad Backup",
      nodeName: backupNode.name,
      rawPayload: {
        sdk: "@compute402/sdk",
        reason: "HTTP 504 on primary",
        failedOverFrom: primaryNode.name,
        routedTo: backupNode.name,
        rerouteLatencyMs: 720,
      },
    });

    const failoverText = buildMockResponseText(
      prompt,
      backupNode,
      primaryNode.name
    );
    const words = failoverText.split(" ");
    let accumulated = "";
    for (let i = 0; i < words.length; i += 1) {
      if (runGen !== this.generation) {
        throw new Error("Demo session was reset.");
      }
      const chunk = (i === 0 ? "" : " ") + words[i];
      accumulated += chunk;
      callbacks.onToken(chunk, accumulated);
      await sleep(18);
    }

    const settleBackupHash = generateMockTxHash();
    const backupCost = backupNode.pricePerPromptUsdc;
    const operatorCut = round(backupCost * OPERATOR_SHARE_RATIO, 6);
    const shareholderCut = round(backupCost * SHAREHOLDER_SHARE_RATIO, 6);
    const treasuryCut = round(backupCost * TREASURY_SHARE_RATIO, 6);

    backupNode.earnedUsdc = round(backupNode.earnedUsdc + operatorCut, 4);
    backupNode.milestoneCompleted = Math.min(
      backupNode.milestoneTarget,
      backupNode.milestoneCompleted + 1
    );
    this.state.stats.totalFujiTxs += 1;
    this.state.stats.protocolTreasuryUsdc = round(
      this.state.stats.protocolTreasuryUsdc + treasuryCut,
      6
    );
    this.state.stats.protocolRevenueUsdc =
      this.state.stats.protocolTreasuryUsdc;
    const dividendTickUsdc = this.bumpUserDividends(
      backupNode.id,
      shareholderCut
    );

    callbacks.onStep({
      step: "settled_or_refunded",
      status: "success",
      label: "Backup Settled",
      summary: "Backup settled · Refund pending",
      nodeName: backupNode.name,
      txHash: settleBackupHash,
      rawPayload: {
        txHash: settleBackupHash,
        nodeId: backupNode.id,
        failedOverFrom: primaryNode.name,
        primaryEscrowStatus: "Auto-refunding at 0s",
      },
    });

    const snapshot = this.getSnapshot();
    callbacks.onSnapshot(snapshot);
    callbacks.onSettlement?.({
      nodeId: backupNode.id,
      nodeName: backupNode.name,
      costUsdc: backupCost,
      txHash: settleBackupHash,
      failedOverFrom: primaryNode.name,
      dividendTickUsdc,
    });

    const assistantMessage: PromptMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "assistant",
      content: accumulated,
      nodeName: backupNode.name,
      costUsdc: backupCost,
      failedOverFrom: primaryNode.name,
      timestamp: Date.now(),
    };

    return {
      assistantMessage,
      txHash: settleBackupHash,
      failedOverFrom: primaryNode.name,
      snapshot,
    };
  }

  async setNodeLoadShedding(
    nodeId: string,
    killed: boolean
  ): Promise<Compute402Snapshot> {
    const node = this.state.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found.`);
    }

    node.isKilled = killed;
    if (node.status !== "slashed") {
      node.status = killed
        ? "offline"
        : node.consecutiveFailures > 0
          ? "degraded"
          : "healthy";
    }
    this.recomputeActiveNodes();
    return this.getSnapshot();
  }

  async triggerSimulatedFailure(nodeId: string): Promise<Compute402Snapshot> {
    const runGen = this.generation;
    await sleep(160);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }
    const node = this.state.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found.`);
    }
    if (node.status === "slashed") {
      return this.getSnapshot();
    }

    node.consecutiveFailures = Math.min(
      node.maxFailures,
      node.consecutiveFailures + 1
    );
    node.status = node.isKilled ? "offline" : "degraded";
    this.recomputeActiveNodes();
    return this.getSnapshot();
  }

  async buyShares(
    nodeId: string,
    amountUsdc: number
  ): Promise<TxActionResult> {
    const runGen = this.generation;
    await sleep(320);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }
    const node = this.state.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found.`);
    }
    if (amountUsdc <= 0) {
      throw new Error("Share purchase amount must be greater than $0.");
    }
    if (this.state.wallet.usdcBalance < amountUsdc) {
      throw new Error("Insufficient USDC balance.");
    }

    this.state.wallet.usdcBalance = round(
      this.state.wallet.usdcBalance - amountUsdc,
      4
    );

    const ipoFeeUsdc = round(amountUsdc * 0.02, 6);
    const netEquityUsdc = round(amountUsdc - ipoFeeUsdc, 4);

    // Reflect newly raised investor capital in the node's unvested protection pool
    const unvestedRatio = Math.max(
      0,
      1 - node.milestoneCompleted / Math.max(1, node.milestoneTarget)
    );
    node.unvestedUsdc = round(node.unvestedUsdc + netEquityUsdc * unvestedRatio, 2);
    node.totalRaisedUsdc = round((node.totalRaisedUsdc ?? 0) + amountUsdc, 2);
    if (node.remainingSharesUsdc !== undefined) {
      node.remainingSharesUsdc = round(
        Math.max(0, node.remainingSharesUsdc - amountUsdc),
        2
      );
    }

    const existing = this.state.wallet.positions[nodeId] ?? {
      shares: 0,
      equityUsdc: 0,
      claimableUsdc: 0,
    };
    existing.shares = round(existing.shares + amountUsdc, 4);
    existing.equityUsdc = round(existing.equityUsdc + netEquityUsdc, 4);
    this.state.wallet.positions[nodeId] = existing;

    this.state.stats.protocolTreasuryUsdc = round(
      this.state.stats.protocolTreasuryUsdc + ipoFeeUsdc,
      6
    );
    this.state.stats.protocolRevenueUsdc =
      this.state.stats.protocolTreasuryUsdc;

    this.recomputeWalletTotals();
    this.state.stats.totalFujiTxs += 1;

    const txHash = generateMockTxHash();
    return {
      txHash,
      summary: `Bought $${amountUsdc.toFixed(2)} share in ${node.name}`,
      snapshot: this.getSnapshot(),
    };
  }

  async claimDividends(
    nodeId?: string
  ): Promise<TxActionResult & { claimedUsdc: number }> {
    const runGen = this.generation;
    await sleep(320);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }
    let claimedUsdc = 0;

    if (nodeId) {
      const pos = this.state.wallet.positions[nodeId];
      if (!pos || pos.claimableUsdc <= 0) {
        throw new Error("No claimable dividends for this GPU yet.");
      }
      claimedUsdc = pos.claimableUsdc;
      pos.claimableUsdc = 0;
    } else {
      for (const pos of Object.values(this.state.wallet.positions)) {
        if (pos.claimableUsdc > 0) {
          claimedUsdc = round(claimedUsdc + pos.claimableUsdc, 4);
          pos.claimableUsdc = 0;
        }
      }
      if (claimedUsdc <= 0) {
        throw new Error("No claimable dividends available.");
      }
    }

    this.state.wallet.usdcBalance = round(
      this.state.wallet.usdcBalance + claimedUsdc,
      4
    );
    this.recomputeWalletTotals();
    this.state.stats.totalFujiTxs += 1;

    const txHash = generateMockTxHash();
    return {
      txHash,
      claimedUsdc,
      summary: `Claimed $${claimedUsdc.toFixed(4)} USDC dividends`,
      snapshot: this.getSnapshot(),
    };
  }

  async slashNode(
    nodeId: string
  ): Promise<TxActionResult & { slashedAvax: number }> {
    const runGen = this.generation;
    await sleep(380);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }
    const node = this.state.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found.`);
    }
    if (node.status === "slashed") {
      throw new Error("This GPU node has already been slashed.");
    }
    if (node.consecutiveFailures < node.maxFailures) {
      throw new Error(
        `Slashing requires ${node.maxFailures}/${node.maxFailures} missed prompts (currently ${node.consecutiveFailures}/${node.maxFailures}).`
      );
    }

    const totalSlashedAvax = round(node.lockedBondAvax * 0.5, 4);
    const shareholderAvax = round(totalSlashedAvax * 0.9, 4);
    const treasurySlashAvax = round(totalSlashedAvax - shareholderAvax, 4);

    node.slashedBondAvax = shareholderAvax;
    node.lockedBondAvax = round(node.lockedBondAvax - totalSlashedAvax, 4);
    node.status = "slashed";
    node.isKilled = true;

    // 90% of slashed bond routed to shareholders; 10% routed to protocol treasury
    this.state.wallet.avaxBalance = round(
      this.state.wallet.avaxBalance + shareholderAvax,
      4
    );
    this.state.stats.protocolRevenueAvax = round(
      this.state.stats.protocolRevenueAvax + treasurySlashAvax,
      4
    );
    this.recomputeActiveNodes();
    this.state.stats.totalFujiTxs += 1;

    const txHash = generateMockTxHash();
    return {
      txHash,
      slashedAvax: shareholderAvax,
      summary: `Slashed ${totalSlashedAvax.toFixed(2)} AVAX bond (90% shareholders · 10% treasury)`,
      snapshot: this.getSnapshot(),
    };
  }

  async clawbackUnvested(
    nodeId: string
  ): Promise<TxActionResult & { recoveredUsdc: number }> {
    const runGen = this.generation;
    await sleep(360);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }
    const node = this.state.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found.`);
    }
    if (node.clawedBack || node.unvestedUsdc <= 0) {
      throw new Error("No unvested USDC remaining to recover.");
    }

    const recoveredUsdc = node.unvestedUsdc;
    node.unvestedUsdc = 0;
    node.clawedBack = true;

    // Burn user shares for the slashed node and refund their unvested equity to USDC balance
    const pos = this.state.wallet.positions[nodeId];
    const userRecovery = pos ? Math.min(pos.equityUsdc, recoveredUsdc) : 0;
    if (userRecovery > 0) {
      this.state.wallet.usdcBalance = round(
        this.state.wallet.usdcBalance + userRecovery,
        4
      );
    }
    if (pos) {
      pos.shares = 0;
      pos.equityUsdc = 0;
      this.recomputeWalletTotals();
    }

    this.state.stats.totalFujiTxs += 1;
    const txHash = generateMockTxHash();
    return {
      txHash,
      recoveredUsdc,
      summary:
        userRecovery > 0
          ? `Refunded $${userRecovery.toFixed(2)} stake from $${recoveredUsdc.toFixed(0)} unvested pool`
          : `Recovered $${recoveredUsdc.toFixed(2)} unvested USDC`,
      snapshot: this.getSnapshot(),
    };
  }

  async registerNode(
    input: RegisterNodeInput
  ): Promise<TxActionResult & { node: GpuNode }> {
    const runGen = this.generation;
    await sleep(420);
    if (runGen !== this.generation) {
      throw new Error("Demo session was reset.");
    }
    if (this.state.wallet.avaxBalance < NODE_BOND_AVAX) {
      throw new Error(`Need at least ${NODE_BOND_AVAX.toFixed(1)} AVAX for operator bond.`);
    }

    this.state.wallet.avaxBalance = round(
      this.state.wallet.avaxBalance - NODE_BOND_AVAX,
      4
    );

    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const newNode: GpuNode = {
      id: `node-${slug || "gpu"}-${Date.now().toString(36)}`,
      name: input.name.trim(),
      location: input.location.trim(),
      gpuModel: input.gpuModel.trim(),
      vramGb: input.gpuModel.includes("4090") ? 24 : input.gpuModel.includes("A100") ? 80 : 12,
      hourlyRateUsdc: input.hourlyRateUsdc || 0.35,
      pricePerPromptUsdc: input.pricePerPromptUsdc || 0.002,
      uptimePct: 100.0,
      lockedBondAvax: NODE_BOND_AVAX,
      apyPct: 26.5,
      consecutiveFailures: 0,
      maxFailures: 3,
      milestoneCompleted: 0,
      milestoneTarget: 100,
      earnedUsdc: 0,
      unvestedUsdc: 250,
      status: "healthy",
      isKilled: false,
    };

    this.state.nodes.push(newNode);
    this.recomputeActiveNodes();
    this.state.stats.totalFujiTxs += 1;

    const txHash = generateMockTxHash();
    return {
      txHash,
      node: { ...newNode },
      summary: `Registered ${newNode.name} ($${newNode.hourlyRateUsdc.toFixed(2)}/hr · ${NODE_BOND_AVAX.toFixed(1)} AVAX bond)`,
      snapshot: this.getSnapshot(),
    };
  }

  async resetDemo(): Promise<Compute402Snapshot> {
    this.generation += 1;
    this.stopLeaseTimer();
    this.activeLease = null;
    this.activeLeaseCallbacks = null;
    this.clearAllTimers();
    this.state = createInitialMockSnapshot();
    return this.getSnapshot();
  }
}

export const mockAdapter: ICompute402Adapter = new MockCompute402Adapter();
