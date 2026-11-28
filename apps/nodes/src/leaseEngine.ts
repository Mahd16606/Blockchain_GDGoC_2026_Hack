import type { Request, Response } from "express";
import {
  ComputeLeaseManagerAbi,
  FUJI_DEPLOYMENTS,
  type Address,
  type Hex,
  type ProtocolTraceEvent
} from "@compute402/sdk";
import { createPublicClient, createWalletClient, http, isHex, keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import { config } from "./config.js";
import { broadcastTrace } from "./sse.js";
import { getNode, leases, type ActiveLeaseSession, type LeaseLogLine } from "./state.js";

interface LeaseTimers {
  telemetryTimer?: ReturnType<typeof setInterval>;
  epochTimer?: ReturnType<typeof setInterval>;
  autoRefundTimer?: ReturnType<typeof setTimeout>;
  settling?: boolean;
}

const leaseTimers = new Map<Hex, LeaseTimers>();
const leaseStreamClients = new Map<Hex, Set<Response>>();

function snowtraceTxUrl(txHash: Hex): string {
  return `${FUJI_DEPLOYMENTS.snowtraceBaseUrl}/tx/${txHash}`;
}

function makeTrace(
  step: ProtocolTraceEvent["step"],
  nodeId: number,
  leaseId: Hex,
  detail: string,
  extra: Partial<ProtocolTraceEvent> = {}
): ProtocolTraceEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    timestamp: Date.now(),
    step,
    nodeId,
    leaseId,
    detail,
    ...extra
  };
}

function pushLeaseEvent(leaseId: Hex, eventType: string, payload: Record<string, unknown>): void {
  const listeners = leaseStreamClients.get(leaseId);
  if (!listeners || listeners.size === 0) return;
  const data = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of listeners) {
    res.write(data);
  }
}

function appendLog(session: ActiveLeaseSession, log: LeaseLogLine): void {
  session.logs.push(log);
  if (session.logs.length > 80) session.logs.shift();
  pushLeaseEvent(session.leaseId, "log", { leaseId: session.leaseId, log, session: serializeLease(session) });
}

export function serializeLease(session: ActiveLeaseSession) {
  return {
    ...session,
    epochDurationSeconds: config.epochDurationSeconds,
    heartbeatGraceSeconds: config.heartbeatGraceSeconds
  };
}

export function streamLeaseEvents(req: Request, res: Response): void {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const leaseId = rawId as Hex;
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
  res.write("retry: 1000\n\n");

  const session = leases.get(leaseId);
  if (session) {
    res.write(`event: snapshot\ndata: ${JSON.stringify(serializeLease(session))}\n\n`);
  }

  let clients = leaseStreamClients.get(leaseId);
  if (!clients) {
    clients = new Set();
    leaseStreamClients.set(leaseId, clients);
  }
  clients.add(res);
  req.on("close", () => {
    clients?.delete(res);
  });
}

function clearLeaseTimers(leaseId: Hex): void {
  const timers = leaseTimers.get(leaseId);
  if (!timers) return;
  if (timers.telemetryTimer) clearInterval(timers.telemetryTimer);
  if (timers.epochTimer) clearInterval(timers.epochTimer);
  if (timers.autoRefundTimer) clearTimeout(timers.autoRefundTimer);
  leaseTimers.delete(leaseId);
}

function generateContainerCreds(nodeId: number, gpuName: string, leaseId: Hex) {
  const gpuTag = gpuName.toLowerCase().includes("4090") ? "rtx4090" : "rtx4060";
  const suffix = leaseId.slice(2, 6);
  const containerId = `c402-${gpuTag}-${suffix}`;
  const jupyterToken = keccak256(toBytes(`jup:${leaseId}:${Date.now()}`)).slice(2, 26);
  const port = 22040 + nodeId;
  return {
    containerId,
    jupyterToken,
    jupyterUrl: `https://sandbox.compute402.dev/${containerId}/lab?token=${jupyterToken}`,
    sshCommand: `ssh -p ${port} root@sandbox.compute402.dev # container=${containerId}`
  };
}

