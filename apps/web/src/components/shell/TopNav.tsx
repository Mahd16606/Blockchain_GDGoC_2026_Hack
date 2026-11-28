"use client";

import * as React from "react";
import Link from "next/link";
import {
  BookOpen,
  Cpu,
  ExternalLink,
  HelpCircle,
  Home,
  Menu,
  MessageSquare,
  RotateCcw,
  Server,
  TrendingUp,
} from "lucide-react";
import { MobileNavDrawer } from "@/components/shell/MobileNavDrawer";
import { TabSwitcher } from "@/components/shell/TabSwitcher";
import { WalletPopover } from "@/components/shell/WalletPopover";
import { type AppTab, useCompute402 } from "@/context/Compute402Context";
import { cn } from "@/lib/utils";

interface MobileTabItem {
  id: AppTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WORKSPACE_TABS: MobileTabItem[] = [
  {
    id: "lease",
    label: "GPU Lease",
    subtitle: "Rent GPUs hourly",
    icon: Cpu,
  },
  {
    id: "playground",
    label: "AI Chat (x402)",
    subtitle: "Pay-per-prompt & x402",
    icon: MessageSquare,
  },
  {
    id: "market",
    label: "GPU Market",
    subtitle: "Buy $5 GPU shares",
    icon: TrendingUp,
  },
  {
    id: "host",
    label: "Host & SDK",
    subtitle: "List GPU & SDK",
    icon: Server,
  },
  {
    id: "docs",
    label: "Docs",
    subtitle: "Plain-English guide",
    icon: BookOpen,
  },
];

interface TopNavProps {
  onOpenTutorial?: () => void;
}

export function TopNav({ onOpenTutorial }: TopNavProps) {
  const {
    activeTab,
    setActiveTab,
    hasUnreadDividendTick,
    resetDemo,
    loading,
  } = useCompute402();

  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    setDrawerOpen(false);
  };

  const handleResetDemo = async () => {
    await resetDemo();
    setDrawerOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#27272A]/80 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-2 md:grid md:h-16 md:grid-cols-[1fr_auto_1fr] md:gap-4">
          {/* Left: Mobile Hamburger + Compact SERAC Mark */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#27272A] bg-[#111114] text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link
              href="/"
              className="group inline-flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:gap-2.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142] transition-colors group-hover:bg-[#E84142]/18">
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
              <span className="truncate text-sm font-semibold tracking-wide text-[#FAFAFA]">
                SERAC
              </span>
              <span className="hidden rounded-md border border-[#27272A] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#71717A] sm:inline-flex">
                Fuji
              </span>
            </Link>
          </div>

          {/* Center: Segmented Pill Tabs (Desktop Only) */}
          <div className="hidden justify-center md:flex">
            <TabSwitcher />
          </div>

          {/* Right: Guide Trigger + Compact Wallet Trigger Pill */}
          <div className="flex shrink-0 items-center justify-end gap-2">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                aria-label="Open interactive guide"
                title="How to use this tab"
                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#27272A] bg-[#111114] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:px-3"
              >
                <HelpCircle className="h-4 w-4 text-[#E84142]" aria-hidden="true" />
                <span className="hidden lg:inline">Guide</span>
              </button>
            )}
            <WalletPopover />
          </div>
        </div>
      </div>

      {/* Logged-In Mobile Navigation Drawer */}
      <MobileNavDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="SERAC"
        networkLabel="Avalanche Fuji • Live"
        footer={
          <div className="space-y-2">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenTutorial();
                }}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E84142]/40 bg-[#E84142]/12 px-3 text-xs font-semibold text-[#FAFAFA] transition-colors hover:bg-[#E84142]/20"
              >
                <HelpCircle className="h-4 w-4 text-[#E84142]" aria-hidden="true" />
                <span>Interactive App Tour</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/docs"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#111114] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                <span>Public Docs</span>
              </Link>

              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#111114] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
              >
                <Home className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                <span>Landing</span>
              </Link>
            </div>

            <button
              type="button"
              disabled={loading.reset}
              onClick={() => void handleResetDemo()}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#111114] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] hover:text-[#FAFAFA] disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Demo</span>
            </button>
          </div>
        }
      >
        <nav aria-label="Mobile workspace tabs" className="space-y-2">
          <p className="px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
            Workspace
          </p>

          {WORKSPACE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const showDividendCue =
              tab.id === "market" && hasUnreadDividendTick;

            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => handleSelectTab(tab.id)}
                className={cn(
                  "flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70",
                  isActive
                    ? "border-[#E84142]/55 bg-[#E84142]/12 text-[#FAFAFA]"
                    : "border-[#27272A]/80 bg-[#111114] text-[#A1A1AA] hover:border-[#3F3F46] hover:bg-[#18181B] hover:text-[#FAFAFA]"
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
                      isActive
                        ? "border-[#E84142]/45 bg-[#E84142]/20 text-[#E84142]"
                        : "border-[#27272A] bg-[#09090B] text-[#A1A1AA]"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={cn(
                        "truncate text-sm font-semibold",
                        isActive ? "text-[#FAFAFA]" : "text-[#E4E4E7]"
                      )}
                    >
                      {tab.label}
                    </div>
                    <div className="truncate text-[11px] text-[#A1A1AA]">
                      {tab.subtitle}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {showDividendCue && (
                    <span
                      className="relative flex h-2.5 w-2.5"
                      title="New dividends accrued"
                      aria-label="New dividends accrued"
                    >
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                    </span>
                  )}
                  {isActive && (
                    <span className="h-2 w-2 rounded-full bg-[#E84142]" aria-hidden="true" />
                  )}
                </div>
              </button>
            );
          })}
        </nav>
      </MobileNavDrawer>
    </header>
  );
}
