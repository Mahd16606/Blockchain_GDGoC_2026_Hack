"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DocsView } from "@/components/docs/DocsView";
import { BlockchainBackground } from "@/components/landing/BlockchainBackground";
import { LandingNav } from "@/components/landing/LandingNav";

const DOC_JUMPS = [
  { href: "#docs-tldr", label: "30s TL;DR" },
  { href: "#docs-facts", label: "Key Facts" },
  { href: "#docs-specs", label: "Tech Specs" },
];

export default function PublicDocsPage() {
  return (
    <div className="relative min-h-screen w-full overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <BlockchainBackground />

      <div className="relative z-10 flex min-h-screen w-full flex-col">
        <LandingNav />

        {/* Sticky Mobile Section Jump & Back-to-App Bar */}
        <div className="sticky top-14 z-30 border-b border-[#27272A]/80 bg-[#09090B]/95 backdrop-blur-md sm:top-16">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Link
                href="/"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[#27272A] bg-[#111114] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xs:inline sm:inline">Home</span>
              </Link>

              {DOC_JUMPS.map((jump) => (
                <a
                  key={jump.href}
                  href={jump.href}
                  className="inline-flex min-h-[36px] shrink-0 items-center rounded-lg border border-[#27272A]/80 bg-[#111114] px-2.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
                >
                  {jump.label}
                </a>
              ))}
            </div>

            <Link
              href="/app"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#E84142] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#D63334]"
            >
              <span>Open App</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
          <DocsView navigateToApp />
        </main>

        <footer className="border-t border-[#27272A]/80 bg-[#09090B]/70 px-4 py-6 text-center text-xs text-[#71717A] backdrop-blur-[2px]">
          SERAC • Airbnb of GPUs on Avalanche
        </footer>
      </div>
    </div>
  );
}
