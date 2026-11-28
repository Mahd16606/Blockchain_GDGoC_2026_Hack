"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cpu,
  MessageSquare,
  Server,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { type AppTab, useCompute402 } from "@/context/Compute402Context";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "serac_workspace_tutorial_seen_v1";

interface TutorialStep {
  tab: AppTab;
  shortLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  highlights: string[];
  howTo: string[];
  ctaLabel: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    tab: "lease",
    shortLabel: "GPU Lease",
    badge: "Step 1 of 4",
    title: "Rent Dedicated GPUs by the Hour",
    subtitle:
      "Lease local RTX 4090s at $0.25/hr—65% cheaper than cloud, protected by escrow.",
    icon: Cpu,
    iconClass: "border-[#E84142]/40 bg-[#E84142]/15 text-[#E84142]",
    highlights: ["65% Cheaper", "1-Click SSH", "100% Unused Refund"],
    howTo: [
      "Pick any online GPU card on the left.",
      "Choose 1h–24h and click Lock Escrow & Start GPU.",
      "Stop early anytime to refund 100% of unused time.",
    ],
    ctaLabel: "Try GPU Lease",
  },
  {
    tab: "playground",
    shortLabel: "AI Chat",
    badge: "Step 2 of 4",
    title: "Pay $0.002 Per Prompt (No Subscription)",
    subtitle:
      "Ask AI questions guarded by an 8-second Fuji escrow that auto-refunds on power cuts.",
    icon: MessageSquare,
    iconClass: "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]",
    highlights: ["$0.002 / Prompt", "<2s Failover", "8s Auto-Refund"],
    howTo: [
      "Type any question and press Send ($0.002 USDC).",
      "Flip Simulate Load-Shedding to cut power on Node A.",
      "Watch instant backup reroute + automatic 8s refund.",
    ],
    ctaLabel: "Try AI Chat",
  },
  {
    tab: "market",
    shortLabel: "GPU Market",
    badge: "Step 3 of 4",
    title: "Own $5 GPU Shares & Claim Live USDC",
    subtitle:
      "25% of every hourly lease and prompt streams live to GPU shareholders with zero lockups.",
    icon: TrendingUp,
    iconClass: "border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]",
    highlights: ["25% Yield Split", "Zero Lockups", "1.0 AVAX Bond"],
    howTo: [
      "Tap Buy Shares ($5) on any healthy GPU card.",
      "Watch claimable USDC rise and tap Claim All anytime.",
      "If a host fails 3/3 times, slash their AVAX bond.",
    ],
    ctaLabel: "Explore GPU Market",
  },
  {
    tab: "host",
    shortLabel: "Host & SDK",
    badge: "Step 4 of 4",
    title: "Earn 70% From Your GPU or Plug In Code",
    subtitle:
      "Monetize idle RTX rigs overnight—or drop SERAC's 3-line SDK into your own AI app.",
    icon: Server,
    iconClass: "border-[#3F3F46] bg-[#18181B] text-[#FAFAFA]",
    highlights: ["70% Host Split", "Milestone Vested", "3-Line SDK"],
    howTo: [
      "Click Register GPU and lock a 1.0 AVAX reliability bond.",
      "Keep 70% of every lease and prompt completed automatically.",
      "Copy @compute402/sdk snippets to automate GPU billing.",
    ],
    ctaLabel: "Start Using SERAC",
  },
];

function tabToStepIndex(tab: AppTab): number {
  const idx = TUTORIAL_STEPS.findIndex((s) => s.tab === tab);
  return idx >= 0 ? idx : 0;
}

interface WorkspaceTutorialProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WorkspaceTutorial({
  open,
  onOpenChange,
}: WorkspaceTutorialProps) {
  const { activeTab, setActiveTab } = useCompute402();
  const stepIndex = tabToStepIndex(activeTab);

  // Auto-open once for first-time logged-in users
  React.useEffect(() => {
    let seen: string | null = null;
    try {
      seen = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    if (seen) return;

    const timer = window.setTimeout(() => {
      onOpenChange(true);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [onOpenChange]);

  const markSeenAndClose = React.useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    onOpenChange(false);
  }, [onOpenChange]);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        markSeenAndClose();
      } else {
        onOpenChange(true);
      }
    },
    [markSeenAndClose, onOpenChange]
  );

  const goToStep = React.useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, nextIdx));
      setActiveTab(TUTORIAL_STEPS[clamped].tab);
    },
    [setActiveTab]
  );

  const currentStep = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const Icon = currentStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  const handlePrimaryAction = () => {
    setActiveTab(currentStep.tab);
    if (isLast) {
      markSeenAndClose();
    } else {
      goToStep(stepIndex + 1);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90svh] max-w-lg overflow-y-auto rounded-2xl border-[#27272A] bg-[#111114] p-5 sm:p-6">
        {/* Top Tour Label + Interactive Step Pills */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pr-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E84142]/35 bg-[#E84142]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E84142]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Quick Guide
            </span>
            <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
              {currentStep.badge}
            </span>
          </div>

          {/* Clickable 4-Tab Progress Selector */}
          <div
            role="tablist"
            aria-label="Tutorial steps"
            className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] p-1"
          >
            {TUTORIAL_STEPS.map((step, idx) => {
              const active = idx === stepIndex;
              const visited = idx < stepIndex;
              return (
                <button
                  key={step.tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goToStep(idx)}
                  className={cn(
                    "flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-medium transition-colors",
                    active
                      ? "bg-[#18181B] text-[#FAFAFA] ring-1 ring-[#3F3F46]"
                      : visited
                        ? "text-[#10B981] hover:bg-[#111114]"
                        : "text-[#71717A] hover:text-[#A1A1AA]"
                  )}
                >
                  {visited && (
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{step.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step Body */}
        <div className="space-y-4 pt-1">
          <DialogHeader className="pr-0">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                  currentStep.iconClass
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <DialogTitle className="text-base font-semibold leading-snug text-[#FAFAFA] sm:text-lg">
                {currentStep.title}
              </DialogTitle>
            </div>
            <DialogDescription className="pt-1.5 text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
              {currentStep.subtitle}
            </DialogDescription>
          </DialogHeader>

          {/* 3 Compact Highlight Pills */}
          <div className="flex flex-wrap gap-2">
            {currentStep.highlights.map((pill) => (
              <span
                key={pill}
                className="inline-flex items-center rounded-full border border-[#27272A] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] font-medium text-[#E4E4E7] tabular-nums"
              >
                {pill}
              </span>
            ))}
          </div>

          {/* 3-Step Plain-English How-To List */}
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3.5 sm:p-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
              How to use this tab
            </p>
            <ol className="mt-2.5 space-y-2.5">
              {currentStep.howTo.map((line, i) => (
                <li
                  key={line}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-[#E4E4E7] sm:text-sm"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#18181B] font-mono text-[11px] font-semibold text-[#10B981] tabular-nums">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#27272A] pt-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab(currentStep.tab);
              markSeenAndClose();
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            {isLast ? "Close" : `Jump to ${currentStep.shortLabel}`}
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => goToStep(stepIndex - 1)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#E84142] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#D63334] sm:px-5 sm:text-sm"
            >
              <span>{isLast ? currentStep.ctaLabel : "Next"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
