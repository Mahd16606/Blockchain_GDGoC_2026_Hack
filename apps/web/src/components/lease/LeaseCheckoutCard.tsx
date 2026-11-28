"use client";

import * as React from "react";
import { Loader2, Minus, Plus, ShieldCheck } from "lucide-react";
import { getCloudComparison } from "@/components/lease/GpuSelectorCard";
import type { GpuNode } from "@/lib/types";
import { cn } from "@/lib/utils";

const DURATION_PRESETS: { hours: number; label: string; tag?: string }[] = [
  { hours: 1, label: "1 Hr" },
  { hours: 4, label: "4 Hrs" },
  { hours: 8, label: "8 Hrs", tag: "Overnight" },
  { hours: 24, label: "24 Hrs" },
];

interface LeaseCheckoutCardProps {
  selectedNode: GpuNode | undefined;
  hours: number;
  usdcBalance: number;
  isSubmitting: boolean;
  onChangeHours: (nextHours: number) => void;
  onStartLease: () => void;
}

export function LeaseCheckoutCard({
  selectedNode,
  hours,
  usdcBalance,
  isSubmitting,
  onChangeHours,
  onStartLease,
}: LeaseCheckoutCardProps) {
  const hourlyRate = selectedNode?.hourlyRateUsdc ?? 0.25;
  const totalEscrowUsdc = hourlyRate * hours;
  const hostUsdc = totalEscrowUsdc * 0.7;
  const equityUsdc = totalEscrowUsdc * 0.25;
  const feeUsdc = totalEscrowUsdc * 0.05;

  const comparison = selectedNode
    ? getCloudComparison(selectedNode)
    : { cloudRate: 0.89, savePct: 72, badgeText: "Save 72%" };
  const cloudSavingsUsdc = Math.max(
    0,
    (comparison.cloudRate - hourlyRate) * hours
  );

  const isNodeOffline =
    !selectedNode ||
    selectedNode.isKilled ||
    selectedNode.status === "offline" ||
    selectedNode.status === "slashed";
  const hasInsufficientBalance = usdcBalance < totalEscrowUsdc - 0.0001;
  const shortfallUsdc = Math.max(0, totalEscrowUsdc - usdcBalance);
  const canLaunch = !isSubmitting && !isNodeOffline && !hasInsufficientBalance;

  return (
    <div className="space-y-5 rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:p-6 lg:sticky lg:top-20">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
          Step 2 &amp; 3 — Checkout
        </span>
        <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
          Balance:{" "}
          <strong className="text-[#FAFAFA]">${usdcBalance.toFixed(2)}</strong>
        </span>
      </div>

      {/* Selected Rig Banner */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[#FAFAFA]">
            {selectedNode ? selectedNode.gpuModel : "No GPU Selected"}
          </div>
          <div className="truncate text-xs text-[#71717A]">
            {selectedNode
              ? `${selectedNode.name} • ${selectedNode.vramGb} GB`
              : "Pick an available GPU on the left"}
          </div>
        </div>
        <span className="shrink-0 font-mono text-sm font-semibold text-[#10B981] tabular-nums">
          ${hourlyRate.toFixed(2)}/hr
        </span>
      </div>

      {/* Duration Header + Custom +/- Adjusters */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-sm font-semibold text-[#FAFAFA]">
              Duration
            </span>
            <span className="ml-2 font-mono text-xs text-[#A1A1AA] tabular-nums">
              ({hours} {hours === 1 ? "hour" : "hours"})
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Decrease duration by 1 hour"
              disabled={hours <= 1 || isSubmitting}
              onClick={() => onChangeHours(Math.max(1, hours - 1))}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Increase duration by 1 hour"
              disabled={hours >= 24 || isSubmitting}
              onClick={() => onChangeHours(Math.min(24, hours + 1))}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Big 1-Tap Duration Presets */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {DURATION_PRESETS.map((preset) => {
            const active = hours === preset.hours;
            return (
              <button
                key={preset.hours}
                type="button"
                disabled={isSubmitting}
                onClick={() => onChangeHours(preset.hours)}
                className={cn(
                  "flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-2 font-mono text-base font-semibold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70",
                  active
                    ? "border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]"
                    : "border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46] hover:bg-[#18181B]"
                )}
              >
                <span className="leading-none tabular-nums">
                  {preset.label}
                </span>
                {preset.tag && (
                  <span
                    className={cn(
                      "mt-1 font-sans text-[10px] font-medium leading-none",
                      active ? "text-[#3F3F46]" : "text-[#71717A]"
                    )}
                  >
                    {preset.tag}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Giant Price & Savings Display */}
      <div className="space-y-3 rounded-2xl border border-[#27272A] bg-[#09090B] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
            Escrow Total
          </span>
          <div className="font-mono text-3xl font-bold tracking-tight text-[#FAFAFA] tabular-nums sm:text-4xl">
            ${totalEscrowUsdc.toFixed(2)}{" "}
            <span className="text-base font-semibold text-[#A1A1AA] sm:text-lg">
              USDC
            </span>
          </div>
        </div>

        {/* Crisp Emerald Cloud Savings Pill */}
        <div className="inline-flex w-full items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-2 text-center font-mono text-xs font-semibold text-[#10B981] tabular-nums sm:text-sm">
          You save ${cloudSavingsUsdc.toFixed(2)} vs commercial cloud
        </div>

        {/* Compact 70/25/5 RWA Split Bar */}
        <div className="space-y-2 pt-1">
          <div
            className="flex h-2 w-full overflow-hidden rounded-full bg-[#18181B]"
            role="img"
            aria-label="Revenue split: 70% Host, 25% Equity Shareholders, 5% Protocol Fee"
          >
            <div className="h-full w-[70%] bg-[#FAFAFA]" />
            <div className="h-full w-[25%] bg-[#10B981]" />
            <div className="h-full w-[5%] bg-[#F59E0B]" />
          </div>
          <p className="text-center font-mono text-[11px] leading-relaxed text-[#A1A1AA] tabular-nums">
            70% Host{" "}
            <span className="text-[#FAFAFA]">${hostUsdc.toFixed(2)}</span> • 25%
            Equity{" "}
            <span className="text-[#10B981]">${equityUsdc.toFixed(2)}</span> •
            5% Fee <span className="text-[#F59E0B]">${feeUsdc.toFixed(2)}</span>
          </p>
        </div>
      </div>

      {/* Inline Balance Guard */}
      {hasInsufficientBalance && (
        <p className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-3.5 py-2.5 text-center text-xs font-medium text-[#FDA4AF] tabular-nums">
          Need ${shortfallUsdc.toFixed(2)} more USDC (Wallet: $
          {usdcBalance.toFixed(2)}) — pick fewer hours or claim dividends.
        </p>
      )}

      {/* One Giant Primary Button */}
      <button
        type="button"
        disabled={!canLaunch}
        onClick={onStartLease}
        className="inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#E84142] px-5 text-base font-semibold text-white transition-all hover:bg-[#D63334] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 disabled:cursor-not-allowed disabled:opacity-50 sm:text-lg"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <span>Locking Escrow on Fuji...</span>
          </>
        ) : (
          <span className="tabular-nums">
            Lock ${totalEscrowUsdc.toFixed(2)} Escrow &amp; Start GPU
          </span>
        )}
      </button>

      {/* Quiet Safety Reassurance */}
      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#71717A]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
        <span>Protected by Avalanche Escrow • Stop anytime</span>
      </p>
    </div>
  );
}
