"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BlockchainBackground } from "@/components/landing/BlockchainBackground";
import { InteractiveDemoSection } from "@/components/landing/InteractiveDemoSection";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingNav } from "@/components/landing/LandingNav";
import { ValueComparisonSection } from "@/components/landing/ValueComparisonSection";

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <BlockchainBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <LandingNav />

        <main className="flex-1">
          {/* Sections 1 & 2: 1-Line Problem + 1-Line Solution Hero */}
          <LandingHero />

          {/* Section 3: Interactive "How It Works" Live Demo */}
          <InteractiveDemoSection />

          {/* Section 4: Why Avalanche Profits & Why Users Pay Less */}
          <ValueComparisonSection />

          {/* Compact Closing CTA Banner */}
          <section className="mx-auto w-full max-w-5xl px-6 pb-16">
            <div className="rounded-2xl border border-[#27272A] bg-[#111114]/90 px-6 py-8 text-center backdrop-blur-[2px] sm:px-10 sm:py-10">
              <h2 className="text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
                Ready to lease a GPU, run AI, or earn live USDC dividends?
              </h2>
              <div className="mt-6 flex justify-center">
                <Link
                  href="/app"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
                >
                  <span>Login Right Now</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-[#27272A]/80 bg-[#09090B]/70 py-6 text-center text-xs text-[#71717A] backdrop-blur-[2px]">
          Compute402 • Hourly GPU RWA &amp; x402 Compute on Avalanche
        </footer>
      </div>
    </div>
  );
}
