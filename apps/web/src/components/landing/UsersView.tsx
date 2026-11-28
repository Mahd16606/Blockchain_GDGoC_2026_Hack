"use client";

import * as React from "react";
import {
  Cpu,
  DollarSign,
  Gavel,
  Lock,
  MessageSquare,
  ShieldAlert,
  TrendingUp,
  Zap,
} from "lucide-react";

const ONBOARDING_STEPS = [
  {
    step: "01",
    title: "1. Click Login Right Now",
    body: "Use instant 1-click Demo Session or connect MetaMask / Core Wallet in seconds.",
  },
  {
    step: "02",
    title: "2. Pick Your Role",
    body: "Chat with AI for $0.002, buy $5 GPU shares, or plug in your own RTX laptop.",
  },
  {
    step: "03",
    title: "3. Earn or Pay Automatically",
    body: "Every payment is protected by an 8-second refund lock and settles in USDC.",
  },
];

const CORE_FEATURES = [
  {
    icon: Cpu,
    badge: "$0.25–$0.40 / hr",
    badgeClass:
      "border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142]",
    title: "Hourly Sandboxed GPU Leasing",
    body: "Rent dedicated student & cybercafe RTX 4060/4090 GPUs in isolated Docker/Jupyter/SSH containers for PyTorch training, LoRA fine-tuning, or rendering—with 100% power-cut refund protection.",
  },
  {
    icon: MessageSquare,
    badge: "$0.002 / prompt",
    badgeClass:
      "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]",
    title: "Pay-Per-Prompt x402 Inference",
    body: "Fill idle GPU gaps with instant $0.002 USDC AI prompts. If a node loses power, @compute402/sdk switches GPUs in under 2 seconds and refunds your 8s escrow 100%.",
  },
  {
    icon: TrendingUp,
    badge: "Dual-Yield RWA",
    badgeClass:
      "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]",
    title: "Own Fractional GPU Equity",
    body: "Buy micro-shares of real RTX rigs and earn 25% of BOTH hourly leasing epochs AND x402 prompts in real USDC, protected by milestone vesting and AVAX bond slashing.",
  },
];

const TRADER_BENEFITS = [
  {
    icon: DollarSign,
    iconColor: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
    title: "Real Cash Yield, Not Hype",
    body: "Dividends are paid in real USDC from actual AI usage, not inflationary points.",
  },
  {
    icon: Zap,
    iconColor: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
    title: "Instant 1-Click Claims",
    body: "No lockups on earned cash. Watch dividends grow live and click Claim All anytime.",
  },
  {
    icon: Lock,
    iconColor: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Rug-Pull Protection Built In",
    body: "Host funds unlock only as they complete real work. If a host disappears, you claw back unvested money automatically.",
  },
  {
    icon: ShieldAlert,
    iconColor: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Paid When Hosts Fail",
    body: "If a GPU drops 3 times in a row, anyone can slash its 1.0 AVAX bond and route the payout straight to shareholders.",
  },
];

export function UsersView() {
  return (
    <div className="space-y-8">
      {/* Block A: Start in 3 Easy Steps */}
      <section aria-labelledby="users-steps-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="users-steps-heading"
            className="font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
          >
            Start in 3 Easy Steps
          </h2>
          <span className="font-mono text-[11px] text-[#71717A]">
            No Credit Card Required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {ONBOARDING_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
            >
              <span className="inline-flex rounded-lg border border-[#27272A] bg-[#18181B] px-2 py-0.5 font-mono text-xs font-semibold text-[#10B981] tabular">
                STEP {item.step}
              </span>
              <h3 className="mt-3 text-base font-semibold tracking-tight text-[#FAFAFA]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Block B: What You Can Do Here */}
      <section aria-labelledby="users-features-heading">
        <h2
          id="users-features-heading"
          className="mb-3 font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
        >
          What You Can Do Here
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {CORE_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#27272A] bg-[#18181B] text-[#FAFAFA]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tabular ${feature.badgeClass}`}
                    >
                      {feature.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-[#FAFAFA]">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                    {feature.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Block C: Why Trade GPUs on Compute402? */}
      <section aria-labelledby="users-benefits-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="users-benefits-heading"
            className="font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
          >
            Why Trade GPUs on Compute402?
          </h2>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F59E0B]">
            <Gavel className="h-3.5 w-3.5" aria-hidden="true" />
            Protected by 8s Escrow & Bond Slashing
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {TRADER_BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div
                key={benefit.title}
                className="flex items-start gap-4 rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
              >
                <span
                  className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${benefit.iconColor}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-[#FAFAFA] sm:text-base">
                    {benefit.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
                    {benefit.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
