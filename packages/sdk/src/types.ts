import type { Address, Hex } from "viem";

export type { Address, Hex };

export type EscrowStatus = "NONE" | "LOCKED" | "CAPTURED" | "REFUNDED" | "SLASHED";

export interface X402Challenge {
  protocol: "x402-compute402-v1";
  chainId: number;
  routerAddress: Address;
  usdcAddress: Address;
  nodeId: number;
  amountUsdc: string;
  escrowTtlSeconds: number;
  payToNode: Address;
  nonce: string;
}

export interface EscrowReceipt {
  requestId: Hex;
  nodeId: number;
  payer: Address;
  txHash: Hex;
  amountUsdc: bigint;
  expiresAt?: number;
}

export interface DeliveryAckTypedData {
  routerAddress: Address;
  chainId: number;
  requestId: Hex;
  responseHash: Hex;
  nodeId: bigint | number;
}

export interface NodeEndpointConfig {
  nodeId: number;
  name: string;
  baseUrl: string;
  path?: string;
  timeoutMs?: number;
}

export interface InferenceResult {
  requestId: Hex;
  nodeId: number;
  nodeName: string;
  response: string;
  responseHash: Hex;
  latencyMs: number;
  txHash?: Hex;
  trace: ProtocolTraceEvent[];
}

export interface StartGpuLeaseOptions {
  nodeId: number;
  hours: number;
  workloadType: string;
}

export interface GpuLeaseEpochSettlement {
  epochIndex: number;
  amountUsdc: number;
  hostUsdc: number;
  shareholderUsdc: number;
  treasuryUsdc: number;
  telemetryHash: Hex;
  txHash: Hex;
  snowtraceUrl: string;
  settledAt: number;
}

export interface GpuLeaseResult {
  leaseId: Hex;
  nodeId: number;
  nodeName: string;
  workloadType: string;
  hours: number;
  totalEpochs: number;
  settledEpochs: number;
  totalLockedUsdc: number;
  pricePerEpochUsdc: number;
  containerId: string;
  jupyterUrl: string;
  jupyterToken: string;
  sshCommand: string;
  createTxHash: Hex;
  snowtraceUrl: string;
  status: "ACTIVE" | "POWER_LOSS" | "COMPLETED" | "TERMINATED_REFUNDED" | "CANCELLED_EARLY";
}

export interface ProtocolTraceEvent {
  id: string;
  timestamp: number;
  step:
    | "STEP_402_CHALLENGE"
    | "STEP_ESCROW_LOCKED"
    | "STEP_INFERENCE_RUNNING"
    | "STEP_NODE_KILLED_FAILOVER"
    | "STEP_NODE_TIMEOUT_DETECTED"
    | "STEP_DELIVERY_ACK_SIGNED"
    | "STEP_PAYMENT_CAPTURED"
    | "STEP_ESCROW_REFUNDED"
    | "STEP_NODE_SLASHED"
    | "STEP_LEASE_CREATED"
    | "STEP_LEASE_TELEMETRY"
    | "STEP_LEASE_EPOCH_SETTLED"
    | "STEP_LEASE_COMPLETED"
    | "STEP_LEASE_POWER_LOSS"
    | "STEP_LEASE_REFUNDED"
    | "STEP_LEASE_CANCELLED";
  event?:
    | "EscrowLocked"
    | "PaymentCaptured"
    | "EscrowRefunded"
    | "NodeSlashed"
    | "LeaseCreated"
    | "EpochSettled"
    | "LeaseCompleted"
    | "LeaseTerminatedAndRefunded"
    | "LeaseCancelledEarly"
    | "POWER_LOSS_DETECTED";
  nodeId?: number;
  leaseId?: Hex;
  txHash?: Hex;
  requestId?: Hex | string;
  latencyMs?: number;
  detail: string;
  snowtraceUrl?: string;
  meta?: Record<string, unknown>;
}
