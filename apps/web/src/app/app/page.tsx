"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HostView } from "@/components/host/HostView";
import { LeaseView } from "@/components/lease/LeaseView";
import { MarketView } from "@/components/market/MarketView";
import { PlaygroundView } from "@/components/playground/PlaygroundView";
import { ProtocolStatsRibbon } from "@/components/shell/ProtocolStatsRibbon";
import { StageDemoHud } from "@/components/shell/StageDemoHud";
import { TelemetryBar } from "@/components/shell/TelemetryBar";
import { TopNav } from "@/components/shell/TopNav";
import { useCompute402 } from "@/context/Compute402Context";

export default function WorkspacePage() {
  const { activeTab } = useCompute402();

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#FAFAFA]">
      <TopNav />
      <TelemetryBar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "lease" && <LeaseView />}
            {activeTab === "playground" && <PlaygroundView />}
            {activeTab === "market" && <MarketView />}
            {activeTab === "host" && <HostView />}
          </motion.div>
        </AnimatePresence>
      </main>

      <ProtocolStatsRibbon />
      <StageDemoHud />
    </div>
  );
}
