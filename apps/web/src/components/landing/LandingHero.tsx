"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Zap } from "lucide-react";

const TRUST_ITEMS = [
  "8s Escrow Auto-Refund",
  "Zero Foreign Credit Card",
  "1.0 AVAX Slash Protection",
];

export function LandingHero() {
  const handleScrollToSandbox = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      const target = document.getElementById("sandbox");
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
    <section className="mx-auto w-full max-w-4xl px-4 pb-10 pt-8 text-center sm:px-6 sm:pb-14 sm:pt-14">
      {/* Red Warning Callout (Directly Above Headline) */}
      <div className="mx-auto flex max-w-2xl justify-center">
        <p className="inline-flex items-start gap-2 rounded-xl border border-[#F43F5E]/35 bg-[#F43F5E]/10 px-3.5 py-2 text-left sm:items-center sm:text-center">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#F43F5E] sm:mt-0"
            aria-hidden="true"
          />
          <span className="text-xs font-medium leading-relaxed text-[#FDA4AF] sm:text-sm">
            Cloud GPUs are expensive and hard to access—while thousands of local
            RTX GPUs sit idle overnight.
          </span>
        </p>
      </div>

      {/* Primary Display Headline */}
      <h1 className="mx-auto mt-5 max-w-4xl text-4xl font-bold leading-[1.06] tracking-tight text-[#FAFAFA] sm:text-6xl lg:text-7xl">
        AIRBNB OF GPU&apos;S
      </h1>

      {/* Solution Subtext */}
      <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-relaxed text-[#E4E4E7] sm:text-lg">
        Rent dedicated GPUs by the hour for{" "}
        <span className="text-[#10B981]">65% less</span>, or buy{" "}
        <span className="font-mono tabular-nums">$5</span> GPU shares and earn
        real cash on Avalanche.
      </p>

      {/* Dual CTA Row */}
      <div className="mx-auto mt-7 flex w-full max-w-sm flex-col items-stretch justify-center gap-3 sm:max-w-none sm:flex-row sm:items-center">
        <Link
          href="/app"
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto sm:text-base"
        >
          <span>Login Right Now</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>

        <a
          href="#sandbox"
          onClick={handleScrollToSandbox}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#3F3F46] bg-[#111114]/90 px-6 text-sm font-medium text-[#FAFAFA] backdrop-blur-[2px] transition-colors hover:border-[#52525B] hover:bg-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
        >
          <Zap className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
          <span>See On-Chain Sync in Action</span>
        </a>
      </div>

      {/* 3-Item Trust Strip */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#A1A1AA] sm:text-sm">
        {TRUST_ITEMS.map((item) => (
          <span key={item} className="inline-flex items-center gap-1.5">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#10B981]"
              aria-hidden="true"
            />
            <span>{item}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
