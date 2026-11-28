import { keccak256, toBytes, type Address, type Hex } from "viem";
import { FUJI_DEPLOYMENTS, type ProtocolTraceEvent } from "@compute402/sdk";

export interface NodeTelemetry {
  nodeId: 1 | 2;
  name: string;
  gpu: string;
  location: string;
  priceUsdc: string;
  revenueToken: Address;
  killed: boolean;
  consecutiveFailures: number;
  slashed: boolean;
  lastHeartbeat: number;
  heartbeatHash: Hex;
  uptimePercent: number;
}

export interface ActiveEscrow {
  requestId: Hex;
  nodeId: number;
  payer: Address;
  amountUsdc: bigint;
  status: "LOCKED" | "CAPTURED" | "REFUNDED" | "SLASHED";
  lockTxHash: Hex;
  settleTxHash?: Hex;
  expiresAt: number;
}

export const nodes: NodeTelemetry[] = [
  {
    nodeId: 1,
    name: "GIKI-RTX4060-Hostel11",
    gpu: "NVIDIA RTX 4060 8GB",
    location: "Topi, KPK",
    priceUsdc: "2000",
    revenueToken: FUJI_DEPLOYMENTS.nodeARevenueToken,
    killed: false,
    consecutiveFailures: 0,
    slashed: false,
    lastHeartbeat: Date.now(),
    heartbeatHash: keccak256(toBytes(`node-1-${Date.now()}`)),
    uptimePercent: 99.9
  },
  {
    nodeId: 2,
    name: "Islamabad-RTX4090-Backup",
    gpu: "NVIDIA RTX 4090 24GB",
    location: "Islamabad, PK",
    priceUsdc: "2000",
    revenueToken: FUJI_DEPLOYMENTS.nodeBRevenueToken,
    killed: false,
    consecutiveFailures: 0,
    slashed: false,
    lastHeartbeat: Date.now(),
    heartbeatHash: keccak256(toBytes(`node-2-${Date.now()}`)),
    uptimePercent: 99.9
  }
];

export const escrows = new Map<Hex, ActiveEscrow>();
export const traceBuffer: ProtocolTraceEvent[] = [];
export const startedAt = Date.now();

export function getNode(nodeId: number): NodeTelemetry | undefined {
  return nodes.find((node) => node.nodeId === nodeId);
}

export function recordTrace(event: ProtocolTraceEvent): void {
  traceBuffer.push(event);
  if (traceBuffer.length > 200) traceBuffer.shift();
}

