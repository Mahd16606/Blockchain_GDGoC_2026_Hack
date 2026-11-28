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
    <div className="relative min-h-screen w-full overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <BlockchainBackground />

      <div className="relative z-10 flex min-h-screen w-full flex-col">
        <LandingNav />

        <main className="w-full flex-1 space-y-10 overflow-x-hidden pb-12 sm:space-y-16 sm:pb-16">
          {/* Sections 1 & 2: Simplified 1-Line Problem + 1-Line Solution Hero */}
          <LandingHero />

          {/* Section 3: Interactive "How It Works" Live Demo */}
          <InteractiveDemoSection />

          {/* Section 4: Why Avalanche Profits & Why Users Pay Less */}
          <ValueComparisonSection />

          {/* Compact Closing CTA Banner */}
          <section className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <div className="rounded-2xl border border-[#27272A] bg-[#111114]/90 px-4 py-7 text-center backdrop-blur-[2px] sm:px-10 sm:py-10">
              <h2 className="text-lg font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
                Ready to lease a GPU, run AI, or earn live USDC dividends?
              </h2>
              <div className="mx-auto mt-5 flex w-full max-w-sm justify-center sm:mt-6 sm:max-w-none">
                <Link
                  href="/app"
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto"
                >
                  <span>Login Right Now</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-[#27272A]/80 bg-[#09090B]/70 px-4 py-6 text-center text-xs text-[#71717A] backdrop-blur-[2px]">
          SERAC • Airbnb of GPUs on Avalanche
        </footer>
      </div>
    </div>
  );
}
