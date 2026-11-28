"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Loader2,
  Plus,
  Square,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { getSnowtraceTxUrl, shortenHash } from "@/lib/format";
import type { ActiveGpuLease } from "@/lib/types";
import { cn } from "@/lib/utils";

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

interface ActiveLeaseCardProps {
  lease: ActiveGpuLease;
  usdcBalance: number;
  isBusy: boolean;
  onExtendOneHour: () => void;
  onStopAndRefund: () => void;
  onClaimPowerCutRefund: () => void;
}

export function ActiveLeaseCard({
  lease,
  usdcBalance,
  isBusy,
  onExtendOneHour,
  onStopAndRefund,
  onClaimPowerCutRefund,
}: ActiveLeaseCardProps) {
  const [copied, setCopied] = React.useState(false);
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  React.useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isPowerLoss = lease.status === "power_loss";
  const elapsedSec = Math.max(0, Math.floor((nowMs - lease.startedAt) / 1000));
  const remainingSec = Math.max(0, lease.hours * 3600 - elapsedSec);

  const shareholderYieldUsdc = lease.totalLockedUsdc * 0.25;
  const oneHourCostUsdc = lease.pricePerEpochUsdc * 4;
  const canExtend = !isBusy && !isPowerLoss && usdcBalance >= oneHourCostUsdc;

  const unspentEpochs = Math.max(0, lease.totalEpochs - lease.settledEpochs);
  const unspentUsdc = unspentEpochs * lease.pricePerEpochUsdc;

  const handleCopyAccess = async () => {
    try {
      await navigator.clipboard.writeText(lease.sshCommand);
      setCopied(true);
      toast.success("GPU SSH access copied", {
        description: lease.sshCommand,
      });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.info("Copy GPU access manually", {
        description: lease.sshCommand,
      });
    }
  };

  return (
    <div
      className={cn(
        "space-y-5 rounded-2xl border-2 bg-[#111114] p-5 sm:p-6 lg:sticky lg:top-20",
        isPowerLoss ? "border-[#F43F5E]/70" : "border-[#10B981]/60"
      )}
    >
      {/* Top Live Banner */}
      <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span
                className={cn(
                  "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                  isPowerLoss ? "bg-[#F43F5E]" : "bg-[#10B981]"
                )}
              />
              <span
                className={cn(
                  "relative inline-flex h-2.5 w-2.5 rounded-full",
                  isPowerLoss ? "bg-[#F43F5E]" : "bg-[#10B981]"
                )}
              />
            </span>
            <span className={isPowerLoss ? "text-[#F43F5E]" : "text-[#10B981]"}>
              {isPowerLoss ? "POWER CUT DETECTED" : "GPU DEDICATED & RUNNING"}
            </span>
          </div>
          <p className="mt-1 truncate text-base font-semibold text-[#FAFAFA]">
            {lease.gpuModel} • {lease.nodeName}
          </p>
        </div>

        <a
          href={getSnowtraceTxUrl(lease.createTxHash)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 font-mono text-xs font-medium text-[#E84142] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA]"
        >
          <span>{shortenHash(lease.createTxHash)}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Giant Ticking Countdown */}
      <div className="rounded-2xl border border-[#27272A] bg-[#09090B] p-4 text-center sm:p-5">
        <div className="font-mono text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
          Time Remaining in Escrow
        </div>
        <div className="mt-1.5 font-mono text-4xl font-bold tracking-tight text-[#FAFAFA] tabular-nums sm:text-5xl">
          {formatClock(remainingSec)}
        </div>
        <p className="mt-2 text-xs font-semibold text-[#10B981] tabular-nums sm:text-sm">
          Shareholders earning ${shareholderYieldUsdc.toFixed(2)} USDC from this
          lease
        </p>
        <p className="mt-1 font-mono text-[11px] text-[#71717A] tabular-nums">
          Fuji Checkpoints: {lease.settledEpochs}/{lease.totalEpochs} settled •
          Unspent escrow: ${unspentUsdc.toFixed(2)} USDC
        </p>
      </div>

      {/* 1-Click Access Box */}
      <div className="space-y-2">
        <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
          Direct GPU Access
        </div>
        <div className="flex flex-col items-stretch justify-between gap-2.5 rounded-xl border border-[#27272A] bg-[#09090B] p-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs text-[#E4E4E7]">
            {lease.sshCommand}
          </code>
          <button
            type="button"
            onClick={() => void handleCopyAccess()}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors",
              copied
                ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                : "border-[#3F3F46] bg-[#18181B] text-[#FAFAFA] hover:bg-[#27272A]"
            )}
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy Access</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Power-Loss Alert OR Two Giant Action Buttons */}
      {isPowerLoss ? (
        <div className="space-y-3 rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/10 p-4">
          <div className="flex items-start gap-2.5 text-xs text-[#FDA4AF] sm:text-sm">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#F43F5E]"
              aria-hidden="true"
            />
            <span>
              Host power dropped.{" "}
              <strong className="font-mono text-[#FAFAFA] tabular-nums">
                ${unspentUsdc.toFixed(2)} USDC
              </strong>{" "}
              in unused escrow is protected for 100% refund.
            </span>
          </div>
          <button
            type="button"
            disabled={isBusy || lease.refundSecondsLeft > 0}
            onClick={onClaimPowerCutRefund}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F43F5E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#E11D48] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="tabular-nums">
              {lease.refundSecondsLeft > 0
                ? `Grace Window (${lease.refundSecondsLeft}s)...`
                : `Claim $${unspentUsdc.toFixed(2)} Refund Now`}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!canExtend}
            onClick={onExtendOneHour}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#3F3F46] bg-[#18181B] px-4 text-sm font-medium text-[#FAFAFA] transition-colors hover:bg-[#27272A] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>+1 Hr Extend</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onStopAndRefund}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/15 px-4 text-sm font-semibold text-[#FDA4AF] transition-colors hover:bg-[#F43F5E]/25 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Square className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Stop &amp; Refund Unused</span>
          </button>
        </div>
      )}
    </div>
  );
}
