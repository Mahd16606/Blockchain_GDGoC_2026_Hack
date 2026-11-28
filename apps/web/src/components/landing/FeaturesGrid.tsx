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
    body: "Rent RTX 4090s at $0.25/hr instead of $0.89/hr cloud rates.",
  },
  {
    icon: CreditCard,
    accent: "text-[#FAFAFA] bg-[#18181B] border-[#27272A]",
    title: "No Foreign Card",
    body: "Pay directly in USDC with zero monthly plans or card blocks.",
  },
  {
    icon: Zap,
    accent: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Power-Cut Proof",
    body: "Dropped GPUs reroute under 2s and auto-refund after 8 seconds.",
  },
  {
    icon: Coins,
    accent: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
    title: "Real USDC Yield",
    body: "25% of every lease and prompt streams to $5 GPU shareholders.",
  },
  {
    icon: Lock,
    accent: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Milestone Vesting",
    body: "Host capital unlocks only after real GPU work completes.",
  },
  {
    icon: Gavel,
    accent: "text-[#F43F5E] bg-[#F43F5E]/10 border-[#F43F5E]/25",
    title: "1.0 AVAX Bonds",
    body: "Hosts lock 1.0 AVAX; 3 failures trigger instant bond slashing.",
  },
];

export function FeaturesGrid() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="flex min-h-[85svh] w-full scroll-mt-16 flex-col justify-center border-t border-[#27272A]/60 px-4 py-14 sm:px-6 sm:py-20 md:min-h-0"
    >
      <div className="mx-auto w-full max-w-5xl">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="features-heading"
            className="text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl"
          >
            Everything you need, nothing you don&apos;t.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Built for power cuts, local builders, and real on-chain yield.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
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
      </div>
    </section>
  );
}
