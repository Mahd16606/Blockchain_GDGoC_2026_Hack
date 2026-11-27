export type {
  Address,
  Hex,
  EscrowStatus,
  EscrowSession,
  DeliveryAck,
  NodeHealth,
  TraceEvent
} from "@compute402/types";

export interface X402Challenge {
  protocol: "x402-compute402-v1";
  chainId: 43113;
  routerAddress: `0x${string}`;
  usdcAddress: `0x${string}`;
  nodeId: number;
  amountUsdc: string;
  escrowTtlSeconds: 30;
  payToNode: `0x${string}`;
  nonce: string;
}

export interface EscrowReceipt {
  requestId: bigint;
  payer: `0x${string}`;
  txHash: `0x${string}`;
  amountUsdc: bigint;
}

export interface DeliveryAckTypedData {
  routerAddress: `0x${string}`;
  chainId: 43113;
  requestId: bigint;
  responseHash: `0x${string}`;
}

export interface NodeEndpointConfig {
  nodeId: number;
  name: string;
  baseUrl: string;
  path?: string;
  timeoutMs?: number;
}

export interface InferenceResult {
  requestId: bigint;
  nodeId: number;
  nodeName: string;
  response: string;
  responseHash: `0x${string}`;
  latencyMs: number;
  txHash?: `0x${string}`;
  trace: ProtocolTraceEvent[];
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
    | "STEP_NODE_SLASHED";
  nodeId?: number;
  txHash?: `0x${string}`;
  requestId?: string;
  latencyMs?: number;
  detail: string;
  snowtraceUrl?: string;
}
