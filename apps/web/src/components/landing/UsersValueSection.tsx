"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Cpu,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";

interface ValueCard {
  id: string;
  badge: string;
  metric: string;
  metricTone: string;
  accentBorder: string;
  iconBg: string;
  icon: React.ComponentType<{ className?: string }>;
  breakdown: string;
  bullets: string[];
}

const USER_CARDS: ValueCard[] = [
  {
    id: "renters",
    badge: "Renters Save",
    metric: "Save $153/mo",
    metricTone: "text-[#10B981]",
    accentBorder: "border-t-2 border-t-[#10B981]",
    iconBg: "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]",
    icon: TrendingDown,
    breakdown: "8 hrs/night on RTX 4090: $60 on SERAC vs $213 on Cloud",
    bullets: [
      "$0.25/hr vs $0.89/hr standard cloud",
      "$0.002 AI prompts — no $20/mo card needed",
    ],
  },
  {
    id: "owners",
    badge: "GPU Owners Earn",
    metric: "$42 – $84/mo",
    metricTone: "text-[#FAFAFA]",
    accentBorder: "border-t-2 border-t-[#FAFAFA]/50",
    iconBg: "border-[#27272A] bg-[#09090B] text-[#10B981]",
    icon: Cpu,
    breakdown: "Per idle RTX 4090 rented 8–16 hrs/day (You keep 70%)",
    bullets: [
      "Turn overnight gaming laptops into passive USDC",
      "Instant escrow release after verified work",
    ],
  },
  {
    id: "traders",
    badge: "GPU Traders Earn",
    metric: "Start at $5",
    metricTone: "text-[#FAFAFA]",
    accentBorder: "border-t-2 border-t-[#F59E0B]",
    iconBg: "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]",
    icon: Coins,
    breakdown: "25% of every lease & prompt streams live in USDC",
    bullets: [
      "Real cash yield (~18%–25% APY), zero token hype",
      "Claim anytime • Protected by 1.0 AVAX slashing",
    ],
  },
];

export function UsersValueSection() {
  return (
    <section
      id="for-users"
      aria-label="For Users, Hosts & GPU Traders"
      className="flex min-h-[100svh] w-full scroll-mt-16 flex-col justify-center border-t border-[#27272A]/60 px-4 py-14 sm:px-6 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl space-y-8 sm:space-y-10">
        {/* Top Header */}
        <header className="max-w-3xl space-y-3">
          <span className="inline-flex w-fit items-center rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
            FOR USERS, HOSTS &amp; GPU TRADERS
          </span>

          <h2 className="text-3xl font-semibold leading-[1.12] tracking-tight text-[#FAFAFA] sm:text-4xl lg:text-5xl">
            Save 65% on GPUs. Or earn real cash while you sleep.
          </h2>

          <p className="text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Whether you rent compute, share your laptop, or buy $5 GPU
            shares—the math works in your favor.
          </p>
        </header>

        {/* 3 Big Scannable Stat Cards — Save vs. Host vs. Trade */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {USER_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.id}
                className={`flex min-w-0 flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114]/95 p-5 backdrop-blur-[2px] sm:p-6 ${card.accentBorder}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      {card.badge}
                    </span>
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${card.iconBg}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>

                  <div
                    className={`mt-4 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${card.metricTone}`}
                  >
                    {card.metric}
                  </div>

                  <p className="mt-2.5 text-sm leading-snug text-[#A1A1AA]">
                    {card.breakdown}
                  </p>
                </div>

                <ul className="mt-5 space-y-2.5 border-t border-[#27272A]/80 pt-4">
                  {card.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-sm leading-snug text-[#D4D4D8]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                        aria-hidden="true"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        {/* Clean Bottom Comparison Strip + Primary CTA */}
        <div className="flex flex-col items-stretch justify-between gap-4 rounded-2xl border border-[#27272A] bg-[#111114]/95 p-4 backdrop-blur-[2px] sm:p-5 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl border border-[#27272A] bg-[#09090B]/90 px-3.5 py-2 text-xs sm:text-[13px]">
              <span className="font-semibold text-[#FAFAFA]">RTX 4090:</span>
              <span className="font-mono text-[#71717A] line-through tabular-nums">
                Cloud $0.89/hr
              </span>
              <span className="text-[#52525B]" aria-hidden="true">
                →
              </span>
              <span className="font-mono font-semibold text-[#10B981] tabular-nums">
                SERAC $0.25/hr
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl border border-[#27272A] bg-[#09090B]/90 px-3.5 py-2 text-xs sm:text-[13px]">
              <span className="font-semibold text-[#FAFAFA]">AI Access:</span>
              <span className="font-mono text-[#71717A] line-through tabular-nums">
                Cloud $20/mo
              </span>
              <span className="text-[#52525B]" aria-hidden="true">
                →
              </span>
              <span className="font-mono font-semibold text-[#10B981] tabular-nums">
                SERAC $0.002/prompt
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2 text-xs sm:text-[13px]">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-[#F59E0B]"
                aria-hidden="true"
              />
              <span className="text-[#FAFAFA]">
                <strong className="font-semibold text-[#F59E0B]">
                  Refund Safety:
                </strong>{" "}
                Stop early &amp; auto-refund unused time
              </span>
            </div>
          </div>

          <Link
            href="/app"
            className="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E84142] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:text-base lg:w-auto"
          >
            <span>Login Right Now</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
