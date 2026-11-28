"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Cpu,
  MessageSquare,
  Server,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { type AppTab, useCompute402 } from "@/context/Compute402Context";

interface GuideSection {
  tab: AppTab;
  badge: string;
  title: string;
  bestFor: string;
  ctaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  steps: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    tab: "lease",
    badge: "Tab 1",
    title: "GPU Lease — Rent a Dedicated GPU by the Hour",
    bestFor:
      "Training AI models, fine-tuning, or running heavy workloads for ~65% less than cloud.",
    ctaLabel: "Open GPU Lease",
    icon: Cpu,
    iconClass: "border-[#E84142]/30 bg-[#E84142]/12 text-[#E84142]",
    steps: [
      "Click any available GPU card on the left (for example, RTX 4090 • 24 GB).",
      "Choose how long you want it (1 Hr, 4 Hrs, 8 Hrs, or 24 Hrs).",
      "Click Lock Escrow & Start GPU to get your live timer and 1-click SSH access.",
      "Finished early? Click Stop & Refund Unused anytime to get your leftover USDC back.",
    ],
  },
  {
    tab: "playground",
    badge: "Tab 2",
    title: "AI Chat — Pay $0.002 Per Prompt (No Monthly Plan)",
    bestFor:
      "Asking AI questions anytime without a $20/month subscription or foreign credit card.",
    ctaLabel: "Open AI Chat",
    icon: MessageSquare,
    iconClass: "border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#F59E0B]",
    steps: [
      "Type any question (or tap a sample prompt) and hit Send.",
      "Your wallet locks $0.002 USDC in an 8-second escrow and only pays when your answer arrives.",
      "Want to test a power cut? Flip the Power Cut switch on Node A and send a prompt.",
      "SERAC switches to a backup GPU in under 2 seconds and refunds the failed $0.002 automatically.",
    ],
  },
  {
    tab: "market",
    badge: "Tab 3",
    title: "GPU Market — Own $5 GPU Shares & Earn Real Cash",
    bestFor:
      "Earning live USDC dividends from real GPUs without buying or running hardware yourself.",
    ctaLabel: "Open GPU Market",
    icon: TrendingUp,
    iconClass: "border-[#10B981]/30 bg-[#10B981]/12 text-[#10B981]",
    steps: [
      "Pick any GPU card and buy fractional shares starting at just $5 USDC.",
      "Every hourly lease and AI prompt automatically sends 25% of revenue to shareholders.",
      "Watch your claimable USDC tick up live and click Claim All whenever you want (no lockups).",
      "If a host fails 3 times in a row, anyone can click Slash Bond to pay their AVAX bond out to shareholders.",
    ],
  },
  {
    tab: "host",
    badge: "Tab 4",
    title: "Host & SDK — Earn From Your Idle GPU or Plug In Code",
    bestFor:
      "Students, gamers, and cybercafes earning passive USDC overnight—plus developers building AI apps.",
    ctaLabel: "Open Host & SDK",
    icon: Server,
    iconClass: "border-[#3F3F46] bg-[#18181B] text-[#FAFAFA]",
    steps: [
      "Click Register GPU, set your hourly USDC rate, and lock a 1.0 AVAX reliability bond.",
      "Keep 70% of every hourly lease and prompt your GPU completes while you sleep.",
      "Your raised share capital unlocks gradually as you complete real work (milestone vesting).",
      "Developers can copy the 3-line SERAC SDK snippet to rent GPUs or accept HTTP 402 payments in code.",
    ],
  },
];

const QUICK_START_STEPS = [
  {
    num: "01",
    title: "Sign In (Already Ready)",
    body: "Demo Session is turned on by default so you can try real transactions in 1 click—or connect MetaMask / Core Wallet in the top-right pill.",
  },
  {
    num: "02",
    title: "Pick Any Tab Above",
    body: "Use the top bar (or press keys 1–5) to rent a GPU, run a $0.002 AI prompt, trade $5 GPU shares, or register your own rig.",
  },
  {
    num: "03",
    title: "Always Escrow-Protected",
    body: "Every dollar is guarded by Avalanche smart contracts. Unused lease hours and power-cut failures refund straight back to your wallet.",
  },
];

interface DocsViewProps {
  /** When true (e.g., on public /docs), section CTAs jump straight into /app on the chosen tab. */
  navigateToApp?: boolean;
}

