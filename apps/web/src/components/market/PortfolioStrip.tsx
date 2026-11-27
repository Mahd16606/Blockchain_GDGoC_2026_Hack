"use client";

import * as React from "react";
import { Check, ShieldCheck } from "lucide-react";
import { DividendTicker } from "@/components/market/DividendTicker";
import { Button } from "@/components/ui/button";
import { useCompute402 } from "@/context/Compute402Context";
import { formatUsdc } from "@/lib/format";

export function PortfolioStrip() {
  const { nodes, wallet, loading, lastDividendEvent, claimDividends } =
    useCompute402();

  const activePositionsCount = React.useMemo(
    () =>
      Object.values(wallet.positions).filter((pos) => pos.shares > 0).length,
    [wallet.positions]
  );

  const hasSlashedBondPayout = React.useMemo(
    () => nodes.some((node) => node.status === "slashed"),
    [nodes]
  );

  const canClaim = wallet.claimableDividendsUsdc > 0;

  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:flex-row sm:items-center sm:p-6">
      {/* Left Hero Focal Point */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-[#A1A1AA]">
            Claimable USDC Dividends
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[11px] font-medium text-[#10B981]">
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            </span>
            O(1) Live Stream
          </span>
        </div>

        <div className="flex items-baseline gap-2 pt-1">
          <DividendTicker
            amountUsdc={wallet.claimableDividendsUsdc}
            recentEvent={lastDividendEvent}
          />
          <span className="text-sm font-medium text-[#A1A1AA]">USDC</span>
        </div>
      </div>

      {/* Center Compact Metrics */}
      <div className="flex flex-wrap items-center gap-6 sm:border-l sm:border-[#27272A] sm:pl-6">
        <div>
          <p className="text-[11px] font-medium text-[#A1A1AA]">
            Total GPU Equity
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#FAFAFA] tabular">
            {formatUsdc(wallet.totalEquityUsdc, 2)}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-[#A1A1AA]">
            Active Positions
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#FAFAFA] tabular">
            {activePositionsCount} of {nodes.length}{" "}
            <span className="font-sans text-xs font-normal text-[#A1A1AA]">
              Rigs
            </span>
          </p>
        </div>

        {hasSlashedBondPayout && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-1 text-xs font-medium text-[#10B981]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>AVAX Bond Credited</span>
          </div>
        )}
      </div>

      {/* Right Primary CTA */}
      <div className="shrink-0">
        <Button
          variant="primary"
          size="lg"
          disabled={!canClaim}
          loading={loading.claimDividends}
          onClick={() => void claimDividends()}
          className="h-11 w-full rounded-xl px-5 font-medium sm:w-auto"
        >
          {!canClaim && !loading.claimDividends && (
            <Check className="h-4 w-4" />
          )}
          {canClaim ? "Claim All" : "All Claimed"}
        </Button>
      </div>
    </section>
  );
}
