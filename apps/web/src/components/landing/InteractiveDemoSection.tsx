"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Cpu,
  Gavel,
  Play,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

type DemoTabId = "lease" | "x402" | "shares";

const DEMO_TABS: {
  id: DemoTabId;
  label: string;
}[] = [
  {
    id: "lease",
    label: "1. Hourly GPU Lease",
  },
  {
    id: "x402",
    label: "2. Instant AI & Refund Guard",
  },
  {
    id: "shares",
    label: "3. $5 Shares & Slash Safety",
  },
];

function HourlyLeaseDemo() {
  const [phase, setPhase] = React.useState<"idle" | "running" | "settled">(
    "idle"
  );
  const [progress, setProgress] = React.useState(0);
  const rafRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const runLeaseSimulation = React.useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setPhase("running");
    setProgress(0);

    const duration = 700;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(eased);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPhase("settled");
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const resetSimulation = React.useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setPhase("idle");
    setProgress(0);
  }, []);

  const hoursCompleted = progress * 8;
  const totalEscrow = progress * 2.0;
  const hostShare = progress * 1.4;
  const holderShare = progress * 0.5;
  const treasuryShare = progress * 0.1;

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
      {/* Left: Live Node Lease Card */}
      <div className="flex flex-col justify-between rounded-xl border border-[#27272A] bg-[#09090B]/90 p-4 sm:p-5 lg:col-span-5">
        <div>
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#FAFAFA]">
              <Server
                className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
                aria-hidden="true"
              />
              <span>Islamabad-RTX4090</span>
            </span>
            <span className="rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#10B981] tabular-nums">
              Save 72% vs Cloud
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="font-mono text-2xl font-semibold tracking-tight text-[#FAFAFA] tabular-nums sm:text-3xl">
              $0.25
            </span>
            <span className="text-xs font-medium text-[#A1A1AA]">/hr USDC</span>
            <span className="font-mono text-xs text-[#71717A] line-through tabular-nums">
              $0.89/hr Cloud
            </span>
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-[#A1A1AA]">
            Dedicated 24GB VRAM for overnight fine-tuning or training. Funds sit
            in on-chain escrow and stream per verified hour.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[#27272A] bg-[#111114] px-3 py-2">
              <div className="text-[11px] text-[#71717A]">Overnight Block</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#FAFAFA] tabular-nums sm:text-sm">
                8 Hours • $2.00
              </div>
            </div>
            <div className="rounded-lg border border-[#27272A] bg-[#111114] px-3 py-2">
              <div className="text-[11px] text-[#71717A]">Lease Status</div>
              <div
                className={cn(
                  "mt-0.5 font-mono text-xs font-semibold tabular-nums sm:text-sm",
                  phase === "settled"
                    ? "text-[#10B981]"
                    : phase === "running"
                      ? "text-[#F59E0B]"
                      : "text-[#A1A1AA]"
                )}
              >
                {phase === "settled"
                  ? "8/8 hrs Settled"
                  : phase === "running"
                    ? `${hoursCompleted.toFixed(1)}/8 hrs Live`
                    : "Ready to Lease"}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={runLeaseSimulation}
            className="inline-flex min-h-[44px] w-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E84142] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto sm:text-sm"
          >
            <Play
              className="h-3.5 w-3.5 shrink-0 fill-current"
              aria-hidden="true"
            />
            <span>
              {phase === "settled"
                ? "Replay 8-Hr Lease ($2.00)"
                : "Simulate 8-Hr Lease ($2.00)"}
            </span>
          </button>

          {phase !== "idle" && (
            <button
              type="button"
              onClick={resetSimulation}
              aria-label="Reset lease simulation"
              className="inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#111114] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA] sm:w-11 sm:px-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Reset Simulation</span>
            </button>
          )}
        </div>
      </div>

      {/* Right: Live Revenue Split Visualizer */}
      <div className="flex flex-col justify-between rounded-xl border border-[#27272A] bg-[#09090B]/90 p-4 sm:p-5 lg:col-span-7">
        <div>
          <div className="flex flex-col items-start justify-between gap-1.5 sm:flex-row sm:items-center sm:gap-2">
            <h3 className="text-sm font-semibold text-[#FAFAFA]">
              Automatic On-Chain Split Visualizer
            </h3>
            <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
              Escrow Settled:{" "}
              <strong className="text-[#FAFAFA]">
                ${totalEscrow.toFixed(2)}
              </strong>{" "}
              / $2.00 USDC
            </span>
          </div>

          {/* Animated 3-part bar */}
          <div
            className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#18181B]"
            role="img"
            aria-label="70% GPU Host, 25% GPU Shareholders, 5% Protocol Treasury"
          >
            <div
              className="h-full bg-[#FAFAFA] transition-[width] duration-75"
              style={{ width: `${progress * 70}%` }}
            />
            <div
              className="h-full bg-[#10B981] transition-[width] duration-75"
              style={{ width: `${progress * 25}%` }}
            />
            <div
              className="h-full bg-[#F59E0B] transition-[width] duration-75"
              style={{ width: `${progress * 5}%` }}
            />
          </div>

          {/* 3 Split Rows */}
          <div className="mt-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#27272A]/80 bg-[#111114] px-3.5 py-3 sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#FAFAFA] sm:mt-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#FAFAFA]">
                    70% → GPU Host
                  </div>
                  <div className="text-xs text-[#71717A]">
                    Escrow released per verified hour
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-[#FAFAFA] tabular-nums sm:text-base">
                +${hostShare.toFixed(2)}
              </span>
            </div>

            <div
              className={cn(
                "flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors sm:items-center",
                phase === "settled"
                  ? "border-[#10B981]/45 bg-[#10B981]/8"
                  : "border-[#27272A]/80 bg-[#111114]"
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#10B981] sm:mt-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-[#FAFAFA] sm:gap-2">
                    <span>25% → GPU Shareholders</span>
                    <span className="rounded-md border border-[#10B981]/30 bg-[#10B981]/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#10B981] tabular-nums">
                      250× more than 1 prompt
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#A1A1AA]">
                    Streams live USDC dividends to GPU token holders
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-[#10B981] tabular-nums sm:text-base">
                +${holderShare.toFixed(2)}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#27272A]/80 bg-[#111114] px-3.5 py-3 sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#F59E0B] sm:mt-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#FAFAFA]">
                    5% → Protocol Treasury
                  </div>
                  <div className="text-xs text-[#71717A]">
                    On-chain clearing fee sustaining the network
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-[#F59E0B] tabular-nums sm:text-base">
                +${treasuryShare.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#71717A]">
          {phase === "settled"
            ? "Settled! One overnight RTX 4090 lease pays shareholders $0.50 USDC—equal to 250 chat prompts in a single job."
            : "Click Simulate to watch a single $2.00 overnight lease distribute real USDC yield across all 3 participants."}
        </p>
      </div>
    </div>
  );
}

function X402FailoverDemo() {
  const [step, setStep] = React.useState<0 | 1 | 2 | 3>(0);
  const timersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = React.useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  React.useEffect(() => clearTimers, [clearTimers]);

  const togglePowerCut = React.useCallback(() => {
    clearTimers();
    if (step > 0) {
      setStep(0);
      return;
    }

    setStep(1);
    timersRef.current.push(
      setTimeout(() => setStep(2), 450),
      setTimeout(() => setStep(3), 1100)
    );
  }, [clearTimers, step]);

  const isCut = step > 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
      {/* Left: Prompt Request & Power Cut Toggle */}
      <div className="flex flex-col justify-between rounded-xl border border-[#27272A] bg-[#09090B]/90 p-4 sm:p-5 lg:col-span-5">
        <div>
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#FAFAFA]">
              <Zap
                className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]"
                aria-hidden="true"
              />
              <span>Instant AI Prompts</span>
            </span>
            <span className="rounded-full border border-[#27272A] bg-[#111114] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#10B981] tabular-nums">
              $0.002 USDC / prompt
            </span>
          </div>

          <div className="mt-4 rounded-xl border border-[#27272A] bg-[#111114] p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#71717A]">
              Active Node Between Hourly Leases
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#FAFAFA] sm:text-sm">
                GIKI-RTX4060-Hostel11
              </span>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 font-mono text-[11px] font-medium",
                  isCut
                    ? "bg-[#F43F5E]/15 text-[#F43F5E]"
                    : "bg-[#10B981]/15 text-[#10B981]"
                )}
              >
                {isCut ? "Power Cut" : "Online"}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">
              Idle capacity runs instant pay-per-prompt AI protected by an
              8-second smart-contract refund lock.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={togglePowerCut}
          className={cn(
            "mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:text-sm",
            isCut
              ? "border border-[#27272A] bg-[#18181B] text-[#FAFAFA] hover:border-[#3F3F46]"
              : "bg-[#F59E0B] text-[#09090B] hover:bg-[#D97706]"
          )}
        >
          {isCut ? (
            <>
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Restore Grid Power</span>
            </>
          ) : (
            <>
              <PowerOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Simulate Power Cut</span>
            </>
          )}
        </button>
      </div>

      {/* Right: 2-Step Failover & Auto-Refund Timeline */}
      <div className="flex flex-col justify-between rounded-xl border border-[#27272A] bg-[#09090B]/90 p-4 sm:p-5 lg:col-span-7">
        <div>
          <div className="flex flex-col items-start justify-between gap-1.5 sm:flex-row sm:items-center sm:gap-2">
            <h3 className="text-sm font-semibold text-[#FAFAFA]">
              Automatic Load-Shedding Protection
            </h3>
            <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
              {step === 3
                ? "Recovered in 1.4s • $0.002 Refunded"
                : step === 2
                  ? "Rerouting via SERAC SDK..."
                  : step === 1
                    ? "Heartbeat lost on Node A..."
                    : "Standby — 8s Escrow Active"}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {/* Event 1 */}
            <div
              className={cn(
                "flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-all duration-200 sm:items-center",
                step >= 1
                  ? "border-[#F43F5E]/45 bg-[#F43F5E]/10"
                  : "border-[#27272A]/80 bg-[#111114]"
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-semibold sm:mt-0",
                    step >= 1
                      ? "border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#F43F5E]"
                      : "border-[#27272A] bg-[#18181B] text-[#71717A]"
                  )}
                >
                  1
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#FAFAFA]">
                    Node A drops during load-shedding
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    GIKI-RTX4060-Hostel11 loses power mid-inference
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-[#F43F5E] tabular-nums">
                {step >= 1 ? "0.0s" : "—"}
              </span>
            </div>

            {/* Event 2 */}
            <div
              className={cn(
                "flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-all duration-200 sm:items-center",
                step >= 2
                  ? "border-[#F59E0B]/45 bg-[#F59E0B]/10"
                  : "border-[#27272A]/80 bg-[#111114]"
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border sm:mt-0",
                    step >= 2
                      ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]"
                      : "border-[#27272A] bg-[#18181B] text-[#71717A]"
                  )}
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", step === 2 && "animate-spin")}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#FAFAFA]">
                    Auto-reroutes to Node B in 1.4s
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    Prompt completes on a backup GPU with zero user retry
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-[#F59E0B] tabular-nums">
                {step >= 2 ? "1.4s" : "—"}
              </span>
            </div>

            {/* Event 3 */}
            <div
              className={cn(
                "flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-all duration-200 sm:items-center",
                step >= 3
                  ? "border-[#10B981]/45 bg-[#10B981]/10"
                  : "border-[#27272A]/80 bg-[#111114]"
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border sm:mt-0",
                    step >= 3
                      ? "border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]"
                      : "border-[#27272A] bg-[#18181B] text-[#71717A]"
                  )}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#FAFAFA]">
                    8s Escrow auto-refunds 100% USDC
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    Failed Node A payment unlocks straight back to your wallet
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-[#10B981] tabular-nums">
                {step >= 3 ? "+$0.002" : "—"}
              </span>
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#71717A]">
          {step === 3
            ? "Protected! Even if a campus hostel loses power, users never lose a cent or wait on broken nodes."
            : "Tap Simulate Power Cut to watch automatic failover and smart-contract escrow refunding."}
        </p>
      </div>
    </div>
  );
}

function SharesSlashingDemo() {
  const [strikes, setStrikes] = React.useState<0 | 1 | 2 | 3>(0);
  const timersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = React.useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  React.useEffect(() => clearTimers, [clearTimers]);

  const triggerSlash = React.useCallback(() => {
    clearTimers();
    if (strikes === 3) {
      setStrikes(0);
      return;
    }

    setStrikes(1);
    timersRef.current.push(
      setTimeout(() => setStrikes(2), 240),
      setTimeout(() => setStrikes(3), 500)
    );
  }, [clearTimers, strikes]);

  const isSlashed = strikes === 3;

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
      {/* Left: $5 Fractional Stake Card */}
      <div className="flex flex-col justify-between rounded-xl border border-[#27272A] bg-[#09090B]/90 p-4 sm:p-5 lg:col-span-5">
        <div>
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#FAFAFA]">
              <Coins
                className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
                aria-hidden="true"
              />
              <span>NodeRevenueToken Stake</span>
            </span>
            <span className="rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#10B981] tabular-nums">
              From $5 USDC
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[#27272A] bg-[#111114] p-3">
              <div className="text-[11px] text-[#71717A]">Your GPU Stake</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#FAFAFA] tabular-nums sm:text-xl">
                $5.00
              </div>
              <div className="mt-0.5 text-[11px] text-[#A1A1AA]">
                Fractional ERC-20
              </div>
            </div>
            <div className="rounded-lg border border-[#27272A] bg-[#111114] p-3">
              <div className="text-[11px] text-[#71717A]">Real Cash Share</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#10B981] tabular-nums sm:text-xl">
                25%
              </div>
              <div className="mt-0.5 text-[11px] text-[#A1A1AA]">
                Leases + AI USDC
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#A1A1AA]">
            Earn real USDC from every hourly lease and prompt—protected by
            milestone vesting and a slashable{" "}
            <span className="font-mono text-[#FAFAFA] tabular-nums">
              1.0 AVAX
            </span>{" "}
            host bond.
          </p>
        </div>

        <button
          type="button"
          onClick={triggerSlash}
          className={cn(
            "mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:text-sm",
            isSlashed
              ? "border border-[#27272A] bg-[#18181B] text-[#FAFAFA] hover:border-[#3F3F46]"
              : "bg-[#F43F5E] text-white hover:bg-[#E11D48]"
          )}
        >
          {isSlashed ? (
            <>
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset Host Bond State</span>
            </>
          ) : (
            <>
              <Gavel className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Test 3/3 Failure Slash</span>
            </>
          )}
        </button>
      </div>

      {/* Right: Slashing & Clawback Guardrail Visualizer */}
      <div className="flex flex-col justify-between rounded-xl border border-[#27272A] bg-[#09090B]/90 p-4 sm:p-5 lg:col-span-7">
        <div>
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <h3 className="text-sm font-semibold text-[#FAFAFA]">
              On-Chain Bond Slashing &amp; Rug-Pull Guard
            </h3>
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                isSlashed
                  ? "border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#F43F5E]"
                  : "border-[#27272A] bg-[#111114] text-[#A1A1AA]"
              )}
            >
              Failures: {strikes} / 3
            </span>
          </div>

          {/* 3-Strike Meter — cleanly stacked on mobile so 360px never cramps */}
          <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2">
            {[1, 2, 3].map((idx) => {
              const hit = strikes >= idx;
              return (
                <div
                  key={idx}
                  className={cn(
                    "rounded-lg border px-2 py-2 text-center font-mono transition-colors sm:px-3",
                    hit
                      ? "border-[#F43F5E]/50 bg-[#F43F5E]/15 text-[#F43F5E]"
                      : "border-[#27272A] bg-[#111114] text-[#71717A]"
                  )}
                >
                  <div className="text-[11px] font-semibold tabular-nums sm:text-xs">
                    Strike {idx}/3
                  </div>
                  <div className="mt-0.5 text-[10px] sm:text-[11px]">
                    {hit ? "Missed" : "Healthy"}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Outcome Cards */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              className={cn(
                "rounded-xl border p-3.5 transition-colors",
                isSlashed
                  ? "border-[#F43F5E]/45 bg-[#F43F5E]/10"
                  : "border-[#27272A]/80 bg-[#111114]"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FAFAFA]">
                  <ShieldAlert
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isSlashed ? "text-[#F43F5E]" : "text-[#71717A]"
                    )}
                    aria-hidden="true"
                  />
                  Host Bond Slashed
                </span>
                <span
                  className={cn(
                    "font-mono text-xs font-semibold tabular-nums",
                    isSlashed ? "text-[#F43F5E]" : "text-[#71717A]"
                  )}
                >
                  {isSlashed ? "1.0 AVAX → Pool" : "1.0 AVAX Locked"}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                {isSlashed
                  ? "0.90 AVAX routed directly to GPU shareholders + 0.10 AVAX slash bounty."
                  : "Bond stays locked in smart contract while uptime remains healthy."}
              </p>
            </div>

            <div
              className={cn(
                "rounded-xl border p-3.5 transition-colors",
                isSlashed
                  ? "border-[#10B981]/45 bg-[#10B981]/10"
                  : "border-[#27272A]/80 bg-[#111114]"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FAFAFA]">
                  <ShieldCheck
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isSlashed ? "text-[#10B981]" : "text-[#71717A]"
                    )}
                    aria-hidden="true"
                  />
                  Unvested Clawback
                </span>
                <span
                  className={cn(
                    "font-mono text-xs font-semibold tabular-nums",
                    isSlashed ? "text-[#10B981]" : "text-[#71717A]"
                  )}
                >
                  {isSlashed ? "100% Unlocked" : "Milestone Vested"}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                {isSlashed
                  ? "Unvested host capital instantly returned pro-rata to token holders."
                  : "Hosts unlock capital only as they complete real GPU hours."}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#71717A]">
          {isSlashed
            ? "Slashed! Bad hosts cannot rug-pull shareholders—their AVAX bond and unvested funds protect investors automatically."
            : "Tap Test 3/3 Failure Slash to preview how bad hosts lose their AVAX bond to shareholders."}
        </p>
      </div>
    </div>
  );
}

export function InteractiveDemoSection() {
  const [activeTab, setActiveTab] = React.useState<DemoTabId>("lease");

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 sm:px-6"
    >
      <div className="rounded-2xl border border-[#27272A] bg-[#111114]/90 p-4 backdrop-blur-[2px] sm:p-6">
        {/* Header */}
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2
              id="how-it-works-heading"
              className="text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl"
            >
              How SERAC Works
            </h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Click any flow to preview it live
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA]">
            <Cpu
              className="h-3.5 w-3.5 shrink-0 text-[#E84142]"
              aria-hidden="true"
            />
            Interactive Preview
          </span>
        </div>

        {/* 3 Interactive Flow Tabs — stacked full-width pills on phones, 3-col on sm+ */}
        <div
          role="tablist"
          aria-label="SERAC core flows"
          className="mt-5 grid grid-cols-1 gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] p-1.5 sm:grid-cols-3"
        >
          {DEMO_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:text-[13px]",
                  isActive
                    ? "text-[#FAFAFA]"
                    : "text-[#A1A1AA] hover:text-[#FAFAFA]"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="landing-demo-tab"
                    transition={{
                      type: "spring",
                      stiffness: 440,
                      damping: 34,
                    }}
                    className="absolute inset-0 rounded-lg border border-[#3F3F46] bg-[#18181B]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Flow Panel */}
        <div className="mt-4 sm:mt-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {activeTab === "lease" && <HourlyLeaseDemo />}
              {activeTab === "x402" && <X402FailoverDemo />}
              {activeTab === "shares" && <SharesSlashingDemo />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Demo Card Footer Bar */}
        <div className="mt-5 flex flex-col items-stretch justify-between gap-3 border-t border-[#27272A] pt-4 sm:flex-row sm:items-center">
          <div className="inline-flex items-center justify-center gap-2 text-xs text-[#A1A1AA] sm:justify-start">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]"
              aria-hidden="true"
            />
            <span>Every flow runs live on Avalanche Fuji Testnet</span>
          </div>

          <Link
            href="/app"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-xs font-semibold text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:text-[#E84142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto sm:border-0 sm:bg-transparent sm:px-0 sm:text-sm"
          >
            <span>Try It Yourself — Login Right Now</span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-[#E84142]"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
