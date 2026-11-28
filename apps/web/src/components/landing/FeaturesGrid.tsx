"use client";

import * as React from "react";
import {
  Coins,
  CreditCard,
  Gavel,
  Lock,
  TrendingDown,
  Zap,
} from "lucide-react";

const FEATURES = [
  {
    icon: TrendingDown,
    accent: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
    title: "65% Cheaper Compute",
    body: "Rent RTX 4090 rigs at $0.25/hr instead of $0.89/hr cloud rates.",
  },
  {
    icon: CreditCard,
    accent: "text-[#FAFAFA] bg-[#18181B] border-[#27272A]",
    title: "No Foreign Card Needed",
    body: "Pay directly in USDC with zero monthly subscriptions or bank rejections.",
  },
  {
    icon: Zap,
    accent: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Load-Shedding Proof",
    body: "Dropped nodes reroute in <2s and auto-refund your escrow in 8 seconds.",
  },
  {
    icon: Coins,
    accent: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
    title: "Real USDC Dividends",
    body: "25% of every hourly lease and prompt streams live to $5 GPU shareholders.",
  },
  {
    icon: Lock,
    accent: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Milestone Vesting",
    body: "Host funds unlock only as real work completes; claw back unvested funds anytime if a host quits.",
  },
  {
    icon: Gavel,
    accent: "text-[#F43F5E] bg-[#F43F5E]/10 border-[#F43F5E]/25",
    title: "Slashable AVAX Bonds",
    body: "Every host locks 1.0+ AVAX. Three consecutive failures unlock permissionless bond slashing.",
  },
];

export function FeaturesGrid() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="features-heading"
          className="text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl"
        >
          Everything you need, nothing you don&apos;t.
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
          Built for real-world power cuts, local builders, and verifiable
          on-chain yield.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <article
              key={feature.title}
              className="rounded-2xl border border-[#27272A] bg-[#111114]/95 p-5 backdrop-blur-[2px] transition-colors hover:border-[#3F3F46]"
            >
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${feature.accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold tracking-tight text-[#FAFAFA]">
                {feature.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
                {feature.body}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
