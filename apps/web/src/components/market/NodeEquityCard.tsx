"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Plus,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCompute402 } from "@/context/Compute402Context";
import { formatAvax, formatUsdc } from "@/lib/format";
import type { GpuNode } from "@/lib/types";
import { cn } from "@/lib/utils";

interface NodeEquityCardProps {
  node: GpuNode;
}

export function NodeEquityCard({ node }: NodeEquityCardProps) {
  const {
    wallet,
    activeNodeAction,
    buyShares,
    slashNode,
    clawbackUnvested,
    triggerSimulatedFailure,
  } = useCompute402();

  const position = wallet.positions[node.id];
  const userStakeUsdc = position?.equityUsdc ?? 0;

  const isSlashed = node.status === "slashed";
  const isSlashable =
    !isSlashed && node.consecutiveFailures >= node.maxFailures;
  const isWarning =
    !isSlashed &&
    !isSlashable &&
    (node.isKilled || node.consecutiveFailures > 0);
  const isClawedBack = Boolean(node.clawedBack || node.unvestedUsdc <= 0);

  const milestonePct = Math.max(
    0,
    Math.min(100, (node.milestoneCompleted / Math.max(1, node.milestoneTarget)) * 100)
  );

  const hasShareCap =
    node.maxShares !== undefined &&
    node.sharePriceUsdc !== undefined &&
    node.maxShares > 0 &&
    node.sharePriceUsdc > 0;
  const maxCapUsdc = hasShareCap
    ? (node.maxShares ?? 0) * (node.sharePriceUsdc ?? 0)
    : undefined;
  const remainingSharesUsdc = node.remainingSharesUsdc;
  const isMaxStakeReached =
    remainingSharesUsdc !== undefined && remainingSharesUsdc <= 0.001;
  const buyAmountUsdc =
    remainingSharesUsdc !== undefined && remainingSharesUsdc > 0 && remainingSharesUsdc < 5
      ? Number(remainingSharesUsdc.toFixed(2))
      : 5;

  const isBuyingThis =
    activeNodeAction?.nodeId === node.id && activeNodeAction.action === "buy";
  const isSlashingThis =
    activeNodeAction?.nodeId === node.id && activeNodeAction.action === "slash";
  const isClawingBackThis =
    activeNodeAction?.nodeId === node.id &&
    activeNodeAction.action === "clawback";
  const isTimingOutThis =
    activeNodeAction?.nodeId === node.id &&
    activeNodeAction.action === "timeout";

  const statusBadge = isSlashed
    ? { variant: "danger" as const, label: "Slashed" }
    : isSlashable
      ? { variant: "danger" as const, label: "Slash Ready" }
      : node.isKilled
        ? { variant: "escrow" as const, label: "Power Cut" }
        : node.consecutiveFailures > 0
          ? { variant: "escrow" as const, label: "Degraded" }
          : { variant: "healthy" as const, label: "Online" };

  const slashedBondAmount = node.slashedBondAvax ?? 1.0;

  return (
    <article
      className={cn(
        "flex flex-col justify-between overflow-hidden rounded-2xl border transition-all duration-200",
        isSlashable
          ? "border-[#F43F5E]/80 bg-[#F43F5E]/[0.06]"
          : isSlashed
            ? "border-[#F43F5E]/50 bg-[#111114]"
            : isWarning
              ? "border-[#F59E0B]/50 bg-[#F59E0B]/[0.03]"
              : "border-[#27272A] bg-[#111114] hover:border-[#3F3F46]"
      )}
    >
      {/* Top Progressive-Disclosure State Banner (Act 3 Reveal Only) */}
      {isSlashable && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex items-center gap-2 border-b border-[#F43F5E]/40 bg-[#F43F5E]/15 px-4 py-2 text-xs font-semibold text-[#F43F5E]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>3/3 Failures — Slash Bond Unlocked</span>
        </motion.div>
      )}

      {isSlashed && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className={cn(
            "flex items-center gap-2 border-b px-4 py-2 text-xs font-semibold",
            isClawedBack
              ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
              : "border-[#F43F5E]/35 bg-[#F43F5E]/10 text-[#F43F5E]"
          )}
        >
          {isClawedBack ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Recovered &amp; Closed</span>
            </>
          ) : (
            <>
              <Flame className="h-3.5 w-3.5 shrink-0" />
              <span>Bond Slashed • Clawback Ready</span>
            </>
          )}
        </motion.div>
      )}

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-4">
          {/* Card Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold tracking-tight text-[#FAFAFA]">
                {node.name}
              </h3>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                {node.location} • {node.gpuModel}
              </p>
            </div>
            <Badge variant={statusBadge.variant} dot>
              {statusBadge.label}
            </Badge>
          </div>

          {/* Dual-Yield Pricing Pill Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27272A]/80 bg-[#09090B]/90 px-3 py-2 text-[11px]">
            <span className="font-mono font-semibold text-[#10B981] tabular">
              Lease ${node.hourlyRateUsdc.toFixed(2)}/hr
            </span>
            <span className="text-[#3F3F46]">•</span>
            <span className="font-mono text-[#A1A1AA] tabular">
              x402 ${node.pricePerPromptUsdc.toFixed(3)}/prompt
            </span>
            <span className="rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#10B981]">
              Dual-Yield
            </span>
          </div>

          {/* 3-Column Scannable Core Stats */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#27272A]/80 bg-[#09090B] p-3">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Dual APY
              </p>
              <p
                className={cn(
                  "mt-1 font-mono text-sm font-semibold tabular",
                  isSlashed ? "text-[#A1A1AA]" : "text-[#10B981]"
                )}
              >
                {isSlashed ? "0.0%" : `${node.apyPct.toFixed(1)}%`}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Uptime
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#FAFAFA] tabular">
                {node.uptimePct.toFixed(1)}%
              </p>
            </div>

            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                AVAX Bond
              </p>
              {isSlashed ? (
                <p className="mt-1 font-mono text-sm font-semibold text-[#F43F5E] line-through tabular">
                  Slashed
                </p>
              ) : (
                <p className="mt-1 font-mono text-sm font-semibold text-[#FAFAFA] tabular">
                  {formatAvax(node.lockedBondAvax, 2)}
                </p>
              )}
            </div>
          </div>

          {/* Revenue-Milestone Vesting Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#A1A1AA]">
                Milestone Vesting
              </span>
              <span className="font-mono text-[11px] text-[#FAFAFA] tabular">
                {Math.round(milestonePct)}% unlocked (+25%/epoch)
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#18181B]">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  isSlashed ? "bg-[#F43F5E]" : "bg-[#10B981]"
                )}
                style={{ width: `${milestonePct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#A1A1AA] tabular-nums">
              <span>
                {isClawedBack
                  ? "$0.00 — clawed back"
                  : `$${node.unvestedUsdc.toFixed(2)} unvested investor protection`}
              </span>
              {maxCapUsdc !== undefined && remainingSharesUsdc !== undefined && (
                <span
                  className={cn(
                    "font-mono text-[10px]",
                    isMaxStakeReached ? "text-[#F59E0B]" : "text-[#71717A]"
                  )}
                >
                  {isMaxStakeReached
                    ? `Max cap ($${maxCapUsdc.toFixed(0)}) reached`
                    : `$${remainingSharesUsdc.toFixed(2)} / $${maxCapUsdc.toFixed(0)} left`}
                </span>
              )}
            </div>
          </div>

          {/* Slash Guard & Your Position Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#27272A]/80 pt-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A1A1AA] tabular">
                <span className="flex items-center gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((idx) => (
                    <span
                      key={idx}
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        idx < node.consecutiveFailures
                          ? isSlashable || isSlashed
                            ? "bg-[#F43F5E]"
                            : "bg-[#F59E0B]"
                          : "bg-[#27272A]"
                      )}
                    />
                  ))}
                </span>
                <span>
                  Slash Guard: {node.consecutiveFailures}/{node.maxFailures}
                </span>
              </span>

              {/* Act 3 Stage Helper: ONLY when node is killed and < 3 failures */}
              {node.isKilled &&
                !isSlashed &&
                node.consecutiveFailures < node.maxFailures && (
                  <button
                    type="button"
                    disabled={isTimingOutThis}
                    onClick={() => void triggerSimulatedFailure(node.id)}
                    className="inline-flex items-center rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#F59E0B] transition-colors hover:bg-[#F59E0B]/20 disabled:opacity-50 cursor-pointer"
                    title="Simulate another missed prompt timeout"
                  >
                    + Timeout
                  </button>
                )}
            </div>

            <span className="font-mono text-[11px] text-[#A1A1AA] tabular">
              {userStakeUsdc > 0
                ? `Your Stake: ${formatUsdc(userStakeUsdc, 2)}`
                : "No stake yet"}
            </span>
          </div>
        </div>

        {/* Adaptive Action Footer (Option A — Progressive Disclosure) */}
        <div className="space-y-2 pt-1">
          {!isSlashed && !isSlashable && isMaxStakeReached && (
            <Button
              variant="secondary"
              size="md"
              onClick={() =>
                toast.error("Maximum stake already bought", {
                  description: `All $${(maxCapUsdc ?? 10).toFixed(2)} of shares for ${node.name} are filled (unvested protection cap reached).`,
                })
              }
              className="min-h-[44px] w-full rounded-xl border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
            >
              Max Stake Reached (${(maxCapUsdc ?? 10).toFixed(0)} Cap)
            </Button>
          )}

          {!isSlashed && !isSlashable && !isMaxStakeReached && (
            <Button
              variant="secondary"
              size="md"
              loading={isBuyingThis}
              onClick={() => void buyShares(node.id, buyAmountUsdc)}
              className="min-h-[44px] w-full rounded-xl border-[#3F3F46] bg-[#18181B] text-[#FAFAFA] hover:bg-[#27272A]"
            >
              <Plus className="h-4 w-4" />
              {buyAmountUsdc < 5
                ? `Buy Remaining ($${buyAmountUsdc.toFixed(2)})`
                : "Buy Shares ($5)"}
            </Button>
          )}

          {isSlashable && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Button
                variant="danger"
                size="md"
                loading={isSlashingThis}
                onClick={() => void slashNode(node.id)}
                className="min-h-[44px] w-full rounded-xl border-[#F43F5E] bg-[#F43F5E] font-medium text-white hover:border-[#E11D48] hover:bg-[#E11D48]"
              >
                <Flame className="h-4 w-4" />
                Slash {formatAvax(node.lockedBondAvax, 1)} Bond
              </Button>
            </motion.div>
          )}

          {isSlashed && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-2"
            >
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-[#10B981]/25 bg-[#10B981]/[0.07] px-3 py-1.5 text-[11px] font-medium text-[#10B981] tabular">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {formatAvax(slashedBondAmount, 1)} routed to shareholders
                </span>
              </div>

              {!isClawedBack ? (
                <Button
                  variant="outline"
                  size="md"
                  loading={isClawingBackThis}
                  onClick={() => void clawbackUnvested(node.id)}
                  className="min-h-[44px] w-full rounded-xl border-[#F59E0B]/50 bg-[#F59E0B]/12 font-medium text-[#F59E0B] hover:border-[#F59E0B] hover:bg-[#F59E0B]/20"
                >
                  <RotateCcw className="h-4 w-4" />
                  Clawback Unvested Capital
                </Button>
              ) : (
                <div className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] text-xs font-medium text-[#10B981]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Unvested Funds Recovered</span>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </article>
  );
}
