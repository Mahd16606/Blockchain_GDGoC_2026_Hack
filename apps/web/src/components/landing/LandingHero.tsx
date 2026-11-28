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
    <section className="mx-auto w-full max-w-4xl px-4 pb-8 pt-6 text-center sm:px-6 sm:pb-10 sm:pt-10">
      {/* Compact Eyebrow Pill */}
      <div className="inline-flex items-center gap-2 rounded-full border border-[#27272A] bg-[#111114]/90 px-3.5 py-1.5 text-xs font-medium text-[#A1A1AA] backdrop-blur-[2px]">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
        </span>
        <span>SERAC • Built on Avalanche</span>
      </div>

      {/* Problem Line (Red Text Above Headline) */}
      <p className="mx-auto mt-5 max-w-2xl text-sm font-medium leading-relaxed text-[#F43F5E] sm:text-base">
        Cloud GPUs are expensive and hard to access—while thousands of local RTX
        GPUs sit idle overnight.
      </p>

      {/* Centerpiece Display Headline */}
      <h1 className="mx-auto mt-4 max-w-4xl text-4xl font-bold leading-[1.08] tracking-tight text-[#FAFAFA] sm:mt-5 sm:text-6xl lg:text-7xl">
        AIRBNB OF GPU&apos;S
      </h1>

      {/* Solution Subtext Directly Below Headline */}
      <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-relaxed text-[#E4E4E7] sm:text-lg">
        Rent dedicated GPUs by the hour for{" "}
        <span className="text-[#10B981]">65% less</span>, or buy{" "}
        <span className="font-mono tabular-nums">$5</span> GPU shares and earn
        real cash on Avalanche.
      </p>

      {/* Mobile-First CTA Stack */}
      <div className="mx-auto mt-6 flex w-full max-w-sm flex-col items-stretch justify-center gap-3 sm:mt-8 sm:max-w-none sm:flex-row sm:items-center">
        <Link
          href="/app"
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
        >
          <span>Login Right Now</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>

        <a
          href="#how-it-works"
          onClick={handleScrollToDemo}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#111114]/90 px-6 text-sm font-medium text-[#FAFAFA] backdrop-blur-[2px] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
        >
          <span>See How It Works</span>
          <ArrowDown
            className="h-4 w-4 shrink-0 text-[#A1A1AA]"
            aria-hidden="true"
          />
        </a>
      </div>
    </section>
  );
}
