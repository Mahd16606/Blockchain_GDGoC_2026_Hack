"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Flame, Lock, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

type ScenarioKey = "year1" | "scale";

interface ScenarioMetric {
  label: string;
  value: string;
  sublabel: string;
  valueTone: string;
}

const SCENARIOS: Record<
  ScenarioKey,
  {
    title: string;
    subtitle: string;
    metrics: ScenarioMetric[];
  }
> = {
  year1: {
    title: "Year 1 (Campus Launch)",
    subtitle: "100 GPUs",
    metrics: [
      {
        label: "New Avalanche Wallets",
        value: "5,000+",
        sublabel: "Campus students & devs",
        valueTone: "text-[#FAFAFA]",
      },
      {
        label: "Annual On-Chain USDC Volume",
        value: "$72K+/yr",
        sublabel: "100 GPUs × 8 hrs/day",
        valueTone: "text-[#10B981]",
      },
      {
        label: "AVAX Locked in Host Bonds",
        value: "100+ AVAX",
        sublabel: "1.0+ AVAX locked per GPU",
        valueTone: "text-[#E84142]",
      },
      {
        label: "Real RWA Yield & Treasury",
        value: "$18K/yr",
        sublabel: "USDC dividends + $3.6K treasury",
        valueTone: "text-[#F59E0B]",
      },
    ],
  },
  scale: {
    title: "Scale (1% Market)",
    subtitle: "1,000 GPUs",
    metrics: [
      {
        label: "New Avalanche Wallets",
        value: "25,000+",
        sublabel: "Just 1% of 2.37M freelancers",
        valueTone: "text-[#FAFAFA]",
      },
      {
        label: "Annual On-Chain USDC Volume",
        value: "$1.08M+/yr",
        sublabel: "1,000 GPUs × 12 hrs/day",
        valueTone: "text-[#10B981]",
      },
      {
        label: "AVAX Locked in Host Bonds",
        value: "1,000+ AVAX",
        sublabel: "Direct supply sink per rig",
        valueTone: "text-[#E84142]",
      },
      {
        label: "Real RWA Yield & Treasury",
        value: "$270K/yr",
        sublabel: "USDC dividends + $54K treasury",
        valueTone: "text-[#F59E0B]",
      },
    ],
  },
};

const AVALANCHE_PILLARS = [
  {
    title: "100% C-Chain Gas Burn",
    body: "Every hourly lease, AI prompt, and dividend claim permanently burns AVAX fees—millions of real transactions a year.",
    icon: Flame,
    iconClasses: "border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142]",
  },
  {
    title: "Locked AVAX Demand",
    body: "Hosts must lock 1.0+ AVAX before earning a dollar. More GPUs onboarded means more AVAX bought and staked.",
    icon: Lock,
    iconClasses: "border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]",
  },
  {
    title: "High-Yield RWA & USDC Growth",
    body: "Expands Avalanche's $1.79B+ RWA leadership with real compute cashflow instead of inflationary farm tokens.",
    icon: TrendingUp,
    iconClasses: "border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]",
  },
];

export function AvalancheValueSection() {
  const [scenario, setScenario] = React.useState<ScenarioKey>("scale");
  const activeScenario = SCENARIOS[scenario];

  return (
    <section
      id="for-avalanche"
      aria-label="Value & Profit for Avalanche"
      className="flex min-h-[100svh] w-full scroll-mt-16 flex-col justify-center border-t border-[#27272A]/60 px-4 py-14 sm:px-6 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl space-y-8 sm:space-y-10">
        {/* Top Header + Interactive Scale Switcher */}
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <header className="max-w-2xl space-y-3">
            <span className="inline-flex w-fit items-center rounded-full border border-[#E84142]/35 bg-[#E84142]/12 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E84142]">
              VALUE &amp; PROFIT FOR AVALANCHE
            </span>

            <h2 className="text-3xl font-semibold leading-[1.12] tracking-tight text-[#FAFAFA] sm:text-4xl lg:text-5xl">
              Real users, real USDC volume, and real AVAX burn.
            </h2>

            <p className="text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
              Pakistan has 2.37M+ freelancers and 75,000+ new IT grads every
              year. Here is what onboarding them brings Avalanche.
            </p>
          </header>

          {/* Interactive Growth Scenario Toggle */}
          <div
            role="group"
            aria-label="Avalanche growth scenario"
            className="grid w-full shrink-0 grid-cols-2 rounded-xl border border-[#27272A] bg-[#111114] p-1 md:inline-flex md:w-auto"
          >
            {(["year1", "scale"] as const).map((key) => {
              const item = SCENARIOS[key];
              const isActive = scenario === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setScenario(key)}
                  aria-pressed={isActive}
                  className={cn(
                    "flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:px-4",
                    isActive
                      ? "bg-[#E84142] text-white"
                      : "text-[#A1A1AA] hover:text-[#FAFAFA]"
                  )}
                >
                  <span className="text-xs font-semibold leading-tight sm:text-sm">
                    {item.title}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 font-mono text-[10px] tabular-nums sm:text-[11px]",
                      isActive ? "text-white/85" : "text-[#71717A]"
                    )}
                  >
                    {item.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Giant Live Impact Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {activeScenario.metrics.map((metric) => (
            <div
              key={metric.label}
              className="flex min-h-[126px] min-w-0 flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114]/95 p-4 backdrop-blur-[2px] sm:min-h-[144px] sm:p-5"
            >
              <div className="text-xs font-medium leading-snug text-[#A1A1AA] sm:text-sm">
                {metric.label}
              </div>

              <div className="mt-2">
                <div
                  className={cn(
                    "font-mono text-lg font-bold tracking-tight tabular-nums min-[400px]:text-2xl sm:text-3xl lg:text-4xl",
                    metric.valueTone
                  )}
                >
                  {metric.value}
                </div>
                <div className="mt-1.5 text-[11px] leading-snug text-[#A1A1AA] sm:text-xs">
                  {metric.sublabel}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 3 Simple Plain-English Pillars */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {AVALANCHE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="flex min-w-0 flex-col rounded-2xl border border-[#27272A] bg-[#111114]/95 p-5 backdrop-blur-[2px] sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${pillar.iconClasses}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
                    {pillar.title}
                  </h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
                  {pillar.body}
                </p>
              </article>
            );
          })}
        </div>

        {/* Clean Bottom Strip */}
        <div className="flex flex-col items-center justify-between gap-4 pt-2 sm:flex-row">
          <p className="text-center text-xs leading-relaxed text-[#A1A1AA] sm:text-left sm:text-sm">
            Based on $0.25/hr RTX 4090 utilization, 70/25/5 contract split, and
            Pakistan&apos;s $4.6B IT export market.
          </p>

          <Link
            href="/app"
            className="inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E84142] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
          >
            <span>Test It Live on Fuji — Login Right Now</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
