"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AvalancheValueSection } from "@/components/landing/AvalancheValueSection";
import { BlockchainBackground } from "@/components/landing/BlockchainBackground";
import { FeaturesGrid } from "@/components/landing/FeaturesGrid";
import { LandingFaq } from "@/components/landing/LandingFaq";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingNav } from "@/components/landing/LandingNav";
import { LiveSyncSandbox } from "@/components/landing/LiveSyncSandbox";
import { UsersValueSection } from "@/components/landing/UsersValueSection";

export default function LandingPage() {
  return (
    <div className="relative min-h-screen w-full overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <BlockchainBackground />

      <div className="relative z-10 flex min-h-screen w-full flex-col">
        {/* 1. Top Announcement Ribbon + Crisp Sticky Nav */}
        <LandingNav />

        <main className="w-full flex-1 overflow-x-hidden">
          {/* 2. High-Impact Conversion Hero (Dedicated Mobile Screen 1) */}
          <LandingHero />

          {/* 3. Signature Interactive Dual-Pane Sandbox */}
          <LiveSyncSandbox />

          {/* 4. Clean 6-Card Feature Grid */}
          <FeaturesGrid />

          {/* 5. Dedicated Full-Screen Section 1: Users, Hosts & GPU Traders */}
          <UsersValueSection />

          {/* 6. Dedicated Full-Screen Section 2: Avalanche Value & Scale */}
          <AvalancheValueSection />

          {/* 7. Clean 4-Item FAQ Accordion */}
          <LandingFaq />

          {/* 8. Closing Conversion Band */}
          <section className="flex min-h-[75svh] w-full flex-col justify-center border-t border-[#27272A]/60 px-4 py-14 sm:px-6 sm:py-20 md:min-h-0">
            <div className="mx-auto w-full max-w-4xl rounded-2xl border border-[#27272A] bg-[#111114]/95 p-6 text-center backdrop-blur-[2px] sm:p-10">
              <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                Ready to try the Airbnb of GPUs?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
                Lease GPUs hourly, test power-cut failover, or buy $5 shares on
                Fuji.
              </p>
              <div className="mx-auto mt-6 flex w-full max-w-sm justify-center sm:max-w-none">
                <Link
                  href="/app"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-8 text-sm font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:w-auto sm:text-base"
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