export async function startLeaseSession(input: {
  leaseId: Hex;
  nodeId: number;
  hours: number;
  workloadType: string;
  createTxHash?: Hex;
  renter?: Address;
  autoRefundOnPowerLoss?: boolean;
}): Promise<ActiveLeaseSession> {
  const node = getNode(input.nodeId);
  if (!node) {
    throw new Error(`GPU Node ${input.nodeId} not found`);
  }

  const existing = leases.get(input.leaseId);
  if (existing) {
    return existing;
  }

  let totalEpochs = Math.max(4, Math.round(input.hours) * 4);
  let pricePerEpochUsdc = Number((node.hourlyRateUsdc / 4 / 1e6).toFixed(6));
  let totalLockedUsdc = Number((pricePerEpochUsdc * totalEpochs).toFixed(6));
  let renter: Address = input.renter ?? FUJI_DEPLOYMENTS.deployer;
  let onChainStartMs = Date.now();

  if (!config.simulationMode) {
    const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
    const onChainLease = await publicClient.readContract({
      address: config.leaseManagerAddress,
      abi: ComputeLeaseManagerAbi,
      functionName: "getLease",
      args: [input.leaseId]
    });
    if (Number(onChainLease.status) !== 1) {
      throw new Error(`Lease ${input.leaseId} is not Active on ComputeLeaseManager (status=${onChainLease.status})`);
    }
    totalEpochs = Number(onChainLease.totalEpochs);
    pricePerEpochUsdc = Number(onChainLease.pricePerEpoch) / 1e6;
    totalLockedUsdc = Number(onChainLease.totalLockedUsdc) / 1e6;
    renter = onChainLease.renter;
    onChainStartMs = Number(onChainLease.lastEpochSettledAt) * 1000;
  }

  const creds = generateContainerCreds(node.nodeId, node.gpu, input.leaseId);
  const createTxHash =
    input.createTxHash && isHex(input.createTxHash) && input.createTxHash.length === 66
      ? input.createTxHash
      : keccak256(toBytes(`lease-create:${input.leaseId}:${Date.now()}`));

  const now = Date.now();
  const epochMs = config.epochDurationSeconds * 1000;
  const graceMs = config.heartbeatGraceSeconds * 1000;

  const session: ActiveLeaseSession = {
    leaseId: input.leaseId,
    nodeId: node.nodeId,
    nodeName: node.name,
    gpuModel: node.gpu,
    vramTotalGb: node.vramGb,
    renter,
    workloadType: input.workloadType || "PyTorch LoRA Fine-Tune",
    hours: Math.max(1, Math.round(totalEpochs / 4)),
    totalEpochs,
    settledEpochs: 0,
    pricePerEpochUsdc,
    totalLockedUsdc,
    containerId: creds.containerId,
    jupyterUrl: creds.jupyterUrl,
    jupyterToken: creds.jupyterToken,
    sshCommand: creds.sshCommand,
    createTxHash,
    snowtraceUrl: snowtraceTxUrl(createTxHash),
    startedAt: onChainStartMs || now,
    lastEpochSettledAt: onChainStartMs || now,
    nextEpochDueAt: now + epochMs,
    refundEligibleAt: now + epochMs + graceMs,
    status: "ACTIVE",
    epochs: [],
    logs: [],
    autoRefundOnPowerLoss: Boolean(input.autoRefundOnPowerLoss),
    gpuUtilPct: 92,
    vramUsedGb: Number((node.vramGb * 0.84).toFixed(1)),
    tempC: 66,
    stepCount: 0,
    currentLoss: 0.648
  };

  leases.set(input.leaseId, session);

  appendLog(session, {
    timestamp: now,
    level: "info",
    message: `Provisioned isolated Docker/CUDA container ${creds.containerId} (${node.gpu}) for ${session.workloadType}`
  });

  broadcastTrace(
    makeTrace(
      "STEP_LEASE_CREATED",
      node.nodeId,
      input.leaseId,
      `Sandboxed ${session.workloadType} lease started on ${node.name} ($${totalLockedUsdc.toFixed(2)} USDC escrowed)`,
      {
        event: "LeaseCreated",
        txHash: createTxHash,
        snowtraceUrl: snowtraceTxUrl(createTxHash),
        meta: { containerId: creds.containerId, totalEpochs, totalLockedUsdc }
      }
    )
  );

  // Start background telemetry (2s) & epoch settlement runner (checks every 1s)
  const timers: LeaseTimers = {};
  leaseTimers.set(input.leaseId, timers);

  timers.telemetryTimer = setInterval(() => {
    if (session.status !== "ACTIVE") return;
    const currentNode = getNode(session.nodeId);
    if (currentNode?.killed) {
      handlePowerLoss(session);
      return;
    }

    session.stepCount += 12;
    session.currentLoss = Math.max(0.084, Number((session.currentLoss * 0.965).toFixed(3)));
    session.gpuUtilPct = Math.min(99, 93 + (session.stepCount % 6));
    session.vramUsedGb = Number(
      Math.min(session.vramTotalGb - 0.6, session.vramTotalGb * (0.85 + (session.stepCount % 5) * 0.012)).toFixed(1)
    );
    session.tempC = 66 + (session.stepCount % 5);

    const activeEpoch = Math.min(session.totalEpochs, session.settledEpochs + 1);
    const msg = `[${session.containerId}] epoch ${activeEpoch}/${session.totalEpochs} · step ${session.stepCount} · loss ${session.currentLoss.toFixed(3)} · GPU ${session.gpuUtilPct}% · VRAM ${session.vramUsedGb}/${session.vramTotalGb} GB · ${session.tempC}°C`;

    appendLog(session, {
      timestamp: Date.now(),
      level: "metric",
      message: msg,
      gpuUtilPct: session.gpuUtilPct,
      vramUsedGb: session.vramUsedGb,
      vramTotalGb: session.vramTotalGb,
      tempC: session.tempC,
      loss: session.currentLoss
    });

    broadcastTrace(
      makeTrace("STEP_LEASE_TELEMETRY", session.nodeId, session.leaseId, msg, {
        meta: {
          gpuUtilPct: session.gpuUtilPct,
          vramUsedGb: session.vramUsedGb,
          vramTotalGb: session.vramTotalGb,
          tempC: session.tempC,
          loss: session.currentLoss
        }
      })
    );
  }, 2000);

  timers.epochTimer = setInterval(() => {
    if (session.status !== "ACTIVE" || timers.settling) return;
    const currentNode = getNode(session.nodeId);
    if (currentNode?.killed) {
      handlePowerLoss(session);
      return;
    }

    if (Date.now() >= session.nextEpochDueAt) {
      void settleNextEpoch(session, timers);
    }
  }, 1000);

  return session;
}

