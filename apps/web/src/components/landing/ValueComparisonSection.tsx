"use client";

import * as React from "react";
import {
  Coins,
  Cpu,
  Flame,
  Globe,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";

const AVALANCHE_STATS = [
  { value: "100%", label: "Fee Burn" },
  { value: "1.0+ AVAX", label: "Bond / GPU" },
  { value: "25%", label: "Real RWA Yield" },
];

const AVALANCHE_POINTS = [
  {
    icon: Flame,
    title: "Permanent AVAX Burn on Every Lease & Prompt",
    body: "Avalanche C-Chain burns 100% of transaction fees (base fee + priority tip). Hourly escrows, x402 micro-payments, and dividend claims drive nonstop real-world burn.",
  },
  {
    icon: Lock,
    title: "Direct AVAX Demand via Host Bonds",
    body: "Every GPU joining the network must lock a slashable 1.0+ AVAX collateral bond—taking AVAX out of circulation as hardware supply scales.",
  },
  {
    icon: Coins,
    title: "High-Yield Real-World Asset (RWA) TVL",
    body: "Overnight GPU training leases generate meaningful USDC cashflow for NodeRevenueToken holders, attracting real DeFi liquidity instead of empty inflation.",
  },
  {
    icon: Globe,
    title: "Real Stablecoin Velocity",
    body: "Brings university labs, AI agents, and millions of emerging-market builders onto Avalanche USDC rails.",
  },
];

const PRICE_COMPARISON = [
  {
    metric: "RTX 4090 (1 Hour)",
    cloud: "$0.55–$0.89/hr",
    compute402: "$0.25/hr (Save ~65%)",
  },
  {
    metric: "AI Access",
    cloud: "$20/mo fixed",
    compute402: "$0.002/prompt (No sub)",
  },
  {
    metric: "Payment Access",
    cloud: "Intl. Credit Card",
    compute402: "Direct USDC Wallet",
  },
];

const USER_BENEFITS = [
  {
    icon: Wallet,
    title: "Zero Monthly Lock-In or Card Rejections",
    body: "Pay only for exact GPU hours or prompts you use in USDC—no foreign credit card needed.",
  },
  {
    icon: ShieldCheck,
    title: "Zero Risk From Power Cuts or Rug-Pulls",
    body: "Smart-contract escrows auto-refund dropped jobs, and hosts lose their AVAX bond if they go offline.",
  },
  {
    icon: Cpu,
    title: "Turn Idle GPUs or $5 Into Passive Income",
    body: "Rent out your RTX laptop overnight for 70% of revenue, or buy $5 GPU shares and claim live USDC dividends anytime.",
  },
];

export function ValueComparisonSection() {
  return (
    <section
      aria-label="Why Avalanche profits and why users pay less"
      className="mx-auto w-full max-w-5xl px-6 pb-12"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left Card — Avalanche Profit & Value */}
        <article className="flex flex-col rounded-2xl border border-[#27272A] bg-[#111114]/90 p-6 backdrop-blur-[2px]">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#E84142]/35 bg-[#E84142]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E84142]">
            For Avalanche Ecosystem
          </span>

          <h2 className="mt-3 text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
            Why It Generates Profit &amp; Value for Avalanche
          </h2>

          {/* 3-Stat Mini Strip */}
          <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-[#27272A] bg-[#09090B] p-3">
            {AVALANCHE_STATS.map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="font-mono text-base font-semibold text-[#FAFAFA] tabular-nums sm:text-lg">
                  {stat.value}
                </div>
                <div className="mt-0.5 text-[11px] text-[#71717A]">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          {/* 4 Plain-English Value Bullets */}
          <ul className="mt-4 space-y-3">
            {AVALANCHE_POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <li
                  key={point.title}
                  className="flex items-start gap-3 rounded-xl border border-[#27272A]/80 bg-[#09090B]/80 p-3.5"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E84142]/25 bg-[#E84142]/10 text-[#E84142]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#FAFAFA]">
                      {point.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                      {point.body}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </article>

        {/* Right Card — Cheaper & Better for Users */}
        <article className="flex flex-col rounded-2xl border border-[#27272A] bg-[#111114]/90 p-6 backdrop-blur-[2px]">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
            For Builders, Students &amp; Traders
          </span>

          <h2 className="mt-3 text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
            Why It Is Much Cheaper &amp; Better for Users
          </h2>

          {/* Price Comparison Mini-Table */}
          <div className="mt-4 rounded-xl border border-[#27272A] bg-[#09090B] p-3.5 text-sm">
            <div className="grid grid-cols-12 gap-2 border-b border-[#27272A] pb-2 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
              <div className="col-span-4">Workload</div>
              <div className="col-span-3">Cloud</div>
              <div className="col-span-5 text-right text-[#10B981]">
                Compute402
              </div>
            </div>

            <div className="divide-y divide-[#27272A]/70">
              {PRICE_COMPARISON.map((row) => (
                <div
                  key={row.metric}
                  className="grid grid-cols-12 items-center gap-2 py-2.5 text-xs sm:text-[13px]"
                >
                  <div className="col-span-4 font-medium text-[#FAFAFA]">
                    {row.metric}
                  </div>
                  <div className="col-span-3 font-mono text-[#71717A] tabular-nums">
                    {row.cloud}
                  </div>
                  <div className="col-span-5 text-right font-mono font-semibold text-[#10B981] tabular-nums">
                    {row.compute402}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Plain-English User Benefits */}
          <ul className="mt-4 flex flex-1 flex-col justify-between space-y-3">
            {USER_BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <li
                  key={benefit.title}
                  className="flex flex-1 items-start gap-3 rounded-xl border border-[#27272A]/80 bg-[#09090B]/80 p-3.5"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/25 bg-[#10B981]/10 text-[#10B981]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#FAFAFA]">
                      {benefit.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                      {benefit.body}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </article>
      </div>
    </section>
  );
}
