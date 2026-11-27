"use client";

import * as React from "react";
import { useCompute402 } from "@/context/Compute402Context";
import { formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ProtocolStatsRibbon() {
  const { nodes, stats } = useCompute402();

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
    <footer className="border-t border-[#27272A]/70 bg-[#09090B] px-6 py-2.5">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs">
        {/* Network Status */}
        <div className="inline-flex items-center gap-2 text-[#A1A1AA]">
          <span
            className="h-1.5 w-1.5 rounded-full bg-[#10B981]"
            aria-hidden="true"
          />
          <span>Avalanche Fuji (43113)</span>
        </div>

        {/* Live Protocol Metrics */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[#71717A]">
          <div className="inline-flex items-center gap-1.5">
            <span>Fuji Txs:</span>
            <span className="font-mono font-medium text-[#FAFAFA] tabular">
              {stats.totalFujiTxs.toLocaleString("en-US")}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span>5% Treasury:</span>
            <span className="font-mono font-medium text-[#FAFAFA] tabular">
              {formatUsdc(stats.protocolTreasuryUsdc, 4)}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span>Active GPUs:</span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 font-mono font-medium tabular",
                gpuToneClass
              )}
            >
              <span
                className={cn("h-1.5 w-1.5 rounded-full", gpuDotClass)}
                aria-hidden="true"
              />
              {healthyNodes} / {totalNodes} Online
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