export function DocsView({ navigateToApp = false }: DocsViewProps) {
  const router = useRouter();
  const { setActiveTab } = useCompute402();

  const handleOpenTab = React.useCallback(
    (tab: AppTab) => {
      setActiveTab(tab);
      if (navigateToApp) {
        router.push("/app");
      }
    },
    [navigateToApp, router, setActiveTab]
  );

  return (
    <div className="space-y-6 pb-4">
      {/* Intro Header */}
      <section className="rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E84142]/35 bg-[#E84142]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E84142]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Plain-English Guide
            </span>
            <h1 className="mt-3 text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
              How to Use SERAC
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Everything you need to rent cheaper GPUs, run pay-per-prompt AI,
              earn USDC dividends from $5 GPU shares, or host your own RTX rig—explained
              in simple words.
            </p>
          </div>

          <div className="rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-[#A1A1AA]">
            <div className="text-[10px] uppercase tracking-wider text-[#71717A]">
              Keyboard Shortcuts
            </div>
            <div className="mt-1 text-[#FAFAFA]">
              1 Lease · 2 Chat · 3 Market · 4 Host · 5 Docs
            </div>
          </div>
        </div>

        {/* 30-Second Quick Start Strip */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          {QUICK_START_STEPS.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-[#27272A] bg-[#09090B] p-4"
            >
              <span className="inline-flex rounded-md border border-[#27272A] bg-[#111114] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#10B981]">
                STEP {step.num}
              </span>
              <h2 className="mt-2.5 text-sm font-semibold text-[#FAFAFA]">
                {step.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4 Tab-by-Tab Walkthrough Cards */}
      <section aria-label="Step-by-step guide for each app section">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {GUIDE_SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <article
                key={section.tab}
                className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border ${section.iconClass}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-[#27272A] bg-[#09090B] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA]">
                      {section.badge}
                    </span>
                  </div>

                  <h2 className="mt-3.5 text-base font-semibold tracking-tight text-[#FAFAFA]">
                    {section.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                    <strong className="font-medium text-[#E4E4E7]">
                      Best for:
                    </strong>{" "}
                    {section.bestFor}
                  </p>

                  <ol className="mt-4 space-y-2">
                    {section.steps.map((text, index) => (
                      <li
                        key={text}
                        className="flex items-start gap-2.5 rounded-xl border border-[#27272A]/70 bg-[#09090B] px-3 py-2.5 text-xs leading-relaxed text-[#E4E4E7]"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#18181B] font-mono text-[11px] font-semibold text-[#10B981]">
                          {index + 1}
                        </span>
                        <span>{text}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenTab(section.tab)}
                  className="mt-4 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-xs font-semibold text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
                >
                  <span>{section.ctaLabel}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#E84142]"
                    aria-hidden="true"
                  />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Simple Money Split & Safety Footer Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#27272A] bg-[#111114] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#FAFAFA]">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            <span>Where Every Dollar Goes</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
            Every paid GPU hour and AI prompt is split automatically on Avalanche
            with zero manual payouts:
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-center">
            <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-2.5">
              <div className="text-base font-bold text-[#FAFAFA] tabular-nums">
                70%
              </div>
              <div className="mt-0.5 text-[11px] text-[#A1A1AA]">GPU Host</div>
            </div>
            <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 p-2.5">
              <div className="text-base font-bold text-[#10B981] tabular-nums">
                25%
              </div>
              <div className="mt-0.5 text-[11px] text-[#A1A1AA]">
                Shareholders
              </div>
            </div>
            <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-2.5">
              <div className="text-base font-bold text-[#F59E0B] tabular-nums">
                5%
              </div>
              <div className="mt-0.5 text-[11px] text-[#A1A1AA]">Treasury</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#27272A] bg-[#111114] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#FAFAFA]">
            <Wallet className="h-4 w-4 text-[#E84142]" aria-hidden="true" />
            <span>Wallet, Demo Mode &amp; Reset</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
            Click your wallet balance pill in the top-right corner anytime to:
          </p>
          <ul className="mt-3 space-y-1.5 text-xs text-[#E4E4E7]">
            <li>
              • Keep <strong className="text-[#10B981]">Demo Session ON</strong>{" "}
              for instant 1-click Fuji transactions with zero wallet popups.
            </li>
            <li>
              • Toggle Demo Session OFF to sign directly with your own MetaMask
              or Core Wallet.
            </li>
            <li>
              • Click <strong className="text-[#FAFAFA]">Reset Demo</strong> to
              restore fresh balances and healthy GPUs before another run.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
