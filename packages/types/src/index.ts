export type Address = `0x${string}`;
export type Hex = `0x${string}`;
export type EscrowStatus = "OPEN" | "CAPTURED" | "CLAWED_BACK" | "SLASHED";
export interface EscrowSession {
  sessionId: Hex;
  payer: Address;
  nodeOperator: Address;
  amountWei: string;
  expiresAt: number; // 30s auth-capture window
  status: EscrowStatus;
}
export interface DeliveryAck {
  sessionId: Hex;
  responseHash: Hex;
  tokensGenerated: number;
  latencyMs: number;
  nodeSignature: Hex;
  clientSignature: Hex;
}
export interface NodeHealth {
  nodeId: "node-a" | "node-b";
  endpoint: string;
  model: string;
  status: "ONLINE" | "DEGRADED" | "KILLED";
  stakeAvax: string;
  earnedAvax: string;
  totalRequests: number;
}
export interface TraceEvent {
  id: string;
  timestamp: number;
  stage:
    | "HTTP_402_CHALLENGE"
    | "ESCROW_LOCKED"
    | "NODE_A_KILL_SWITCH"
    | "SDK_FAILOVER_TO_NODE_B"
    | "DUAL_SIG_DELIVERY_ACK"
    | "ROUTER_SETTLED";
  nodeId?: "node-a" | "node-b";
  txHash?: Hex;
  latencyMs?: number;
  detail: string;
}
