"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Gavel,
  Play,
  PowerOff,
  RotateCcw,
  Server,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

type SandboxTab = "lease" | "power" | "shares";

interface SandboxGpu {
  id: string;
  label: string;
  vram: string;
  nodeName: string;
  rate: number;
  cloudRate: number;
}

const SANDBOX_GPUS: SandboxGpu[] = [
  {
    id: "rtx-4060",
    label: "RTX 4060",
    vram: "8 GB",
    nodeName: "GIKI-RTX4060-Hostel11",
    rate: 0.12,
    cloudRate: 0.36,
  },
  {
    id: "rtx-4090",
    label: "RTX 4090",
    vram: "24 GB",
    nodeName: "Islamabad-RTX4090-Backup",
    rate: 0.25,
    cloudRate: 0.89,
  },
  {
    id: "a100-80gb",
    label: "A100 80GB",
    vram: "80 GB",
    nodeName: "LUMS-A100-Lab",
    rate: 0.65,
    cloudRate: 1.95,
  },
];

const HOUR_QUICK_PILLS = [1, 4, 8, 24];
const SHARE_AMOUNTS = [5, 25, 100];

const SANDBOX_TABS: { id: SandboxTab; label: string; filename: string }[] = [
  { id: "lease", label: "Hourly Lease", filename: "// SeracEscrowRouter.sol" },
  {
    id: "power",
    label: "Power Cut Guard",
    filename: "// x402FailoverGuard.ts",
  },
  {
    id: "shares",
    label: "$5 Shares & Slash",
    filename: "// NodeRevenueToken.sol",
  },
];

