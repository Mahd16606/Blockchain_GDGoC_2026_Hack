"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { RegisterNodeDialog } from "@/components/host/RegisterNodeDialog";
import { Badge } from "@/components/ui/badge";
import { useCompute402 } from "@/context/Compute402Context";
import { formatAvax, formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";

export function HostTelemetry() {
  const { nodes, steps, escrowCountdown } = useCompute402();

  const hasActiveEscrow = Boolean(
    escrowCountdown?.active || steps.escrow_locked.status === "active"
  );

  const hasDegradedOrOffline = nodes.some(
    (node) =>
      node.isKilled ||
      node.status === "offline" ||
      node.status === "degraded" ||
      node.status === "slashed"
  );

  const totalEarnedUsdc = React.useMemo(
    () => nodes.reduce((sum, node) => sum + node.earnedUsdc, 0),
    [nodes]
  );

  const totalUnvestedUsdc = React.useMemo(
    () => nodes.reduce((sum, node) => sum + node.unvestedUsdc, 0),
    [nodes]
  );

  const totalStakedBondsAvax = React.useMemo(
    () =>
      nodes.reduce(
        (sum, node) =>
          node.status === "slashed" ? sum : sum + node.lockedBondAvax,
        0
      ),
    [nodes]
  );

  const totalCapital = totalEarnedUsdc + totalUnvestedUsdc;
  const vestedPct =
    totalCapital > 0
      ? Math.max(8, Math.min(100, (totalEarnedUsdc / totalCapital) * 100))
      : 100;
  const unvestedPct = Math.max(0, 100 - vestedPct);

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
            Host Console
          </h2>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tabular",
              hasDegradedOrOffline
                ? "border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]"
                : "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
            )}
          >
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span
                className={cn(
                  "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                  hasDegradedOrOffline ? "bg-[#F59E0B]" : "bg-[#10B981]"
                )}
              />
              <span
                className={cn(
                  "relative inline-flex h-1.5 w-1.5 rounded-full",
                  hasDegradedOrOffline ? "bg-[#F59E0B]" : "bg-[#10B981]"
                )}
              />
            </span>
            {hasDegradedOrOffline
              ? "Heartbeat Degraded • 18ms"
              : "Heartbeat Live • 18ms"}
          </span>
        </div>

        <RegisterNodeDialog />
      </div>

      {/* 3-Column Live Metrics Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3.5">
          <p className="text-[11px] font-medium text-[#A1A1AA]">
            Active Escrows
          </p>
          <p
            className={cn(
              "mt-1.5 font-mono text-sm font-semibold tabular",
              hasActiveEscrow ? "text-[#F59E0B]" : "text-[#A1A1AA]"
            )}
          >
            {hasActiveEscrow ? "1 Active ($0.002)" : "0 Active"}
          </p>
        </div>

        <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3.5">
          <p className="text-[11px] font-medium text-[#A1A1AA]">
            Host Earned (70%)
          </p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-[#10B981] tabular">
            {formatUsdc(totalEarnedUsdc, 2)}
          </p>
        </div>

        <div className="rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3.5">
          <p className="text-[11px] font-medium text-[#A1A1AA]">
            Total Staked Bonds
          </p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-[#FAFAFA] tabular">
            {formatAvax(totalStakedBondsAvax, 1)}
          </p>
        </div>
      </div>

      {/* Earned vs. Milestone-Vested Capital Bar */}
      <div className="space-y-3 rounded-xl border border-[#27272A]/80 bg-[#09090B] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#FAFAFA]">
            Capital Vesting Protection
          </span>
          <span className="font-mono text-[11px] text-[#A1A1AA]">
            70% Host • 25% Equity • 5% Fee
          </span>
        </div>

        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#18181B]">
          <div
            className="h-full bg-[#10B981] transition-all duration-300"
            style={{ width: `${vestedPct}%` }}
          />
          {unvestedPct > 0 && (
            <div
              className="h-full bg-[#F59E0B]/85 transition-all duration-300"
              style={{ width: `${unvestedPct}%` }}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="inline-flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full bg-[#10B981]"
              aria-hidden="true"
            />
            <span className="text-[#A1A1AA]">Vested &amp; Earned</span>
            <span className="font-mono font-medium text-[#FAFAFA] tabular">
              {formatUsdc(totalEarnedUsdc, 2)}
            </span>
          </div>

          <div className="inline-flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full bg-[#F59E0B]"
              aria-hidden="true"
            />
            <span className="text-[#A1A1AA]">Milestone-Locked Unvested</span>
            <span className="font-mono font-medium text-[#FAFAFA] tabular">
              {formatUsdc(totalUnvestedUsdc, 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Live GPU Node Heartbeat List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#A1A1AA]">
            Managed GPU Fleet
          </span>
          <span className="font-mono text-[11px] text-[#A1A1AA] tabular">
            {nodes.length} Registered
          </span>
        </div>

        <div className="divide-y divide-[#27272A]/70 overflow-hidden rounded-xl border border-[#27272A]/80 bg-[#09090B]/60">
          {nodes.map((node) => {
            const isSlashed = node.status === "slashed";
            const isKilled = node.isKilled;
            const isDegraded = !isSlashed && !isKilled && node.status === "degraded";
            const isDown = isSlashed || isKilled;

            const statusBadge = isSlashed
              ? { variant: "danger" as const, label: "Slashed" }
              : isKilled
                ? { variant: "danger" as const, label: "Power Cut" }
                : isDegraded
                  ? { variant: "escrow" as const, label: "Degraded" }
                  : { variant: "healthy" as const, label: "Online" };

            return (
              <motion.div
                key={node.id}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                    {!isSlashed && (
                      <span
                        className={cn(
                          "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                          isDown
                            ? "bg-[#F43F5E]"
                            : isDegraded
                              ? "bg-[#F59E0B]"
                              : "bg-[#10B981]"
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "relative inline-flex h-2 w-2 rounded-full",
                        isDown
                          ? "bg-[#F43F5E]"
                          : isDegraded
                            ? "bg-[#F59E0B]"
                            : "bg-[#10B981]"
                      )}
                    />
                  </span>

                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#FAFAFA]">
                      {node.name}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {node.gpuModel} • {node.location}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-[#A1A1AA] tabular">
                    {isSlashed ? "0.0 AVAX" : formatAvax(node.lockedBondAvax, 1)}
                  </span>
                  <span className="hidden font-mono text-[11px] text-[#A1A1AA] tabular sm:inline">
                    {node.uptimePct.toFixed(1)}%
                  </span>
                  <Badge variant={statusBadge.variant}>
                    {statusBadge.label}
                  </Badge>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
