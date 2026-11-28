"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Flame,
  Loader2,
  Play,
  PowerOff,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCompute402 } from "@/context/Compute402Context";
import { formatUsdc, getSnowtraceTxUrl, shortenHash } from "@/lib/format";
import type { LeaseWorkloadPreset } from "@/lib/types";
import { cn } from "@/lib/utils";

const WORKLOAD_PRESETS: LeaseWorkloadPreset[] = [
  "PyTorch LoRA Fine-Tune",
  "JupyterLab CUDA",
  "Whisper Batch",
  "Custom Docker",
];

export function LeaseView() {
  const {
    nodes,
    activeLease,
    loading,
    startGpuLease,
    terminateAndRefundLease,
    cancelLeaseEarly,
    setNodeLoadShedding,
  } = useCompute402();

  const [selectedNodeId, setSelectedNodeId] = React.useState<string>("node-giki-a");
  const [workloadType, setWorkloadType] =
    React.useState<LeaseWorkloadPreset>("PyTorch LoRA Fine-Tune");
  const [hours, setHours] = React.useState<number>(1);
  const [copiedField, setCopiedField] = React.useState<"jupyter" | "ssh" | null>(
    null
  );

  const selectedNode =
    nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const nodeA = nodes.find((n) => n.id === "node-giki-a") ?? nodes[0];

  const totalEpochs = hours * 4;
  const hourlyRate = selectedNode?.hourlyRateUsdc ?? 0.25;
  const totalEscrowUsdc = hourlyRate * hours;
  const pricePerEpochUsdc = hourlyRate / 4;

  const isLeaseRunning =
    activeLease?.status === "active" || activeLease?.status === "power_loss";

  const handleCopy = async (kind: "jupyter" | "ssh", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(kind);
      toast.success(
        kind === "jupyter" ? "JupyterLab URL copied" : "SSH command copied"
      );
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.info("Copy manually", { description: value });
    }
  };

  const handleLaunchLease = async () => {
    if (!selectedNode) return;
    await startGpuLease({
      nodeId: selectedNode.id,
      hours,
      workloadType,
    });
  };

  const unspentEpochs = activeLease
    ? Math.max(0, activeLease.totalEpochs - activeLease.settledEpochs)
    : 0;
  const unspentUsdc = activeLease
    ? unspentEpochs * activeLease.pricePerEpochUsdc
    : 0;

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* LEFT PANEL: Book Sandboxed GPU & Load-Shedding Chaos Control */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#27272A] bg-[#111114] p-5 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
              Hourly Dedicated GPU Lease
            </h2>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              Sandboxed Docker / Jupyter / SSH · 4 epochs/hr on Fuji
            </p>
          </div>
          <Badge variant="brand">Primary RWA</Badge>
        </div>

        {/* GPU Node Selector */}
        <div className="space-y-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            1. Select GPU Node
          </span>
          <div className="grid grid-cols-1 gap-2">
            {nodes.slice(0, 3).map((node) => {
              const selected = node.id === selectedNode?.id;
              const disabled =
                node.isKilled || node.status === "offline" || node.status === "slashed";
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer",
                    selected
                      ? "border-[#E84142]/75 bg-[#E84142]/[0.08]"
                      : "border-[#27272A] bg-[#09090B] hover:border-[#3F3F46]",
                    disabled && "opacity-70"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          disabled ? "bg-[#F43F5E]" : "bg-[#10B981]"
                        )}
                      />
                      <span className="truncate text-xs font-semibold text-[#FAFAFA]">
                        {node.name}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#A1A1AA] tabular">
                      {node.gpuModel} · {node.vramGb}GB VRAM · {node.location}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="font-mono text-xs font-semibold text-[#10B981] tabular">
                      ${node.hourlyRateUsdc.toFixed(2)}/hr
                    </div>
                    <div className="font-mono text-[10px] text-[#71717A] tabular">
                      ${(node.hourlyRateUsdc / 4).toFixed(4)}/ep
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Workload Preset Pills */}
        <div className="space-y-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            2. Workload Container
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {WORKLOAD_PRESETS.map((preset) => {
              const active = workloadType === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setWorkloadType(preset)}
                  className={cn(
                    "rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer truncate",
                    active
                      ? "border-[#FAFAFA]/40 bg-[#18181B] text-[#FAFAFA]"
                      : "border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                  )}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration Slider */}
        <div className="space-y-2 rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#A1A1AA]">
              Duration (Fuji Demo Scale)
            </span>
            <span className="font-mono font-semibold text-[#FAFAFA] tabular">
              {hours} {hours === 1 ? "Hour" : "Hours"} ({totalEpochs} epochs ·{" "}
              {totalEpochs * 10}s)
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={4}
            step={1}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            aria-label="Lease duration in demo hours"
            className="h-1.5 w-full cursor-pointer accent-[#E84142]"
          />
          <div className="flex items-center justify-between pt-1 font-mono text-[11px] tabular">
            <span className="text-[#A1A1AA]">
              Escrow:{" "}
              <strong className="text-[#FAFAFA]">
                {formatUsdc(totalEscrowUsdc, 2)} USDC
              </strong>
            </span>
            <span className="text-[#10B981]">
              {formatUsdc(pricePerEpochUsdc, 4)}/epoch · 70/25/5
            </span>
          </div>
        </div>

        {/* Primary Launch CTA */}
        <Button
          variant="primary"
          size="lg"
          loading={loading.lease}
          disabled={
            loading.lease ||
            isLeaseRunning ||
            !selectedNode ||
            selectedNode.isKilled ||
            selectedNode.status === "slashed"
          }
          onClick={() => void handleLaunchLease()}
          className="h-11 w-full rounded-xl bg-[#E84142] font-semibold text-white hover:bg-[#D63334]"
        >
          <Play className="h-4 w-4" />
          {isLeaseRunning
            ? "Sandboxed Lease Active"
            : `Launch Sandboxed GPU Lease (${formatUsdc(totalEscrowUsdc, 2)})`}
        </Button>

        {/* Prominent Red Load-Shedding Chaos Switch */}
        {nodeA && (
          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors",
              nodeA.isKilled
                ? "border-[#F43F5E]/60 bg-[#F43F5E]/10"
                : "border-[#F43F5E]/30 bg-[#09090B]"
            )}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FAFAFA]">
                <PowerOff className="h-3.5 w-3.5 text-[#F43F5E]" />
                <span>Simulate Load-Shedding (Kill Node A)</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                {nodeA.isKilled
                  ? "Node A power cut ON — heartbeats halted, 100% unspent refund unlocked."
                  : "Cut power mid-training to test instant on-chain refund + strike."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={nodeA.isKilled}
              disabled={loading.toggleNode}
              onClick={() => void setNodeLoadShedding(nodeA.id, !nodeA.isKilled)}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer",
                nodeA.isKilled
                  ? "border-[#F43F5E] bg-[#F43F5E]"
                  : "border-[#3F3F46] bg-[#18181B]"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 rounded-full bg-white transition-transform",
                  nodeA.isKilled ? "translate-x-5" : "translate-x-1"
                )}
              />
            </button>
          </div>
        )}
      </section>

      {/* RIGHT PANEL: Live Sandboxed Container, CUDA Telemetry & 4-Epoch On-Chain Stepper */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#27272A] bg-[#111114] p-5 lg:col-span-7">
        {!activeLease ? (
          <div className="flex min-h-[455px] flex-col items-center justify-center gap-5 rounded-xl border border-dashed border-[#27272A] bg-[#09090B]/70 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E84142]/30 bg-[#E84142]/10 text-[#E84142]">
              <Cpu className="h-6 w-6" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
                Ready to Provision Sandboxed GPU Container
              </h3>
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                Escrow USDC in{" "}
                <span className="font-mono text-[#FAFAFA]">
                  ComputeLeaseManager
                </span>{" "}
                on Avalanche Fuji. Every{" "}
                <span className="font-mono text-[#10B981]">10-second</span>{" "}
                verified telemetry epoch splits revenue{" "}
                <span className="font-mono text-[#FAFAFA]">70/25/5</span> into
                host earnings,{" "}
                <span className="font-mono text-[#10B981]">
                  NodeRevenueToken
                </span>{" "}
                shareholder dividends, and +25% IPO vesting unlock.
              </p>
            </div>
            <div className="grid w-full max-w-lg grid-cols-3 gap-2.5 text-left">
              <div className="rounded-xl border border-[#27272A] bg-[#111114] p-3">
                <p className="font-mono text-[10px] uppercase text-[#71717A]">
                  10s Checkpoint
                </p>
                <p className="mt-1 text-xs font-semibold text-[#FAFAFA]">
                  = 15m Mainnet
                </p>
                <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                  4 epochs = 1 leased hour
                </p>
              </div>
              <div className="rounded-xl border border-[#27272A] bg-[#111114] p-3">
                <p className="font-mono text-[10px] uppercase text-[#71717A]">
                  Dual-Yield Pool
                </p>
                <p className="mt-1 text-xs font-semibold text-[#10B981]">
                  25% to Holders
                </p>
                <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                  Leases + x402 prompts
                </p>
              </div>
              <div className="rounded-xl border border-[#27272A] bg-[#111114] p-3">
                <p className="font-mono text-[10px] uppercase text-[#71717A]">
                  Load-Shedding
                </p>
                <p className="mt-1 text-xs font-semibold text-[#F59E0B]">
                  100% Unspent Back
                </p>
                <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                  +1 strike toward slash
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Container Header + Copyable Jupyter / SSH Pills */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#27272A]/80 pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-[#FAFAFA]">
                    {activeLease.containerId}
                  </span>
                  <Badge
                    variant={
                      activeLease.status === "active"
                        ? "healthy"
                        : activeLease.status === "power_loss"
                          ? "danger"
                          : activeLease.status === "completed"
                            ? "healthy"
                            : "escrow"
                    }
                    dot
                  >
                    {activeLease.status === "active"
                      ? "Container Live"
                      : activeLease.status === "power_loss"
                        ? "Power Loss Detected"
                        : activeLease.status === "completed"
                          ? "Completed"
                          : activeLease.status === "terminated_refunded"
                            ? "Refunded (Power Cut)"
                            : "Stopped Early"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  {activeLease.nodeName} · {activeLease.workloadType} ·{" "}
                  <a
                    href={getSnowtraceTxUrl(activeLease.createTxHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-mono text-[#E84142] hover:underline"
                  >
                    Escrow {shortenHash(activeLease.createTxHash)}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy("jupyter", activeLease.jupyterUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-[#FAFAFA] hover:border-[#3F3F46] cursor-pointer"
                >
                  {copiedField === "jupyter" ? (
                    <Check className="h-3 w-3 text-[#10B981]" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#A1A1AA]" />
                  )}
                  <span>Jupyter Token</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy("ssh", activeLease.sshCommand)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-[#FAFAFA] hover:border-[#3F3F46] cursor-pointer"
                >
                  {copiedField === "ssh" ? (
                    <Check className="h-3 w-3 text-[#10B981]" />
                  ) : (
                    <Terminal className="h-3 w-3 text-[#A1A1AA]" />
                  )}
                  <span>SSH</span>
                </button>
              </div>
            </div>

            {/* Live CUDA Telemetry Gauges */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
                  GPU Util
                </p>
                <p
                  className={cn(
                    "mt-1 font-mono text-sm font-semibold tabular",
                    activeLease.status === "power_loss"
                      ? "text-[#F43F5E]"
                      : "text-[#10B981]"
                  )}
                >
                  {activeLease.gpuUtilPct}%
                </p>
              </div>

              <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
                  VRAM
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#FAFAFA] tabular">
                  {activeLease.vramUsedGb}/{activeLease.vramTotalGb} GB
                </p>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#18181B]">
                  <div
                    className="h-full bg-[#E84142] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (activeLease.vramUsedGb / Math.max(1, activeLease.vramTotalGb)) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
                  Temp
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#FAFAFA] tabular">
                  {activeLease.tempC}°C
                </p>
              </div>

              <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
                  Train Loss
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F59E0B] tabular">
                  {activeLease.currentLoss.toFixed(3)}
                </p>
              </div>
            </div>

            {/* 4-Epoch On-Chain Checkpoint Stepper */}
            <div className="space-y-2.5 rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#FAFAFA]">
                  <Activity className="h-3.5 w-3.5 text-[#10B981]" />
                  On-Chain Epoch Checkpoints ({activeLease.settledEpochs}/
                  {activeLease.totalEpochs} Settled)
                </span>
                <span className="font-mono text-[11px] text-[#A1A1AA] tabular">
                  Per epoch: 70% Host (
                  {formatUsdc(activeLease.pricePerEpochUsdc * 0.7, 4)}) · 25%
                  Holders ({formatUsdc(activeLease.pricePerEpochUsdc * 0.25, 4)})
                  · 5% Fee ({formatUsdc(activeLease.pricePerEpochUsdc * 0.05, 4)}
                  )
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {activeLease.epochs.map((ep) => {
                  const isSettled = ep.status === "settled";
                  const isActive =
                    ep.status === "active" && activeLease.status === "active";
                  const isPowerCut =
                    ep.status === "active" && activeLease.status === "power_loss";
                  const isRefunded = ep.status === "refunded";

                  return (
                    <div
                      key={ep.epochIndex}
                      className={cn(
                        "flex flex-col justify-between gap-1 rounded-lg border p-2.5 text-[11px] transition-colors",
                        isSettled
                          ? "border-[#10B981]/40 bg-[#10B981]/[0.08]"
                          : isPowerCut
                            ? "border-[#F43F5E]/60 bg-[#F43F5E]/10"
                            : isActive
                              ? "border-[#F59E0B]/50 bg-[#F59E0B]/[0.08]"
                              : isRefunded
                                ? "border-[#3F3F46] bg-[#18181B]/60 opacity-75"
                                : "border-[#27272A] bg-[#111114]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-semibold text-[#FAFAFA]">
                          Epoch {ep.epochIndex}
                        </span>
                        {isSettled && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                        )}
                        {isActive && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F59E0B]" />
                        )}
                        {isPowerCut && (
                          <AlertTriangle className="h-3.5 w-3.5 text-[#F43F5E]" />
                        )}
                        {isRefunded && (
                          <RotateCcw className="h-3.5 w-3.5 text-[#A1A1AA]" />
                        )}
                      </div>

                      <div className="font-mono text-[10px] tabular">
                        {isSettled && ep.txHash ? (
                          <a
                            href={getSnowtraceTxUrl(ep.txHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[#10B981] hover:underline"
                          >
                            Settled · {shortenHash(ep.txHash).slice(0, 6)}
                            <ArrowUpRight className="h-2.5 w-2.5" />
                          </a>
                        ) : isActive ? (
                          <span className="text-[#F59E0B]">
                            Active · {activeLease.nextEpochSecondsLeft}s
                          </span>
                        ) : isPowerCut ? (
                          <span className="text-[#F43F5E]">Heartbeat Lost</span>
                        ) : isRefunded ? (
                          <span className="text-[#A1A1AA]">100% Refunded</span>
                        ) : (
                          <span className="text-[#71717A]">
                            Escrowed · {formatUsdc(ep.amountUsdc, 4)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live CUDA / PyTorch Container Log Stream */}
            <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-mono font-medium text-[#A1A1AA]">
                  <Terminal className="h-3 w-3 text-[#E84142]" />
                  Live Sandbox Telemetry Stream
                </span>
                <span className="font-mono text-[10px] text-[#71717A] tabular">
                  {activeLease.logs.length} events
                </span>
              </div>
              <div className="max-h-32 space-y-1 overflow-y-auto font-mono text-[11px] leading-relaxed">
                {activeLease.logs.slice(-8).map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      "flex items-start justify-between gap-2",
                      entry.level === "error"
                        ? "text-[#F43F5E]"
                        : entry.level === "settlement"
                          ? "text-[#10B981]"
                          : entry.level === "metric"
                            ? "text-[#D4D4D8]"
                            : "text-[#A1A1AA]"
                    )}
                  >
                    <span className="break-words">{entry.message}</span>
                    {entry.txHash && (
                      <a
                        href={getSnowtraceTxUrl(entry.txHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 text-[#E84142] hover:underline"
                      >
                        tx ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Adaptive Lease Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {activeLease.status === "active" && (
                <>
                  <div className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] tabular">
                    <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                    <span>
                      {unspentEpochs} unspent epochs ({formatUsdc(unspentUsdc, 4)})
                      protected in Fuji escrow
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={loading.leaseAction}
                    onClick={() => void cancelLeaseEarly(activeLease.leaseId)}
                    className="h-9 rounded-xl border-[#3F3F46] bg-[#18181B] px-3.5 text-xs text-[#FAFAFA] hover:bg-[#27272A]"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop Early (Reclaim Unused)
                  </Button>
                </>
              )}

              {activeLease.status === "power_loss" && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/10 p-3"
                >
                  <div className="flex items-center gap-2 text-xs text-[#FAFAFA]">
                    <Flame className="h-4 w-4 shrink-0 text-[#F43F5E]" />
                    <span>
                      Node power dropped · {unspentEpochs} unused epochs (
                      <strong className="font-mono text-[#10B981] tabular">
                        {formatUsdc(unspentUsdc, 4)}
                      </strong>
                      ) refundable + 1 strike recorded
                    </span>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={loading.leaseAction}
                    disabled={activeLease.refundSecondsLeft > 0 || loading.leaseAction}
                    onClick={() =>
                      void terminateAndRefundLease(activeLease.leaseId)
                    }
                    className="h-9 rounded-xl bg-[#F43F5E] px-4 text-xs font-semibold text-white hover:bg-[#E11D48]"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {activeLease.refundSecondsLeft > 0
                      ? `Grace Window (${activeLease.refundSecondsLeft}s)...`
                      : `Claim Power-Cut Refund (${formatUsdc(unspentUsdc, 4)})`}
                  </Button>
                </motion.div>
              )}

              {(activeLease.status === "completed" ||
                activeLease.status === "terminated_refunded" ||
                activeLease.status === "cancelled_early") && (
                <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 text-[#10B981]">
                    <CheckCircle2 className="h-4 w-4" />
                    {activeLease.status === "completed"
                      ? `All ${activeLease.totalEpochs} epochs settled · 100% milestone vesting credited`
                      : activeLease.status === "terminated_refunded"
                        ? `Refunded ${formatUsdc(activeLease.refundedUsdc ?? 0, 4)} USDC + failure strike recorded`
                        : `Stopped early · reclaimed ${formatUsdc(activeLease.refundedUsdc ?? 0, 4)} USDC`}
                  </span>
                  {activeLease.refundTxHash && (
                    <a
                      href={getSnowtraceTxUrl(activeLease.refundTxHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#E84142] hover:underline"
                    >
                      {shortenHash(activeLease.refundTxHash)} · Snowtrace
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
