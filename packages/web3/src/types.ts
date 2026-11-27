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
  nodeAId: bigint;
  nodeAName: string;
  nodeARevenueToken: Address;
  nodeBId: bigint;
  nodeBName: string;
  nodeBRevenueToken: Address;
  escrowTTL: bigint;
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
