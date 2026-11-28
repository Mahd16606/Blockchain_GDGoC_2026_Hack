"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ANCHORS = [
  { id: "sandbox", label: "See it in Action" },
  { id: "features", label: "Features" },
  { id: "value", label: "Avalanche & Pricing" },
  { id: "faq", label: "FAQ" },
];

export function LandingNav() {
  const pathname = usePathname();
  const isDocsPage = pathname === "/docs";

  const handleAnchorClick = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
      const target = document.getElementById(id);
      if (!target) return; // Allows normal navigation to /#<id> from /docs
      event.preventDefault();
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
    <>
      {/* Slim Top Announcement Ribbon */}
      <div className="border-b border-[#E84142]/25 bg-[#E84142]/10 px-4 py-2 text-center backdrop-blur-[2px]">
        <p className="mx-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-[#FAFAFA] sm:text-sm">
          <span>
            Live on Avalanche Fuji Testnet — Rent dedicated RTX GPUs for 65%
            less than cloud
          </span>
          <Link
            href="/app"
            className="inline-flex items-center font-semibold text-[#E84142] underline-offset-4 transition-colors hover:text-[#FAFAFA] hover:underline"
          >
            Login →
          </Link>
        </p>
      </div>

      {/* Crisp Sticky Navbar */}
      <header className="sticky top-0 z-40 h-14 border-b border-[#27272A]/80 bg-[#09090B]/90 backdrop-blur-md sm:h-16">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          {/* Left: Faceted SERAC Mark + Wordmark */}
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
          </Link>

          {/* Center: Clean Section Anchor Links + Docs Tab (Desktop) */}
          <nav
            aria-label="Landing page sections"
            className="hidden items-center gap-6 text-sm text-[#A1A1AA] md:flex"
          >
            {NAV_ANCHORS.map((item) => (
              <Link
                key={item.id}
                href={`/#${item.id}`}
                onClick={(e) => handleAnchorClick(e, item.id)}
                className="rounded-sm transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/docs"
              aria-current={isDocsPage ? "page" : undefined}
              className={cn(
                "rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70",
                isDocsPage
                  ? "font-semibold text-[#FAFAFA]"
                  : "text-[#A1A1AA] hover:text-[#FAFAFA]"
              )}
            >
              Docs
            </Link>
          </nav>

          {/* Right: Mobile Docs Link + Primary Avalanche Red CTA */}
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/docs"
              aria-current={isDocsPage ? "page" : undefined}
              className={cn(
                "inline-flex min-h-[38px] items-center rounded-full border px-3 text-xs font-medium transition-colors md:hidden",
                isDocsPage
                  ? "border-[#3F3F46] bg-[#18181B] text-[#FAFAFA]"
                  : "border-[#27272A] bg-[#111114] text-[#A1A1AA] hover:text-[#FAFAFA]"
              )}
            >
              Docs
            </Link>

            <Link
              href="/app"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E84142] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:gap-2 sm:px-5 sm:text-sm"
            >
              <span>Login Right Now</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
