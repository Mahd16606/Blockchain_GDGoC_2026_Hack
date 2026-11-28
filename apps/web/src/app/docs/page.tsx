"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DocsView } from "@/components/docs/DocsView";
import { BlockchainBackground } from "@/components/landing/BlockchainBackground";
import { LandingNav } from "@/components/landing/LandingNav";

export default function PublicDocsPage() {
  return (
    <div className="relative min-h-screen w-full overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <BlockchainBackground />

      <div className="relative z-10 flex min-h-screen w-full flex-col">
        <LandingNav />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>

            <Link
              href="/app"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#E84142] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#D63334]"
            >
              <span>Launch App Now</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <DocsView navigateToApp />
        </main>

        <footer className="border-t border-[#27272A]/80 bg-[#09090B]/70 px-4 py-6 text-center text-xs text-[#71717A] backdrop-blur-[2px]">
          SERAC • Airbnb of GPUs on Avalanche
        </footer>
      </div>
    </div>
  );
}
