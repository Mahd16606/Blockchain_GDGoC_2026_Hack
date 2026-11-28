"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function LandingNav() {
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-[#27272A]/80 bg-[#09090B]/90 backdrop-blur-md sm:h-16">
      <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
        <Link
          href="/"
          className="group inline-flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:gap-2.5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142] transition-colors group-hover:bg-[#E84142]/18">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M1.75 12.75L6.5 3L9.4 8.35L11.2 5.65L14.25 12.75H1.75Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M6.5 3L7.85 12.75"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeOpacity="0.65"
              />
            </svg>
          </span>
          <span className="truncate text-sm font-semibold tracking-wide text-[#FAFAFA]">
            SERAC
          </span>
          <span className="hidden rounded-md border border-[#27272A] bg-[#111114] px-2 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA] sm:inline-flex">
            Avalanche Fuji
          </span>
        </Link>

        <Link
          href="/app"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E84142] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:gap-2 sm:px-5 sm:text-sm"
        >
          <span>Login Right Now</span>
          <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
