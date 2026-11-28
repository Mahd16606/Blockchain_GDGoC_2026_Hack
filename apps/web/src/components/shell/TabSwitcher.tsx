"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { type AppTab, useCompute402 } from "@/context/Compute402Context";
import { cn } from "@/lib/utils";

interface TabItem {
  id: AppTab;
  label: string;
  shortcut: string;
}

const TABS: TabItem[] = [
  { id: "lease", label: "GPU Lease", shortcut: "1" },
  { id: "playground", label: "AI Chat (x402)", shortcut: "2" },
  { id: "market", label: "GPU Market", shortcut: "3" },
  { id: "host", label: "Host & SDK", shortcut: "4" },
  { id: "docs", label: "Docs", shortcut: "5" },
];

export function TabSwitcher({ className }: { className?: string }) {
  const { activeTab, setActiveTab, hasUnreadDividendTick } = useCompute402();

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "1") {
        setActiveTab("lease");
      } else if (event.key === "2") {
        setActiveTab("playground");
      } else if (event.key === "3") {
        setActiveTab("market");
      } else if (event.key === "4") {
        setActiveTab("host");
      } else if (event.key === "5") {
        setActiveTab("docs");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setActiveTab]);

  return (
    <nav
      aria-label="Primary workspace tabs"
      className={cn(
        "inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-[#27272A] bg-[#111114] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const showDividendCue = tab.id === "market" && hasUnreadDividendTick;

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 cursor-pointer select-none sm:px-3.5 sm:text-xs",
              isActive
                ? "text-[#FAFAFA]"
                : "text-[#A1A1AA] hover:text-[#FAFAFA]"
            )}
          >
            {isActive && (
              <motion.span
                layoutId="compute402-active-tab"
                transition={{ type: "spring", stiffness: 440, damping: 34 }}
                className="absolute inset-0 rounded-full border border-[#3F3F46] bg-[#18181B]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
            {showDividendCue && (
              <span
                className="relative z-10 flex h-2 w-2"
                title="New dividends accrued"
                aria-label="New dividends accrued"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
