"use client";

import * as React from "react";
import { TabSwitcher } from "@/components/shell/TabSwitcher";
import { WalletPopover } from "@/components/shell/WalletPopover";
import { useCompute402 } from "@/context/Compute402Context";

export function TopNav() {
  const { setActiveTab } = useCompute402();

  return (
    <header className="sticky top-0 z-40 border-b border-[#27272A]/80 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto w-full max-w-6xl px-6">
        <div className="flex h-16 items-center justify-between gap-4 md:grid md:grid-cols-3">
          {/* Left: Minimal Brand Mark */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab("playground")}
              className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 cursor-pointer"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142] transition-colors group-hover:bg-[#E84142]/18">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 1.75L13.75 12.25H2.25L8 1.75Z"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <circle cx="8" cy="9.5" r="1.4" fill="currentColor" />
                </svg>
              </span>
              <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
                Compute402
              </span>
              <span className="rounded-md border border-[#27272A] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#71717A]">
                Fuji
              </span>
            </button>
          </div>

          {/* Center: Segmented Pill Tabs (Desktop) */}
          <div className="hidden justify-center md:flex">
            <TabSwitcher />
          </div>

          {/* Right: Phantom-Style Wallet Pill */}
          <div className="flex items-center justify-end">
            <WalletPopover />
          </div>
        </div>

        {/* Mobile Stacked Tab Switcher */}
        <div className="flex justify-center pb-3 md:hidden">
          <TabSwitcher />
        </div>
      </div>
    </header>
  );
}
