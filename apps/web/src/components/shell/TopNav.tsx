"use client";

import * as React from "react";
import Link from "next/link";
import { TabSwitcher } from "@/components/shell/TabSwitcher";
import { WalletPopover } from "@/components/shell/WalletPopover";

export function TopNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#27272A]/80 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4 md:grid md:grid-cols-[1fr_auto_1fr]">
          {/* Left: Minimal Brand Mark */}
          <div className="flex items-center">
            <Link
              href="/"
              className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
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
                    d="M1.75 12.75L6.5 3L9.4 8.35L11.2 5.65L14.25 12.75H1.75Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M6.5 3L7.85 12.75"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeOpacity="0.65"
                  />
                </svg>
              </span>
              <span className="text-sm font-semibold tracking-wide text-[#FAFAFA]">
                SERAC
              </span>
              <span className="rounded-md border border-[#27272A] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#71717A]">
                Fuji
              </span>
            </Link>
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