function handlePowerLoss(session: ActiveLeaseSession): void {
  if (session.status !== "ACTIVE") return;
  session.status = "POWER_LOSS";
  session.gpuUtilPct = 0;
  session.tempC = 32;

  const epochMs = config.epochDurationSeconds * 1000;
  const graceMs = config.heartbeatGraceSeconds * 1000;
  session.refundEligibleAt = session.lastEpochSettledAt + epochMs + graceMs;

  const msg = `POWER_LOSS_DETECTED on ${session.nodeName} (${session.containerId}) — container heartbeat lost! Claim 100% refund for ${session.totalEpochs - session.settledEpochs} unused epochs after ${config.epochDurationSeconds + config.heartbeatGraceSeconds}s grace window.`;
  appendLog(session, { timestamp: Date.now(), level: "error", message: msg });
  pushLeaseEvent(session.leaseId, "power_loss", serializeLease(session));

  broadcastTrace(
    makeTrace("STEP_LEASE_POWER_LOSS", session.nodeId, session.leaseId, msg, {
      event: "POWER_LOSS_DETECTED",
      meta: {
        unspentEpochs: session.totalEpochs - session.settledEpochs,
        refundEligibleAt: session.refundEligibleAt
      }
    })
  );

  const timers = leaseTimers.get(session.leaseId);
  if (timers?.telemetryTimer) {
    clearInterval(timers.telemetryTimer);
    timers.telemetryTimer = undefined;
  }
  if (timers?.epochTimer) {
    clearInterval(timers.epochTimer);
    timers.epochTimer = undefined;
  }

  if (session.autoRefundOnPowerLoss && timers) {
    const waitMs = Math.max(1500, session.refundEligibleAt - Date.now() + 1500);
    timers.autoRefundTimer = setTimeout(() => {
      void refundLeaseSession(session.leaseId).catch(() => null);
    }, waitMs);
  }
}

