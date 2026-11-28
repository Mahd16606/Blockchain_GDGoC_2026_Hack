export type NodeStatus = "healthy" | "degraded" | "offline" | "slashed";

export interface GpuNode {
  id: string;
  name: string;
  location: string;
  gpuModel: string;
  vramGb: number;
  hourlyRateUsdc: number;
  pricePerPromptUsdc: number;
  uptimePct: number;
  lockedBondAvax: number;
  apyPct: number;
  consecutiveFailures: number;
  maxFailures: number;
  milestoneCompleted: number;
  milestoneTarget: number;
  earnedUsdc: number;
  unvestedUsdc: number;
  maxShares?: number;
  sharesSold?: number;
  sharePriceUsdc?: number;
  remainingSharesUsdc?: number;
  totalRaisedUsdc?: number;
  status: NodeStatus;
  isKilled: boolean;
  clawedBack?: boolean;
  slashedBondAvax?: number;
}

export type LeaseWorkloadPreset =
  | "PyTorch LoRA Fine-Tune"
  | "JupyterLab CUDA"
  | "Whisper Batch"
  | "Custom Docker";

export type LeaseLifecycleStatus =
  | "active"
  | "power_loss"
  | "completed"
  | "terminated_refunded"
  | "cancelled_early";

export interface LeaseEpochCheckpoint {
  epochIndex: number;
  status: "escrowed" | "active" | "settled" | "refunded";
  amountUsdc: number;
  hostUsdc: number;
  shareholderUsdc: number;
  treasuryUsdc: number;
  telemetryHash?: string;
  txHash?: string;
  settledAt?: number;
}

export interface LeaseLogEntry {
  id: string;
  timestamp: number;
  level: "info" | "metric" | "settlement" | "error";
  message: string;
  txHash?: string;
}

export interface ActiveGpuLease {
  leaseId: string;
  nodeId: string;
  nodeName: string;
  gpuModel: string;
  vramTotalGb: number;
  workloadType: LeaseWorkloadPreset;
  hours: number;
  totalEpochs: number;
  settledEpochs: number;
  pricePerEpochUsdc: number;
  totalLockedUsdc: number;
  containerId: string;
  jupyterUrl: string;
  jupyterToken: string;
  sshCommand: string;
  createTxHash: string;
  refundTxHash?: string;
  refundedUsdc?: number;
  status: LeaseLifecycleStatus;
  startedAt: number;
  lastEpochSettledAt: number;
  epochDurationSec: number;
  heartbeatGraceSec: number;
  nextEpochSecondsLeft: number;
  refundSecondsLeft: number;
  gpuUtilPct: number;
  vramUsedGb: number;
  tempC: number;
  currentStep: number;
  currentLoss: number;
  epochs: LeaseEpochCheckpoint[];
  logs: LeaseLogEntry[];
}

export interface StartLeaseInput {
  nodeId: string;
  hours: number;
  workloadType: LeaseWorkloadPreset;
}

export interface LeaseCallbacks {
  onLeaseUpdate: (lease: ActiveGpuLease) => void;
  onSnapshot: (snapshot: Compute402Snapshot) => void;
  onEpochSettled?: (info: {
    lease: ActiveGpuLease;
    epoch: LeaseEpochCheckpoint;
    dividendTickUsdc: number;
  }) => void;
  onPowerLoss?: (lease: ActiveGpuLease) => void;
  onCompleted?: (lease: ActiveGpuLease) => void;
}

export type X402StepId =
  | "402_challenge"
  | "escrow_locked"
  | "capture_or_failover"
  | "settled_or_refunded";

export type X402StepStatus =
  | "idle"
  | "active"
  | "success"
  | "failover"
  | "refunded"
  | "error";

export interface X402StepEvent {
  step: X402StepId;
  status: X402StepStatus;
  label: string;
  summary: string;
  nodeName: string;
  txHash?: string;
  rawPayload?: Record<string, unknown>;
}

