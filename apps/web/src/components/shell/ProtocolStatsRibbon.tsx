"use client";

import * as React from "react";
import { useCompute402 } from "@/context/Compute402Context";
import { formatAvax, formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";

function useIncrementPulse(value: number, durationMs = 500): boolean {
  const prevRef = React.useRef<number>(value);
  const [pulsing, setPulsing] = React.useState(false);

  React.useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = value;
    if (value <= prev) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const rafId = requestAnimationFrame(() => {
      setPulsing(true);
      timer = setTimeout(() => setPulsing(false), durationMs);
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (timer) clearTimeout(timer);
    };
  }, [value, durationMs]);

  return pulsing;
}

export function ProtocolStatsRibbon() {
  const { nodes, stats } = useCompute402();

  const protocolUsdc = stats.protocolRevenueUsdc ?? stats.protocolTreasuryUsdc;
  const protocolAvax = stats.protocolRevenueAvax ?? 0;

  const txPulsing = useIncrementPulse(stats.totalFujiTxs, 500);
  const treasuryPulsing = useIncrementPulse(protocolUsdc + protocolAvax, 500);

  const totalNodes = nodes.length;
  const healthyNodes = nodes.filter(
    (node) =>
      !node.isKilled && node.status !== "offline" && node.status !== "slashed"
  ).length;
  const hasSlashed = nodes.some((node) => node.status === "slashed");

  const gpuToneClass =
    hasSlashed || healthyNodes === 0
      ? "text-[#F43F5E]"
      : healthyNodes < totalNodes
        ? "text-[#F59E0B]"
        : "text-[#10B981]";

  const gpuDotClass =
    hasSlashed || healthyNodes === 0
      ? "bg-[#F43F5E]"
      : healthyNodes < totalNodes
        ? "bg-[#F59E0B]"
        : "bg-[#10B981]";

  return (
    <footer className="border-t border-[#27272A]/70 bg-[#09090B] px-4 py-3 sm:px-6 sm:py-2.5">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-2.5 text-xs sm:flex sm:items-center sm:justify-between sm:gap-6">
        {/* Network Status */}
        <div className="inline-flex min-w-0 items-center gap-2 text-[#A1A1AA]">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
            aria-hidden="true"
          />
          <span className="truncate">Fuji (43113)</span>
        </div>

        {/* Fuji Txs */}
        <div className="inline-flex min-w-0 items-center gap-1.5 text-[#A1A1AA] sm:ml-auto">
          <span className="shrink-0">Fuji Txs:</span>
          <span
            className={cn(
              "truncate rounded px-1 font-mono font-medium transition-colors duration-300 tabular-nums",
              txPulsing ? "bg-[#10B981]/15 text-[#10B981]" : "text-[#FAFAFA]"
            )}
          >
            {stats.totalFujiTxs.toLocaleString("en-US")}
          </span>
        </div>

        {/* Protocol Fees */}
        <div
          className="inline-flex min-w-0 items-center gap-1.5 text-[#A1A1AA]"
          title="5% inference clearing · 2% GPU IPO · 10% bond slash"
        >
          <span className="shrink-0">Fees:</span>
          <span
            className={cn(
              "truncate rounded px-1 font-mono font-medium transition-colors duration-300 tabular-nums",
              treasuryPulsing
                ? "bg-[#10B981]/15 text-[#10B981]"
                : "text-[#FAFAFA]"
            )}
          >
            {formatUsdc(protocolUsdc, 4)}
            {protocolAvax > 0 ? ` · +${formatAvax(protocolAvax, 3)}` : ""}
          </span>
        </div>

        {/* Active GPUs */}
        <div className="inline-flex min-w-0 items-center gap-1.5 text-[#A1A1AA]">
          <span className="shrink-0">GPUs:</span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 truncate font-mono font-medium tabular-nums",
              gpuToneClass
            )}
          >
            <span
              className={cn("h-1.5 w-1.5 shrink-0 rounded-full", gpuDotClass)}
              aria-hidden="true"
            />
            {healthyNodes}/{totalNodes} Online
          </span>
        </div>
      </div>
    </footer>
  );
}
