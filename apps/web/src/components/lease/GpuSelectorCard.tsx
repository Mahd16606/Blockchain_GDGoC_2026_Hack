"use client";

import * as React from "react";
import { Check } from "lucide-react";
import type { GpuNode } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface CloudComparison {
  cloudRate: number;
  savePct: number;
  badgeText: string;
}

export function getCloudComparison(node: GpuNode): CloudComparison {
  const model = node.gpuModel.toLowerCase();
  let cloudRate: number;

  if (model.includes("4090")) {
    cloudRate = node.hourlyRateUsdc <= 0.3 ? 0.89 : 1.19;
  } else if (model.includes("a100")) {
    cloudRate = node.hourlyRateUsdc <= 0.7 ? 1.95 : 3.49;
  } else if (model.includes("4060")) {
    cloudRate = 0.72;
  } else {
    cloudRate = Math.round(node.hourlyRateUsdc * 2.85 * 100) / 100;
  }

  const savePct = Math.max(
    1,
    Math.min(95, Math.round((1 - node.hourlyRateUsdc / cloudRate) * 100))
  );

  const badgeText = model.includes("4060")
    ? `Save ${savePct}% vs Cloud`
    : `vs $${cloudRate.toFixed(2)} Cloud • Save ${savePct}%`;

  return { cloudRate, savePct, badgeText };
}

interface GpuSelectorCardProps {
  node: GpuNode;
  isSelected: boolean;
  isActiveLease: boolean;
  onSelect: (nodeId: string) => void;
}

export function GpuSelectorCard({
  node,
  isSelected,
  isActiveLease,
  onSelect,
}: GpuSelectorCardProps) {
  const isOffline =
    node.isKilled || node.status === "offline" || node.status === "slashed";
  const comparison = getCloudComparison(node);

  return (
    <button
      type="button"
      disabled={isOffline}
      onClick={() => {
        if (!isOffline) onSelect(node.id);
      }}
      aria-pressed={isSelected}
      className={cn(
        "w-full rounded-2xl border-2 p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:p-5",
        isOffline
          ? "cursor-not-allowed border-[#27272A] bg-[#111114] opacity-60"
          : isActiveLease
            ? "cursor-pointer border-[#10B981] bg-[#111114]"
            : isSelected
              ? "cursor-pointer border-[#E84142] bg-[#18181B]"
              : "cursor-pointer border-[#27272A] bg-[#111114] hover:border-[#3F3F46]"
      )}
    >
      {/* Row 1: GPU Title + Location/Uptime & Status Pill */}
      <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="text-lg font-semibold tracking-tight text-[#FAFAFA] sm:text-xl">
            {node.gpuModel}{" "}
            <span className="font-mono text-base font-medium text-[#A1A1AA] tabular-nums sm:text-lg">
              • {node.vramGb} GB
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-[#A1A1AA] sm:text-sm">
            {node.name} • {node.location} •{" "}
            <span className="font-mono tabular-nums">
              {node.uptimePct.toFixed(1)}%
            </span>{" "}
            Uptime
          </p>
        </div>

        {/* Clear Status Pill */}
        {isOffline ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#F43F5E]/40 bg-[#F43F5E]/15 px-3 py-1 font-mono text-xs font-semibold text-[#FDA4AF]">
            <span className="h-2 w-2 rounded-full bg-[#F43F5E]" />
            Offline
          </span>
        ) : isActiveLease ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#10B981]/50 bg-[#10B981]/15 px-3 py-1 font-mono text-xs font-semibold text-[#10B981]">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            YOUR ACTIVE GPU
          </span>
        ) : isSelected ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E84142]/50 bg-[#E84142]/15 px-3 py-1 font-mono text-xs font-semibold text-[#FAFAFA]">
            <Check className="h-3.5 w-3.5 text-[#E84142]" aria-hidden="true" />
            Selected
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1 font-mono text-xs font-medium text-[#10B981]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            Available
          </span>
        )}
      </div>

      {/* Row 2: Giant Hourly Price & Cloud Savings Badge */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-[#27272A]/70 pt-3">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-2xl font-bold tracking-tight text-[#FAFAFA] tabular-nums sm:text-3xl">
            ${node.hourlyRateUsdc.toFixed(2)}
          </span>
          <span className="text-xs font-medium text-[#A1A1AA] sm:text-sm">
            /hr USDC
          </span>
        </div>

        <span className="inline-flex items-center rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 font-mono text-xs font-semibold text-[#10B981] tabular-nums">
          {comparison.badgeText}
        </span>
      </div>
    </button>
  );
}
