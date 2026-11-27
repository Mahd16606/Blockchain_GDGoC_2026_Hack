"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Cpu, Server, TrendingUp } from "lucide-react";
import { PlaygroundView } from "@/components/playground/PlaygroundView";
import { ProtocolStatsRibbon } from "@/components/shell/ProtocolStatsRibbon";
import { TopNav } from "@/components/shell/TopNav";
import { Card } from "@/components/ui/card";
import { useCompute402 } from "@/context/Compute402Context";
import { formatUsdc } from "@/lib/format";

function MarketPlaceholder() {
  const { nodes, wallet } = useCompute402();

  return (
    <div className="mx-auto flex min-h-[calc(100vh-11rem)] w-full max-w-lg items-center justify-center">
      <Card padding="lg" className="w-full space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#FAFAFA]">
                GPU Micro-Equity Market
              </h2>
              <p className="text-xs text-[#71717A]">
                Co-own active Pakistani GPUs · Coming in Step 5
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[#27272A] bg-[#18181B] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA] tabular">
            {nodes.length} GPUs
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-4">
            <span className="text-[11px] font-medium text-[#71717A]">
              Claimable Dividends
            </span>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular">
              {formatUsdc(wallet.claimableDividendsUsdc, 4)}
            </p>
          </div>
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-4">
            <span className="text-[11px] font-medium text-[#71717A]">
              GPU Equity Held
            </span>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#FAFAFA] tabular">
              {formatUsdc(wallet.totalEquityUsdc, 2)}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}

function HostPlaceholder() {
  const { nodes, stats } = useCompute402();

  const onlineNodes = nodes.filter(
    (node) =>
      !node.isKilled && node.status !== "offline" && node.status !== "slashed"
  ).length;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-11rem)] w-full max-w-lg items-center justify-center">
      <Card padding="lg" className="w-full space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E84142]/30 bg-[#E84142]/10 text-[#E84142]">
              <Server className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#FAFAFA]">
                Host a GPU &amp; @compute402/sdk
              </h2>
              <p className="text-xs text-[#71717A]">
                Node onboarding &amp; SDK telemetry · Coming in Step 6
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27272A] bg-[#18181B] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA] tabular">
            <Cpu className="h-3 w-3 text-[#10B981]" />
            {onlineNodes} / {nodes.length} Active
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-4">
            <span className="text-[11px] font-medium text-[#71717A]">
              Active Telemetry Nodes
            </span>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#FAFAFA] tabular">
              {onlineNodes} / {nodes.length}
            </p>
          </div>
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-4">
            <span className="text-[11px] font-medium text-[#71717A]">
              Avg Settlement
            </span>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#FAFAFA] tabular">
              {stats.avgSettlementMs}ms
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function HomePage() {
  const { activeTab } = useCompute402();

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#FAFAFA]">
      <TopNav />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "playground" && <PlaygroundView />}
            {activeTab === "market" && <MarketPlaceholder />}
            {activeTab === "host" && <HostPlaceholder />}
          </motion.div>
        </AnimatePresence>
      </main>

      <ProtocolStatsRibbon />
    </div>
  );
}