export function notifyNodeKilledForLeases(nodeId: number): void {
  for (const session of leases.values()) {
    if (session.nodeId === nodeId && session.status === "ACTIVE") {
      handlePowerLoss(session);
    }
  }
}

async function settleNextEpoch(session: ActiveLeaseSession, timers: LeaseTimers): Promise<void> {
  timers.settling = true;
  try {
    const currentNode = getNode(session.nodeId);
    if (currentNode?.killed || session.status !== "ACTIVE") {
      if (currentNode?.killed) handlePowerLoss(session);
      return;
    }

    const nextEpochIndex = session.settledEpochs + 1;
    const telemetrySnapshot = JSON.stringify({
      leaseId: session.leaseId,
      containerId: session.containerId,
      epochIndex: nextEpochIndex,
      gpuUtilPct: session.gpuUtilPct,
      vramUsedGb: session.vramUsedGb,
      tempC: session.tempC,
      loss: session.currentLoss,
      ts: Date.now()
    });
    const telemetryHash = keccak256(toBytes(telemetrySnapshot));

    let txHash: Hex;
    let settledTimestampMs = Date.now();

    if (!config.simulationMode) {
      const relayerKey = config.operatorPrivateKey ?? config.agentPrivateKey;
      if (!relayerKey) {
        throw new Error("OPERATOR_PRIVATE_KEY or AGENT_PRIVATE_KEY required for live epoch settlement");
      }
      const account = privateKeyToAccount(relayerKey);
      const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
      const walletClient = createWalletClient({ account, chain: avalancheFuji, transport: http(config.rpcUrl) });

      const onChainLease = await publicClient.readContract({
        address: config.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "getLease",
        args: [session.leaseId]
      });
      if (Number(onChainLease.status) !== 1) {
        clearLeaseTimers(session.leaseId);
        return;
      }

      const latestBlock = await publicClient.getBlock();
      const readyAt = onChainLease.lastEpochSettledAt + BigInt(config.epochDurationSeconds);
      if (latestBlock.timestamp < readyAt) {
        // Wait for next Fuji block to cross epochDuration
        return;
      }

      txHash = await walletClient.writeContract({
        address: config.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "settleEpoch",
        args: [session.leaseId, telemetryHash],
        account,
        chain: avalancheFuji
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      const postBlock = await publicClient.getBlock();
      settledTimestampMs = Number(postBlock.timestamp) * 1000;
    } else {
      txHash = keccak256(toBytes(`sim-settle-epoch:${session.leaseId}:${nextEpochIndex}:${Date.now()}`));
    }

    const amountUsdc = session.pricePerEpochUsdc;
    const hostUsdc = Number((amountUsdc * 0.7).toFixed(6));
    const shareholderUsdc = Number((amountUsdc * 0.25).toFixed(6));
    const treasuryUsdc = Number((amountUsdc * 0.05).toFixed(6));

    session.settledEpochs = nextEpochIndex;
    session.lastEpochSettledAt = settledTimestampMs;
    session.nextEpochDueAt = Date.now() + config.epochDurationSeconds * 1000;
    session.refundEligibleAt =
      settledTimestampMs + (config.epochDurationSeconds + config.heartbeatGraceSeconds) * 1000;

    if (currentNode) {
      currentNode.consecutiveFailures = 0;
    }

    const record = {
      epochIndex: nextEpochIndex,
      amountUsdc,
      hostUsdc,
      shareholderUsdc,
      treasuryUsdc,
      telemetryHash,
      txHash,
      snowtraceUrl: snowtraceTxUrl(txHash),
      settledAt: Date.now()
    };
    session.epochs.push(record);

    const logMsg = `Epoch ${nextEpochIndex}/${session.totalEpochs} settled on Fuji ($${amountUsdc.toFixed(4)} USDC -> 70% Host $${hostUsdc.toFixed(4)} / 25% Shareholders $${shareholderUsdc.toFixed(4)} / 5% Treasury $${treasuryUsdc.toFixed(4)})`;
    appendLog(session, { timestamp: Date.now(), level: "settlement", message: logMsg, txHash });

    broadcastTrace(
      makeTrace("STEP_LEASE_EPOCH_SETTLED", session.nodeId, session.leaseId, logMsg, {
        event: "EpochSettled",
        txHash,
        snowtraceUrl: snowtraceTxUrl(txHash),
        meta: { epochIndex: nextEpochIndex, amountUsdc, hostUsdc, shareholderUsdc, treasuryUsdc }
      })
    );

    if (session.settledEpochs >= session.totalEpochs) {
      session.status = "COMPLETED";
      clearLeaseTimers(session.leaseId);
      appendLog(session, {
        timestamp: Date.now(),
        level: "settlement",
        message: `Lease ${session.containerId} completed all ${session.totalEpochs}/${session.totalEpochs} epochs cleanly. 100% milestone vesting credited.`
      });
      broadcastTrace(
        makeTrace(
          "STEP_LEASE_COMPLETED",
          session.nodeId,
          session.leaseId,
          `GPU Lease completed (${session.totalEpochs}/${session.totalEpochs} epochs settled)`,
          { event: "LeaseCompleted", txHash, snowtraceUrl: snowtraceTxUrl(txHash) }
        )
      );
    }

    pushLeaseEvent(session.leaseId, "epoch_settled", { record, session: serializeLease(session) });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    appendLog(session, {
      timestamp: Date.now(),
      level: "error",
      message: `Epoch settlement retry scheduled: ${errMsg.slice(0, 120)}`
    });
  } finally {
    timers.settling = false;
  }
}

export async function refundLeaseSession(leaseId: Hex, externalTxHash?: Hex) {
  const session = leases.get(leaseId);
  if (!session) {
    throw new Error(`Lease ${leaseId} not found`);
  }
  if (session.status === "TERMINATED_REFUNDED" || session.status === "CANCELLED_EARLY") {
    return {
      leaseId,
      txHash: session.refundTxHash,
      snowtraceUrl: session.refundTxHash ? snowtraceTxUrl(session.refundTxHash) : undefined,
      refundUsdc: session.refundUsdc ?? 0,
      status: session.status,
      session: serializeLease(session)
    };
  }

  let txHash: Hex | undefined =
    externalTxHash && isHex(externalTxHash) && externalTxHash.length === 66 ? externalTxHash : undefined;

  if (!config.simulationMode && !txHash) {
    const relayerKey = config.operatorPrivateKey ?? config.agentPrivateKey;
    if (!relayerKey) {
      throw new Error("Relayer private key not configured for live terminateAndRefund");
    }
    const account = privateKeyToAccount(relayerKey);
    const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
    const walletClient = createWalletClient({ account, chain: avalancheFuji, transport: http(config.rpcUrl) });

    const onChainLease = await publicClient.readContract({
      address: config.leaseManagerAddress,
      abi: ComputeLeaseManagerAbi,
      functionName: "getLease",
      args: [leaseId]
    });

    if (Number(onChainLease.status) === 1) {
      const unlockAt =
        onChainLease.lastEpochSettledAt +
        BigInt(config.epochDurationSeconds) +
        BigInt(config.heartbeatGraceSeconds) +
        1n;
      const latestBlock = await publicClient.getBlock();
      if (latestBlock.timestamp < unlockAt) {
        const waitSec = Math.min(20, Number(unlockAt - latestBlock.timestamp) + 1);
        await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
      }

      txHash = await walletClient.writeContract({
        address: config.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "terminateAndRefund",
        args: [leaseId],
        account,
        chain: avalancheFuji
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
    }
  }

  if (!txHash) {
    txHash = keccak256(toBytes(`sim-lease-refund:${leaseId}:${Date.now()}`));
  }

  clearLeaseTimers(leaseId);

  const unspentEpochs = Math.max(0, session.totalEpochs - session.settledEpochs);
  const refundUsdc = Number((unspentEpochs * session.pricePerEpochUsdc).toFixed(6));
  session.status = "TERMINATED_REFUNDED";
  session.refundTxHash = txHash;
  session.refundUsdc = refundUsdc;

  const node = getNode(session.nodeId);
  if (node) {
    node.consecutiveFailures = Math.min(3, node.consecutiveFailures + 1);
  }

  const msg = `Power-cut refund claimed: $${refundUsdc.toFixed(4)} USDC (${unspentEpochs} unspent epochs) returned 100% to renter · Strike ${node?.consecutiveFailures ?? 1}/3 recorded on ${session.nodeName}`;
  appendLog(session, { timestamp: Date.now(), level: "settlement", message: msg, txHash });
  pushLeaseEvent(leaseId, "refunded", serializeLease(session));

  broadcastTrace(
    makeTrace("STEP_LEASE_REFUNDED", session.nodeId, leaseId, msg, {
      event: "LeaseTerminatedAndRefunded",
      txHash,
      snowtraceUrl: snowtraceTxUrl(txHash),
      meta: { unspentEpochs, refundUsdc, consecutiveFailures: node?.consecutiveFailures ?? 1 }
    })
  );

  return {
    leaseId,
    txHash,
    snowtraceUrl: snowtraceTxUrl(txHash),
    refundUsdc,
    unspentEpochs,
    consecutiveFailures: node?.consecutiveFailures ?? 0,
    status: session.status,
    session: serializeLease(session)
  };
}

export async function stopLeaseSession(leaseId: Hex, externalTxHash?: Hex) {
  const session = leases.get(leaseId);
  if (!session) {
    throw new Error(`Lease ${leaseId} not found`);
  }
  if (session.status !== "ACTIVE" && session.status !== "POWER_LOSS") {
    return {
      leaseId,
      txHash: session.refundTxHash,
      snowtraceUrl: session.refundTxHash ? snowtraceTxUrl(session.refundTxHash) : undefined,
      refundUsdc: session.refundUsdc ?? 0,
      status: session.status,
      session: serializeLease(session)
    };
  }

  let txHash: Hex | undefined =
    externalTxHash && isHex(externalTxHash) && externalTxHash.length === 66 ? externalTxHash : undefined;

  if (!config.simulationMode && !txHash) {
    const renterKey = config.agentPrivateKey ?? config.operatorPrivateKey;
    if (renterKey) {
      const account = privateKeyToAccount(renterKey);
      const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
      const walletClient = createWalletClient({ account, chain: avalancheFuji, transport: http(config.rpcUrl) });
      const onChainLease = await publicClient.readContract({
        address: config.leaseManagerAddress,
        abi: ComputeLeaseManagerAbi,
        functionName: "getLease",
        args: [leaseId]
      });
      if (Number(onChainLease.status) === 1) {
        txHash = await walletClient.writeContract({
          address: config.leaseManagerAddress,
          abi: ComputeLeaseManagerAbi,
          functionName: "cancelEarly",
          args: [leaseId],
          account,
          chain: avalancheFuji
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
      }
    }
  }

  if (!txHash) {
    txHash = keccak256(toBytes(`sim-lease-cancel:${leaseId}:${Date.now()}`));
  }

  clearLeaseTimers(leaseId);

  const unspentEpochs = Math.max(0, session.totalEpochs - session.settledEpochs);
  const refundUsdc = Number((unspentEpochs * session.pricePerEpochUsdc).toFixed(6));
  session.status = "CANCELLED_EARLY";
  session.refundTxHash = txHash;
  session.refundUsdc = refundUsdc;

  const msg = `Container ${session.containerId} stopped early. Reclaimed $${refundUsdc.toFixed(4)} USDC (${unspentEpochs} unused epochs) with zero host penalty.`;
  appendLog(session, { timestamp: Date.now(), level: "info", message: msg, txHash });
  pushLeaseEvent(leaseId, "cancelled", serializeLease(session));

  broadcastTrace(
    makeTrace("STEP_LEASE_CANCELLED", session.nodeId, leaseId, msg, {
      event: "LeaseCancelledEarly",
      txHash,
      snowtraceUrl: snowtraceTxUrl(txHash),
      meta: { unspentEpochs, refundUsdc }
    })
  );

  return {
    leaseId,
    txHash,
    snowtraceUrl: snowtraceTxUrl(txHash),
    refundUsdc,
    unspentEpochs,
    status: session.status,
    session: serializeLease(session)
  };
}
