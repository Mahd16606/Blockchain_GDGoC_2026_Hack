"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";

export function LandingHero() {
  const handleScrollToDemo = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      const target = document.getElementById("how-it-works");
      if (!target) return;
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    []
  );

  return (
    <section className="mx-auto max-w-4xl px-6 pb-10 pt-10 text-center sm:pb-12 sm:pt-14">
      {/* Compact Eyebrow Pill */}
      <div className="inline-flex items-center gap-2 rounded-full border border-[#27272A] bg-[#111114]/90 px-3.5 py-1.5 text-xs font-medium text-[#A1A1AA] backdrop-blur-[2px]">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
        </span>
        <span>Built on Avalanche • Hourly GPU RWA + x402</span>
      </div>

      {/* Line 1 — The Problem */}
      <p className="mx-auto mt-6 max-w-3xl text-sm font-medium leading-relaxed text-[#FDA4AF]/90 sm:text-base">
        Cloud GPUs cost up to{" "}
        <span className="font-mono font-semibold text-[#F43F5E] tabular-nums">
          $0.89/hr
        </span>{" "}
        and block local builders—while thousands of RTX GPUs sit idle overnight.
      </p>

      {/* Line 2 — The Solution */}
      <h1 className="mx-auto mt-3 max-w-4xl text-3xl font-semibold leading-[1.12] tracking-tight text-[#FAFAFA] sm:text-5xl">
        Rent dedicated GPUs by the hour for{" "}
        <span className="text-[#10B981]">65% less</span>, earn nonstop x402
        yield, and own fractional GPU shares on Avalanche.
      </h1>

      {/* Primary CTA Row */}
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link
          href="/app"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
        >
          <span>Login Right Now</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        <a
          href="#how-it-works"
          onClick={handleScrollToDemo}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#111114]/90 px-6 text-sm font-medium text-[#FAFAFA] backdrop-blur-[2px] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
        >
          <span>See How It Works</span>
          <ArrowDown className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
