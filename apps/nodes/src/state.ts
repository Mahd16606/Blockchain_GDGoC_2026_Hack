import { keccak256, toBytes, type Address, type Hex } from "viem";
import { FUJI_DEPLOYMENTS, type GpuLeaseEpochSettlement, type ProtocolTraceEvent } from "@compute402/sdk";

export interface NodeTelemetry {
  nodeId: 1 | 2;
  name: string;
  gpu: string;
  vramGb: number;
  location: string;
  priceUsdc: string;
  hourlyRateUsdc: number;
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

export interface LeaseLogLine {
  timestamp: number;
  level: "info" | "metric" | "settlement" | "error";
  message: string;
  gpuUtilPct?: number;
  vramUsedGb?: number;
  vramTotalGb?: number;
  tempC?: number;
  loss?: number;
  txHash?: Hex;
}

export interface ActiveLeaseSession {
  leaseId: Hex;
  nodeId: number;
  nodeName: string;
  gpuModel: string;
  vramTotalGb: number;
  renter: Address;
  workloadType: string;
  hours: number;
  totalEpochs: number;
  settledEpochs: number;
  pricePerEpochUsdc: number;
  totalLockedUsdc: number;
  containerId: string;
  jupyterUrl: string;
  jupyterToken: string;
  sshCommand: string;
  createTxHash: Hex;
  snowtraceUrl: string;
  startedAt: number;
  lastEpochSettledAt: number;
  nextEpochDueAt: number;
  refundEligibleAt: number;
  status: "ACTIVE" | "POWER_LOSS" | "COMPLETED" | "TERMINATED_REFUNDED" | "CANCELLED_EARLY";
  epochs: GpuLeaseEpochSettlement[];
  logs: LeaseLogLine[];
  refundTxHash?: Hex;
  refundUsdc?: number;
  autoRefundOnPowerLoss?: boolean;
  gpuUtilPct: number;
  vramUsedGb: number;
  tempC: number;
  stepCount: number;
  currentLoss: number;
}

export const nodes: NodeTelemetry[] = [
  {
    nodeId: 1,
    name: "GIKI-RTX4060-Hostel11",
    gpu: "NVIDIA RTX 4060 8GB",
    vramGb: 8,
    location: "Topi, KPK",
    priceUsdc: "2000",
    hourlyRateUsdc: FUJI_DEPLOYMENTS.nodeAHourlyRateUsdc,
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
    vramGb: 24,
    location: "Islamabad, PK",
    priceUsdc: "2000",
    hourlyRateUsdc: FUJI_DEPLOYMENTS.nodeBHourlyRateUsdc,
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
export const leases = new Map<Hex, ActiveLeaseSession>();
export const traceBuffer: ProtocolTraceEvent[] = [];
export const startedAt = Date.now();

export function getNode(nodeId: number): NodeTelemetry | undefined {
  return nodes.find((node) => node.nodeId === nodeId);
}

export function recordTrace(event: ProtocolTraceEvent): void {
  traceBuffer.push(event);
  if (traceBuffer.length > 200) traceBuffer.shift();
}
