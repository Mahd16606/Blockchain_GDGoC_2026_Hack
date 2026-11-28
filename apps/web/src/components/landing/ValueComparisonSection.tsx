"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

const PRICE_ROWS = [
  {
    metric: "RTX 4090 / hr",
    cloud: "$0.55–$0.89",
    serac: "$0.25 (Save ~65%)",
    seracShort: "$0.25 (~65% off)",
  },
  {
    metric: "AI Prompts",
    cloud: "$20/mo",
    serac: "$0.002/prompt",
    seracShort: "$0.002/prompt",
  },
  {
    metric: "Minimum GPU Stake",
    cloud: "Not available",
    serac: "$5 USDC (Live claims)",
    seracShort: "$5 USDC",
  },
];

const USER_CHECKS = [
  "Instant 1-click Demo or MetaMask / Core Wallet",
  "Stop hourly lease & refund unused time anytime",
  "Earn 70% renting out your idle overnight RTX laptop",
];

const AVALANCHE_STATS = [
  { value: "100%", label: "Fee Burn" },
  { value: "1.0+ AVAX", label: "Bond / GPU" },
  { value: "2.37M+", label: "Local Freelancers" },
];

const AVALANCHE_CHECKS = [
  {
    lead: "Nonstop AVAX Fee Burn:",
    text: "Hourly escrows, x402 prompts, and dividend claims burn C-Chain AVAX gas permanently.",
  },
  {
    lead: "Direct AVAX Bond Sink:",
    text: "Every new GPU locks 1.0+ AVAX collateral, tying hardware supply directly to AVAX demand.",
  },
  {
    lead: "Real-Yield RWA TVL:",
    text: "Overnight GPU leases generate real USDC revenue for NodeRevenueToken holders—not empty inflation.",
  },
  {
    lead: "Emerging-Market Onboarding:",
    text: "Brings university CS labs, AI agents, and local builders straight onto Avalanche USDC rails.",
  },
];

export function ValueComparisonSection() {
  return (
    <section
      id="value"
      aria-label="Users vs Avalanche value"
      className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 sm:px-6"
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left Card — For Users & GPU Traders */}
        <article className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114]/95 p-5 backdrop-blur-[2px] sm:p-7">
          <div>
            <span className="inline-flex w-fit items-center rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
              CHEAPER COMPUTE • REAL YIELD
            </span>

            <h2 className="mt-3 text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
              For Users &amp; GPU Traders
            </h2>

            {/* Mobile Stacked Price Comparison (< sm) */}
            <div className="mt-5 divide-y divide-[#27272A]/80 rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-1 sm:hidden">
              {PRICE_ROWS.map((row) => (
                <div key={row.metric} className="py-2.5">
                  <div className="text-xs font-semibold text-[#FAFAFA]">
                    {row.metric}
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                        Cloud
                      </div>
                      <div className="mt-0.5 font-mono text-[#A1A1AA] tabular-nums">
                        {row.cloud}
                      </div>
                    </div>
                    <div className="min-w-0 text-right">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#10B981]">
                        SERAC
                      </div>
                      <div className="mt-0.5 font-mono font-semibold text-[#10B981] tabular-nums">
                        {row.seracShort}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Tablet/Desktop Aligned Table (sm+) */}
            <div className="mt-5 hidden rounded-xl border border-[#27272A] bg-[#09090B] p-4 sm:block">
              <div className="grid grid-cols-12 gap-2 border-b border-[#27272A] pb-2 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                <div className="col-span-4">Item</div>
                <div className="col-span-3">Cloud</div>
                <div className="col-span-5 text-right text-[#10B981]">
                  SERAC
                </div>
              </div>
              <div className="divide-y divide-[#27272A]/70">
                {PRICE_ROWS.map((row) => (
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
                      {row.serac}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3 Crisp Checkmark Rows */}
            <ul className="mt-5 space-y-3">
              {USER_CHECKS.map((line) => (
                <li
                  key={line}
                  className="flex items-start gap-2.5 text-sm text-[#E4E4E7]"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                    aria-hidden="true"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/app"
            className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
          >
            <span>Login Right Now</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </article>

        {/* Right Card — Why Avalanche Wins (Featured Red Border) */}
        <article className="flex flex-col justify-between rounded-2xl border-2 border-[#E84142]/70 bg-[#111114]/95 p-5 backdrop-blur-[2px] sm:p-7">
          <div>
            <span className="inline-flex w-fit items-center rounded-full border border-[#E84142]/35 bg-[#E84142]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E84142]">
              ECOSYSTEM PROFIT &amp; RWA GROWTH
            </span>

            <h2 className="mt-3 text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
              Why Avalanche Wins
            </h2>

            {/* 3-Stat Mini Strip */}
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-2.5 py-3 sm:p-3.5">
              {AVALANCHE_STATS.map((stat) => (
                <div key={stat.label} className="min-w-0 text-center">
                  <div className="whitespace-nowrap font-mono text-sm font-bold text-[#FAFAFA] tabular-nums sm:text-lg">
                    {stat.value}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-tight text-[#71717A] sm:text-xs">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            {/* 4 Crisp Checkmark Rows */}
            <ul className="mt-5 space-y-3.5">
              {AVALANCHE_CHECKS.map((item) => (
                <li
                  key={item.lead}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-[#A1A1AA]"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#E84142]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold text-[#FAFAFA]">
                      {item.lead}
                    </strong>{" "}
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </article>
      </div>
    </section>
  );
}
