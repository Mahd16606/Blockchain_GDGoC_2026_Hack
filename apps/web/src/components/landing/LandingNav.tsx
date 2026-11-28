"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function LandingNav() {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#27272A]/80 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-4 px-6">
        <Link
          href="/"
          className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142] transition-colors group-hover:bg-[#E84142]/18">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 1.75L13.75 12.25H2.25L8 1.75Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <circle cx="8" cy="9.5" r="1.4" fill="currentColor" />
            </svg>
          </span>
          <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
            Compute402
          </span>
          <span className="hidden rounded-md border border-[#27272A] bg-[#111114] px-2 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA] sm:inline-flex">
            Avalanche Fuji
          </span>
        </Link>

        <Link
          href="/app"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#E84142] px-5 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
        >
          <span>Login Right Now</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
