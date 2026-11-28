import type { Address, Hex, TransactionReceipt } from "viem";

/**
 * Strict one-way lifecycle status for an x402 compute escrow in `Compute402Router`.
 */
export enum EscrowStatus {
  None = 0,
  Locked = 1,
  Captured = 2,
  Refunded = 3,
}

const ESCROW_STATUS_LABELS: Record<EscrowStatus, string> = {
  [EscrowStatus.None]: "None",
  [EscrowStatus.Locked]: "Locked",
  [EscrowStatus.Captured]: "Captured",
  [EscrowStatus.Refunded]: "Refunded",
};

/**
 * Converts a numeric or enum `EscrowStatus` into a human-readable UI label.
 */
export function getEscrowStatusLabel(status: EscrowStatus | number): string {
  return ESCROW_STATUS_LABELS[status as EscrowStatus] ?? `Unknown(${status})`;
}

/**
 * Typed view of `NodeRegistryAndVault.NodeInfo` returned by `nodes(nodeId)` / `getNode(nodeId)`.
 */
export interface NodeOnChainInfo {
  host: Address;
  revenueToken: Address;
  metadataURI: string;
  avaxBond: bigint;
  maxShares: bigint;
  sharesSold: bigint;
  sharePriceUsdc: bigint;
  totalRaisedNetUsdc: bigint;
  hostWithdrawnUsdc: bigint;
  totalProtocolRevenue: bigint;
  targetRevenueForFullVest: bigint;
  completedInferences: bigint;
  remainingUnvestedUsdc: bigint;
  consecutiveFailures: number;
  isActive: boolean;
  isSlashed: boolean;
  hasClawbackOccurred: boolean;
}

/**
 * Strict one-way lifecycle status for a dedicated GPU lease in `ComputeLeaseManager`.
 */
export enum LeaseStatus {
  None = 0,
  Active = 1,
  Completed = 2,
  TerminatedRefunded = 3,
}

const LEASE_STATUS_LABELS: Record<LeaseStatus, string> = {
  [LeaseStatus.None]: "None",
  [LeaseStatus.Active]: "Active",
  [LeaseStatus.Completed]: "Completed",
  [LeaseStatus.TerminatedRefunded]: "Terminated / Refunded",
};

export function getLeaseStatusLabel(status: LeaseStatus | number): string {
  return LEASE_STATUS_LABELS[status as LeaseStatus] ?? `Unknown(${status})`;
}

/**
 * Typed view of `ComputeLeaseManager.Lease` returned by `getLease(leaseId)` / `leases(leaseId)`.
 */
export interface LeaseOnChainInfo {
  leaseId: Hex;
  nodeId: bigint;
  renter: Address;
  totalEpochs: bigint;
  settledEpochs: bigint;
  pricePerEpoch: bigint;
  totalLockedUsdc: bigint;
  startedAt: bigint;
  lastEpochSettledAt: bigint;
  workloadType: string;
  status: LeaseStatus;
}

/**
 * Typed view of `Compute402Router.Escrow` returned by `escrows(requestId)`.
 */
export interface EscrowOnChainInfo {
  payer: Address;
  nodeId: bigint;
  amountUsdc: bigint;
  expiresAt: bigint;
  status: EscrowStatus;
}

/**
 * Snapshot of a shareholder's position and claimable dual-asset dividends on a `NodeRevenueToken`.
 */
export interface DividendSnapshot {
  pendingUsdc: bigint;
  pendingAvax: bigint;
  shareBalance: bigint;
  totalSupply: bigint;
}

/**
 * EIP-712 `DeliveryAck` typed-data message signed by the client payer to release escrowed USDC.
 */
export interface DeliveryAckMessage {
  requestId: Hex;
  responseHash: Hex;
  nodeId: bigint;
}

/**
 * Signed Circle EIP-3009 `ReceiveWithAuthorization` payload ready for gasless escrow locking.
 */
export interface SignedEIP3009Authorization {
  from: Address;
  to: Address;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  nonce: Hex;
  signature: Hex;
  v: number;
  r: Hex;
  s: Hex;
}

/**
 * Strongly typed deployment manifest loaded from `deployments.fuji.json`.
 */
export interface Compute402DeploymentConfig {
  chainId: number;
  network: string;
  deployer: Address;
  treasury: Address;
  usdc: Address;
  registry: Address;
  router: Address;
  leaseManager: Address;
  nodeAId: bigint;
  nodeAName: string;
  nodeARevenueToken: Address;
  nodeAHourlyRateUsdc: bigint;
  nodeBId: bigint;
  nodeBName: string;
  nodeBRevenueToken: Address;
  nodeBHourlyRateUsdc: bigint;
  escrowTTL: bigint;
  epochDuration: bigint;
  heartbeatGrace: bigint;
  minBondWei: bigint;
  useTestUsdc: boolean;
}

/**
 * Normalized on-chain protocol activity event for UI feeds and telemetry logs.
 */
export type ActivityEventType =
  | "EscrowLocked"
  | "PaymentCaptured"
  | "EscrowRefunded"
  | "LeaseCreated"
  | "EpochSettled"
  | "LeaseCompleted"
  | "LeaseTerminatedAndRefunded"
  | "LeaseCancelledEarly"
  | "NodeSlashed"
  | "SharesPurchased"
  | "DividendsClaimed"
  | "UnvestedClawedBack";

export interface ActivityEvent {
  type: ActivityEventType;
  txHash?: Hex;
  blockNumber?: bigint;
  logIndex?: number;
  nodeId?: bigint;
  requestId?: Hex;
  summary: string;
  data: Record<string, unknown>;
}

/**
 * Standard return payload for confirmed write transactions executed by the Demo Agent Client.
 */
export interface TxExecutionResult {
  hash: Hex;
  receipt: TransactionReceipt;
  snowtraceUrl: string;
}
