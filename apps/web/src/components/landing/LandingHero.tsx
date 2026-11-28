"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type LandingAudience = "judges" | "users";

interface LandingHeroProps {
  audience: LandingAudience;
  onSelectAudience: (audience: LandingAudience) => void;
}

const AUDIENCE_OPTIONS: {
  id: LandingAudience;
  label: string;
  subTag: string;
}[] = [
  {
    id: "judges",
    label: "For Judges & Avalanche",
    subTag: "Market, Money & Impact",
  },
  {
    id: "users",
    label: "For Users & GPU Traders",
    subTag: "How It Works & Benefits",
  },
];

export function LandingHero({
  audience,
  onSelectAudience,
}: LandingHeroProps) {
  return (
    <section className="mx-auto max-w-4xl px-6 pb-8 pt-12 text-center">
      {/* Compact Eyebrow Pill */}
      <div className="inline-flex items-center gap-2 rounded-full border border-[#27272A] bg-[#111114]/90 px-3.5 py-1.5 text-xs font-medium text-[#A1A1AA] backdrop-blur-[2px]">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
        </span>
        <span>Built on Avalanche • Live on Fuji Testnet</span>
      </div>

      {/* Crisp Headline */}
      <h1 className="mt-5 text-4xl font-semibold tracking-tight text-[#FAFAFA] sm:text-5xl">
        Rent RTX GPUs by the hour. Own the yield behind them.
      </h1>

      {/* Plain 1-sentence Subtitle */}
      <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[#A1A1AA] sm:text-lg">
        Spin up sandboxed PyTorch/Jupyter containers from{" "}
        <span className="font-mono font-medium text-[#FAFAFA] tabular">
          $0.25–$0.40/hr
        </span>{" "}
        plus{" "}
        <span className="font-mono font-medium text-[#FAFAFA] tabular">
          $0.002
        </span>{" "}
        x402 inference—streaming dual-yield USDC dividends to fractional GPU shareholders on Avalanche.
      </p>

      {/* Primary CTA Row */}
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link
          href="/app"
          className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
        >
          <span>Login Right Now</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <span className="text-xs text-[#71717A]">
          Instant Demo Session or MetaMask / Core Wallet
        </span>
      </div>

      {/* Prominent 2-Category Switcher */}
      <div className="mt-10 flex justify-center">
        <div
          role="tablist"
          aria-label="Choose audience view"
          className="grid w-full max-w-lg grid-cols-2 gap-1.5 rounded-2xl border border-[#27272A] bg-[#111114]/90 p-1.5 backdrop-blur-[2px] sm:inline-grid sm:w-auto sm:max-w-none"
        >
          {AUDIENCE_OPTIONS.map((option) => {
            const isActive = audience === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectAudience(option.id)}
                className={cn(
                  "relative flex flex-col items-center justify-center rounded-xl px-4 py-2.5 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:min-w-[230px] sm:px-6 cursor-pointer select-none",
                  isActive
                    ? "text-[#FAFAFA]"
                    : "text-[#A1A1AA] hover:text-[#FAFAFA]"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="landing-audience-tab"
                    transition={{
                      type: "spring",
                      stiffness: 440,
                      damping: 34,
                    }}
                    className="absolute inset-0 rounded-xl border border-[#3F3F46] bg-[#18181B]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 text-xs font-semibold sm:text-sm">
                  {option.label}
                </span>
                <span
                  className={cn(
                    "relative z-10 mt-0.5 text-[11px]",
                    isActive ? "text-[#A1A1AA]" : "text-[#71717A]"
                  )}
                >
                  {option.subTag}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