export function LiveSyncSandbox() {
  const [activeTab, setActiveTab] = React.useState<SandboxTab>("lease");
  const [isUpdating, setIsUpdating] = React.useState(false);

  // Tab 1: Hourly Lease state
  const [selectedGpuId, setSelectedGpuId] = React.useState<string>("rtx-4090");
  const [hours, setHours] = React.useState<number>(8);

  // Tab 2: Power Cut Guard state
  const [powerCut, setPowerCut] = React.useState<boolean>(false);
  const [promptPhase, setPromptPhase] = React.useState<
    "idle" | "settled_ok" | "timeout_504" | "rerouted" | "refunded"
  >("idle");

  // Tab 3: $5 Shares & Slash state
  const [shareAmount, setShareAmount] = React.useState<number>(25);
  const [slashPhase, setSlashPhase] = React.useState<
    "healthy" | "failed_3_of_3" | "slashed"
  >("healthy");

  const syncTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const flowTimersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearFlowTimers = React.useCallback(() => {
    flowTimersRef.current.forEach((id) => clearTimeout(id));
    flowTimersRef.current = [];
  }, []);

  React.useEffect(() => {
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      clearFlowTimers();
    };
  }, [clearFlowTimers]);

  const flashSync = React.useCallback(() => {
    setIsUpdating(true);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      setIsUpdating(false);
    }, 200);
  }, []);

  const handleSelectTab = (tab: SandboxTab) => {
    setActiveTab(tab);
    flashSync();
  };

  // Tab 1 derived figures
  const selectedGpu =
    SANDBOX_GPUS.find((g) => g.id === selectedGpuId) ?? SANDBOX_GPUS[1];
  const escrowUsdc = selectedGpu.rate * hours;
  const cloudTotal = selectedGpu.cloudRate * hours;
  const savingsUsdc = Math.max(0, cloudTotal - escrowUsdc);
  const savePct = Math.round((savingsUsdc / cloudTotal) * 100);
  const host70 = escrowUsdc * 0.7;
  const holders25 = escrowUsdc * 0.25;
  const treasury5 = escrowUsdc * 0.05;

  // Tab 2 handlers
  const handleTogglePowerCut = () => {
    clearFlowTimers();
    setPowerCut((prev) => !prev);
    setPromptPhase("idle");
    flashSync();
  };

  const handleRunPrompt = () => {
    clearFlowTimers();
    flashSync();

    if (!powerCut) {
      setPromptPhase("settled_ok");
      return;
    }

    setPromptPhase("timeout_504");
    flowTimersRef.current.push(
      setTimeout(() => {
        setPromptPhase("rerouted");
        flashSync();
      }, 450),
      setTimeout(() => {
        setPromptPhase("refunded");
        flashSync();
      }, 1050)
    );
  };

  // Tab 3 derived figures & handlers
  const estMonthlyLeasesUsdc = shareAmount * 0.032;
  const estMonthlyX402Usdc = shareAmount * 0.008;
  const estMonthlyTotalUsdc = estMonthlyLeasesUsdc + estMonthlyX402Usdc;
  const unvestedClawbackUsdc = shareAmount * 0.72;

  const handleSimulateFailure = () => {
    setSlashPhase("failed_3_of_3");
    flashSync();
  };

  const handleExecuteSlash = () => {
    setSlashPhase("slashed");
    flashSync();
  };

  const handleResetSlash = () => {
    setSlashPhase("healthy");
    flashSync();
  };

  const activeFilename =
    SANDBOX_TABS.find((t) => t.id === activeTab)?.filename ??
    "// SeracEscrowRouter.sol";

  return (
    <section
      id="sandbox"
      aria-labelledby="sandbox-heading"
      className="flex min-h-[85svh] w-full scroll-mt-16 flex-col justify-center border-t border-[#27272A]/60 px-4 py-14 sm:px-6 sm:py-20 md:min-h-0"
    >
      <div className="mx-auto w-full max-w-5xl">
        {/* Section Header */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#E84142]">
            INTERACTIVE SANDBOX
          </span>
          <h2
            id="sandbox-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl"
          >
            Try SERAC in real time.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Pick a GPU, set hours, or cut power—watch Avalanche escrow update
            live.
          </p>
        </div>

      {/* 3 Centered Pill Tabs */}
      <div className="mt-6 flex justify-center">
        <div
          role="tablist"
          aria-label="SERAC live sync modes"
          className="grid w-full grid-cols-1 gap-1.5 rounded-2xl border border-[#27272A] bg-[#111114]/95 p-1.5 backdrop-blur-[2px] sm:inline-grid sm:w-auto sm:grid-cols-3"
        >
          {SANDBOX_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTab(tab.id)}
                className={cn(
                  "relative flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl px-5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:text-sm",
                  active
                    ? "text-[#FAFAFA]"
                    : "text-[#A1A1AA] hover:text-[#FAFAFA]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="serac-sandbox-tab"
                    transition={{ type: "spring", stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-xl border border-[#3F3F46] bg-[#18181B]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Split-Pane Workspace */}
      <div className="mt-5 grid grid-cols-1 gap-4 rounded-2xl border border-[#27272A] bg-[#111114]/95 p-4 backdrop-blur-[2px] sm:gap-5 sm:p-6 lg:grid-cols-12">
        {/* LEFT PANE: Tactile Interactive Controls */}
        <div className="flex flex-col justify-between gap-4 lg:col-span-6">
          {activeTab === "lease" && (
            <>
              <div className="space-y-4">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    1. Pick GPU Rig
                  </span>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {SANDBOX_GPUS.map((gpu) => {
                      const active = gpu.id === selectedGpu.id;
                      return (
                        <button
                          key={gpu.id}
                          type="button"
                          onClick={() => {
                            setSelectedGpuId(gpu.id);
                            flashSync();
                          }}
                          className={cn(
                            "flex min-h-[56px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition-all active:scale-[0.98]",
                            active
                              ? "border-[#E84142] bg-[#E84142]/10 text-[#FAFAFA]"
                              : "border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                          )}
                        >
                          <span className="text-xs font-semibold text-[#FAFAFA] sm:text-sm">
                            {gpu.label}
                          </span>
                          <span className="mt-0.5 font-mono text-xs font-medium text-[#10B981] tabular-nums">
                            ${gpu.rate.toFixed(2)}/hr
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Duration Slider + Quick Pills */}
                <div className="space-y-3 rounded-xl border border-[#27272A] bg-[#09090B] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                      2. Lease Duration
                    </span>
                    <span className="font-mono text-sm font-semibold text-[#FAFAFA] tabular-nums">
                      {hours} {hours === 1 ? "hr" : "hrs"}
                    </span>
                  </div>

                  <input
                    type="range"
                    min={1}
                    max={24}
                    step={1}
                    value={hours}
                    aria-label="Lease duration in hours"
                    onChange={(e) => {
                      setHours(Number(e.target.value));
                      flashSync();
                    }}
                    className="h-2 w-full cursor-pointer accent-[#E84142]"
                  />

                  <div className="grid grid-cols-4 gap-2">
                    {HOUR_QUICK_PILLS.map((h) => {
                      const active = hours === h;
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => {
                            setHours(h);
                            flashSync();
                          }}
                          className={cn(
                            "min-h-[44px] cursor-pointer rounded-xl border font-mono text-xs font-semibold tabular-nums transition-all active:scale-[0.98] sm:text-sm",
                            active
                              ? "border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]"
                              : "border-[#27272A] bg-[#111114] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                          )}
                        >
                          {h}h
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Live Savings Readout Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3">
                <span className="font-mono text-xs font-semibold text-[#10B981] tabular-nums sm:text-sm">
                  You save ${savingsUsdc.toFixed(2)} ({savePct}%) vs Cloud
                </span>
                <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                  Total: <strong className="text-[#FAFAFA]">${escrowUsdc.toFixed(2)}</strong>
                </span>
              </div>
            </>
          )}

          {activeTab === "power" && (
            <>
              <div className="space-y-4">
                <div
                  className={cn(
                    "rounded-xl border p-4 transition-colors",
                    powerCut
                      ? "border-[#F43F5E]/55 bg-[#F43F5E]/10"
                      : "border-[#27272A] bg-[#09090B]"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#FAFAFA] sm:text-sm">
                      <Server
                        className={cn(
                          "h-4 w-4 shrink-0",
                          powerCut ? "text-[#F43F5E]" : "text-[#10B981]"
                        )}
                        aria-hidden="true"
                      />
                      <span>GIKI-RTX4060-Hostel11</span>
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold",
                        powerCut
                          ? "bg-[#F43F5E]/20 text-[#FDA4AF]"
                          : "bg-[#10B981]/15 text-[#10B981]"
                      )}
                    >
                      {powerCut ? "Power Cut — Offline" : "Grid Power ON"}
                    </span>
                  </div>

                  {/* Interactive Power Cut Switch */}
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#111114] px-3.5 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FAFAFA] sm:text-sm">
                        <PowerOff
                          className="h-3.5 w-3.5 shrink-0 text-[#F43F5E]"
                          aria-hidden="true"
                        />
                        <span>Cut Power (Load-Shedding)</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                        Simulate a power cut mid-prompt
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={powerCut}
                      aria-label="Cut Power (Load-Shedding)"
                      onClick={handleTogglePowerCut}
                      className={cn(
                        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
                        powerCut
                          ? "border-[#F43F5E] bg-[#F43F5E]"
                          : "border-[#3F3F46] bg-[#18181B]"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-5 w-5 rounded-full bg-white transition-transform",
                          powerCut ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>
                </div>

                {/* Live Status Steps */}
                <div className="space-y-2 rounded-xl border border-[#27272A] bg-[#09090B] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                      Failover Telemetry
                    </span>
                    <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                      Escrow TTL: 8.0s
                    </span>
                  </div>
                  {promptPhase === "idle" && (
                    <p className="text-[#A1A1AA]">
                      {powerCut
                        ? "Power cut armed. Run a prompt to see instant failover + refund."
                        : "Node online. Run a $0.002 prompt or flip Cut Power first."}
                    </p>
                  )}
                  {promptPhase === "settled_ok" && (
                    <p className="flex items-center gap-2 font-medium text-[#10B981]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      Settled cleanly on GIKI-RTX4060-Hostel11 in 0.8s ($0.002
                      USDC).
                    </p>
                  )}
                  {promptPhase === "timeout_504" && (
                    <p className="font-mono font-medium text-[#F43F5E]">
                      1/3 • Node A 504 Timeout — heartbeat dropped...
                    </p>
                  )}
                  {promptPhase === "rerouted" && (
                    <p className="font-mono font-medium text-[#F59E0B]">
                      2/3 • Rerouted to Islamabad-RTX4090 in 1.4s — response
                      delivered!
                    </p>
                  )}
                  {promptPhase === "refunded" && (
                    <p className="flex items-center gap-2 font-mono font-medium text-[#10B981]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      3/3 • 8s TTL Expired — $0.002 USDC 100% Refunded to wallet.
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunPrompt}
                className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E84142] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#D63334] active:scale-[0.99]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Run $0.002 Prompt</span>
              </button>
            </>
          )}

          {activeTab === "shares" && (
            <>
              <div className="space-y-4">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    1. Choose Fractional GPU Stake
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {SHARE_AMOUNTS.map((amt) => {
                      const active = shareAmount === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setShareAmount(amt);
                            flashSync();
                          }}
                          className={cn(
                            "min-h-[46px] cursor-pointer rounded-xl border font-mono text-sm font-semibold tabular-nums transition-all active:scale-[0.98]",
                            active
                              ? "border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]"
                              : "border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46]"
                          )}
                        >
                          ${amt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Estimated Monthly Yield Box */}
                <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[#A1A1AA]">
                      Est. Monthly USDC Yield
                    </span>
                    <span className="font-mono text-xl font-bold text-[#10B981] tabular-nums">
                      +${estMonthlyTotalUsdc.toFixed(2)}/mo
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#71717A] tabular-nums">
                    Overnight Leases: ${estMonthlyLeasesUsdc.toFixed(2)} • x402
                    Prompts: ${estMonthlyX402Usdc.toFixed(2)}
                  </p>
                </div>

                {/* Host Safety Card */}
                <div
                  className={cn(
                    "rounded-xl border p-3.5 transition-colors",
                    slashPhase === "healthy"
                      ? "border-[#27272A] bg-[#09090B]"
                      : "border-[#F43F5E]/55 bg-[#F43F5E]/10"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FAFAFA]">
                      {slashPhase === "healthy" ? (
                        <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-[#F43F5E]" />
                      )}
                      <span>Host Reliability Bond</span>
                    </span>
                    <span
                      className={cn(
                        "font-mono text-xs font-semibold tabular-nums",
                        slashPhase === "healthy"
                          ? "text-[#10B981]"
                          : "text-[#F43F5E]"
                      )}
                    >
                      {slashPhase === "healthy"
                        ? "0/3 Failures • 1.0 AVAX Locked"
                        : slashPhase === "failed_3_of_3"
                          ? "3/3 Failures • Slash Ready"
                          : "Slashed • Bond Redistributed"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              {slashPhase === "healthy" && (
                <button
                  type="button"
                  onClick={handleSimulateFailure}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/15 px-4 text-sm font-semibold text-[#FDA4AF] transition-colors hover:bg-[#F43F5E]/25"
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>Simulate 3/3 Host Failure</span>
                </button>
              )}

              {slashPhase === "failed_3_of_3" && (
                <button
                  type="button"
                  onClick={handleExecuteSlash}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F43F5E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#E11D48]"
                >
                  <Gavel className="h-4 w-4" aria-hidden="true" />
                  <span>Slash 1.0 AVAX Bond + Clawback</span>
                </button>
              )}

              {slashPhase === "slashed" && (
                <button
                  type="button"
                  onClick={handleResetSlash}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#18181B] px-4 text-sm font-medium text-[#FAFAFA] transition-colors hover:border-[#3F3F46]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset Host Bond State</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* RIGHT PANE: Live "Synced" Contract / Ledger Window */}
        <div className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#27272A] bg-[#09090B] lg:col-span-6">
          {/* Window Chrome Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#27272A] px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3F3F46]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#3F3F46]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#3F3F46]" />
              </div>
              <span className="truncate font-mono text-xs text-[#A1A1AA]">
                {activeFilename}
              </span>
            </div>

            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-colors",
                isUpdating
                  ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]"
                  : "border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  isUpdating ? "bg-[#F59E0B]" : "animate-pulse bg-[#10B981]"
                )}
              />
              <span>{isUpdating ? "Updating..." : "Synced • Fuji"}</span>
            </span>
          </div>

          {/* Syntax-Highlighted Live Ledger Body */}
          <div className="flex-1 overflow-x-auto p-4 font-mono text-xs leading-relaxed sm:p-5 sm:text-[13px]">
            {activeTab === "lease" && (
              <div className="space-y-1.5 tabular-nums">
                <div className="text-[#71717A]">
                  {`// Live Avalanche C-Chain escrow state`}
                </div>
                <div>
                  <span className="text-[#A1A1AA]">const </span>
                  <span className="text-[#FAFAFA]">leaseEscrow</span>
                  <span className="text-[#71717A]"> = {"{"}</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">gpu: </span>
                  <span className="text-[#FAFAFA]">
                    &quot;{selectedGpu.label} ({selectedGpu.vram})&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">node: </span>
                  <span className="text-[#A1A1AA]">
                    &quot;{selectedGpu.nodeName}&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">hours: </span>
                  <span className="text-[#F59E0B]">{hours}</span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">escrowUsdc: </span>
                  <span className="font-semibold text-[#FAFAFA]">
                    &quot;${escrowUsdc.toFixed(2)} USDC&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">host70Pct: </span>
                  <span className="text-[#FAFAFA]">
                    &quot;+${host70.toFixed(2)}&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">shareholders25Pct: </span>
                  <span className="font-semibold text-[#10B981]">
                    &quot;+${holders25.toFixed(2)}&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">treasury5Pct: </span>
                  <span className="text-[#F59E0B]">
                    &quot;+${treasury5.toFixed(2)}&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">vsCloudSaved: </span>
                  <span className="font-semibold text-[#10B981]">
                    &quot;${savingsUsdc.toFixed(2)} ({savePct}% cheaper)&quot;
                  </span>
                </div>
                <div className="text-[#71717A]">{"};"}</div>
              </div>
            )}

            {activeTab === "power" && (
              <div className="space-y-1.5 tabular-nums">
                <div className="text-[#71717A]">
                  {`// Live HTTP 402 escrow + failover receipt`}
                </div>
                <div>
                  <span className="text-[#A1A1AA]">const </span>
                  <span className="text-[#FAFAFA]">guardReceipt</span>
                  <span className="text-[#71717A]"> = {"{"}</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">primaryNode: </span>
                  <span className="text-[#FAFAFA]">
                    &quot;GIKI-RTX4060-Hostel11&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">gridPower: </span>
                  <span
                    className={cn(
                      "font-semibold",
                      powerCut ? "text-[#F43F5E]" : "text-[#10B981]"
                    )}
                  >
                    &quot;{powerCut ? "OUTAGE_SIMULATED" : "ONLINE"}&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">escrowLocked: </span>
                  <span className="text-[#F59E0B]">
                    &quot;$0.002 USDC (8s TTL)&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">failoverNode: </span>
                  <span className="text-[#FAFAFA]">
                    {promptPhase === "rerouted" || promptPhase === "refunded"
                      ? '"Islamabad-RTX4090 (1.4s)"'
                      : "null"}
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">refundStatus: </span>
                  <span
                    className={cn(
                      "font-semibold",
                      promptPhase === "refunded" || promptPhase === "settled_ok"
                        ? "text-[#10B981]"
                        : promptPhase === "timeout_504"
                          ? "text-[#F43F5E]"
                          : "text-[#F59E0B]"
                    )}
                  >
                    &quot;
                    {promptPhase === "idle"
                      ? "ARMED_8S_TTL"
                      : promptPhase === "settled_ok"
                        ? "SETTLED_OK_0.8S"
                        : promptPhase === "timeout_504"
                          ? "NODE_A_504_TIMEOUT"
                          : promptPhase === "rerouted"
                            ? "REROUTED_PENDING_REFUND"
                            : "REFUNDED_100_PCT"}
                    &quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">userLossUsdc: </span>
                  <span className="font-semibold text-[#10B981]">
                    &quot;$0.000&quot;
                  </span>
                </div>
                <div className="text-[#71717A]">{"};"}</div>
              </div>
            )}

            {activeTab === "shares" && (
              <div className="space-y-1.5 tabular-nums">
                <div className="text-[#71717A]">
                  {`// Live NodeRevenueToken O(1) dividend & bond ledger`}
                </div>
                <div>
                  <span className="text-[#A1A1AA]">const </span>
                  <span className="text-[#FAFAFA]">shareholderLedger</span>
                  <span className="text-[#71717A]"> = {"{"}</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">stakeUsdc: </span>
                  <span className="font-semibold text-[#FAFAFA]">
                    &quot;${shareAmount.toFixed(2)} USDC&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">estMonthlyYield: </span>
                  <span className="font-semibold text-[#10B981]">
                    &quot;+${estMonthlyTotalUsdc.toFixed(2)} USDC/mo&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">hostFailures: </span>
                  <span
                    className={cn(
                      "font-semibold",
                      slashPhase === "healthy"
                        ? "text-[#10B981]"
                        : "text-[#F43F5E]"
                    )}
                  >
                    &quot;{slashPhase === "healthy" ? "0 / 3" : "3 / 3"}&quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">slashedAvax: </span>
                  <span
                    className={cn(
                      "font-semibold",
                      slashPhase === "slashed"
                        ? "text-[#F43F5E]"
                        : "text-[#A1A1AA]"
                    )}
                  >
                    &quot;
                    {slashPhase === "slashed"
                      ? "1.00 AVAX -> Shareholders"
                      : "0.00 AVAX (1.0 Locked)"}
                    &quot;
                  </span>
                  <span className="text-[#71717A]">,</span>
                </div>
                <div className="pl-4">
                  <span className="text-[#A1A1AA]">unvestedClawback: </span>
                  <span className="font-semibold text-[#10B981]">
                    &quot;
                    {slashPhase === "slashed"
                      ? `+$${unvestedClawbackUsdc.toFixed(2)} USDC Unlocked`
                      : "Milestone Protected"}
                    &quot;
                  </span>
                </div>
                <div className="text-[#71717A]">{"};"}</div>
              </div>
            )}
          </div>

          {/* Right Pane Footer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#27272A] bg-[#111114]/70 px-4 py-3">
            <span className="text-xs text-[#A1A1AA]">
              Ready to run this live on Fuji?
            </span>
            <Link
              href="/app"
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#FAFAFA] transition-colors hover:text-[#E84142]"
            >
              <span>Login Right Now</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#E84142]" />
            </Link>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