export interface PromptMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  nodeName?: string;
  costUsdc?: number;
  failedOverFrom?: string;
  timestamp: number;
}

export interface UserPosition {
  shares: number;
  equityUsdc: number;
  claimableUsdc: number;
}

export interface UserWalletState {
  address: string;
  isConnected: boolean;
  isDemoSession: boolean;
  usdcBalance: number;
  avaxBalance: number;
  totalEquityUsdc: number;
  claimableDividendsUsdc: number;
  positions: Record<string, UserPosition>;
}

export interface ProtocolStats {
  totalFujiTxs: number;
  protocolTreasuryUsdc: number;
  protocolRevenueUsdc: number;
  protocolRevenueAvax: number;
  activeNodes: number;
  avgSettlementMs: number;
}

export interface RegisterNodeInput {
  name: string;
  location: string;
  gpuModel: string;
  hourlyRateUsdc: number;
  pricePerPromptUsdc: number;
}

export interface Compute402Snapshot {
  nodes: GpuNode[];
  wallet: UserWalletState;
  stats: ProtocolStats;
}

export interface EscrowCountdownState {
  active: boolean;
  secondsLeft: number;
  totalSeconds: number;
  nodeId: string;
  nodeName: string;
  amountUsdc: number;
  refunded?: boolean;
  refundTxHash?: string;
}

export interface ExecutePromptCallbacks {
  onStep: (event: X402StepEvent) => void;
  onToken: (token: string, fullText: string) => void;
  onSnapshot: (snapshot: Compute402Snapshot) => void;
  onEscrowTick?: (countdown: EscrowCountdownState | null) => void;
  onSettlement?: (info: {
    nodeId: string;
    nodeName: string;
    costUsdc: number;
    txHash: string;
    failedOverFrom?: string;
    dividendTickUsdc: number;
  }) => void;
  onRefund?: (info: {
    nodeId: string;
    nodeName: string;
    amountUsdc: number;
    txHash: string;
    snapshot: Compute402Snapshot;
  }) => void;
}

export interface ExecutePromptResult {
  assistantMessage: PromptMessage;
  txHash: string;
  failedOverFrom?: string;
  snapshot: Compute402Snapshot;
}

export interface TxActionResult {
  txHash: string;
  summary: string;
  snapshot: Compute402Snapshot;
}

export interface ICompute402Adapter {
  getInitialSnapshot(): Promise<Compute402Snapshot>;
  createLease(
    input: StartLeaseInput,
    callbacks: LeaseCallbacks
  ): Promise<{ lease: ActiveGpuLease; txHash: string; snapshot: Compute402Snapshot }>;
  extendLease(
    leaseId: string,
    extraHours: number
  ): Promise<TxActionResult & { lease: ActiveGpuLease; addedUsdc: number }>;
  terminateAndRefundLease(
    leaseId: string
  ): Promise<TxActionResult & { lease: ActiveGpuLease; refundedUsdc: number }>;
  cancelLeaseEarly(
    leaseId: string
  ): Promise<TxActionResult & { lease: ActiveGpuLease; refundedUsdc: number }>;
  executePrompt(
    prompt: string,
    callbacks: ExecutePromptCallbacks
  ): Promise<ExecutePromptResult>;
  setNodeLoadShedding(
    nodeId: string,
    killed: boolean
  ): Promise<Compute402Snapshot>;
  triggerSimulatedFailure(nodeId: string): Promise<Compute402Snapshot>;
  buyShares(nodeId: string, amountUsdc: number): Promise<TxActionResult>;
  claimDividends(
    nodeId?: string
  ): Promise<TxActionResult & { claimedUsdc: number }>;
  slashNode(
    nodeId: string
  ): Promise<TxActionResult & { slashedAvax: number }>;
  clawbackUnvested(
    nodeId: string
  ): Promise<TxActionResult & { recoveredUsdc: number }>;
  registerNode(
    input: RegisterNodeInput
  ): Promise<TxActionResult & { node: GpuNode }>;
  resetDemo(): Promise<Compute402Snapshot>;
}
