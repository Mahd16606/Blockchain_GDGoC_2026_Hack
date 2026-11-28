"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DocsView } from "@/components/docs/DocsView";
import { HostView } from "@/components/host/HostView";
import { GpuLeaseView } from "@/components/lease/GpuLeaseView";
import { MarketView } from "@/components/market/MarketView";
import { PlaygroundView } from "@/components/playground/PlaygroundView";
import { ProtocolStatsRibbon } from "@/components/shell/ProtocolStatsRibbon";
import { StageDemoHud } from "@/components/shell/StageDemoHud";
import { TelemetryBar } from "@/components/shell/TelemetryBar";
import { TopNav } from "@/components/shell/TopNav";
import { WorkspaceTutorial } from "@/components/shell/WorkspaceTutorial";
import { useCompute402 } from "@/context/Compute402Context";

export default function WorkspacePage() {
  const { activeTab } = useCompute402();
  const [tutorialOpen, setTutorialOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <TopNav onOpenTutorial={() => setTutorialOpen(true)} />
      <TelemetryBar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-10 sm:px-6 sm:py-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "lease" && <GpuLeaseView />}
            {activeTab === "playground" && <PlaygroundView />}
            {activeTab === "market" && <MarketView />}
            {activeTab === "host" && <HostView />}
            {activeTab === "docs" && <DocsView />}
          </motion.div>
        </AnimatePresence>
      </main>

      <ProtocolStatsRibbon />
      <StageDemoHud />
      <WorkspaceTutorial open={tutorialOpen} onOpenChange={setTutorialOpen} />
    </div>
  );
}
