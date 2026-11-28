"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Flame,
  HelpCircle,
  LayoutGrid,
  Menu,
  Users,
  Zap,
} from "lucide-react";
import { MobileNavDrawer } from "@/components/shell/MobileNavDrawer";
import { cn } from "@/lib/utils";

const NAV_ANCHORS = [
  { id: "sandbox", label: "See it in Action", subtitle: "Live escrow sandbox", icon: Zap },
  { id: "features", label: "Features", subtitle: "6 core guarantees", icon: LayoutGrid },
  { id: "for-users", label: "For Users", subtitle: "Save 65% or earn USDC", icon: Users },
  { id: "for-avalanche", label: "For Avalanche", subtitle: "AVAX burn & RWA scale", icon: Flame },
  { id: "faq", label: "FAQ", subtitle: "Quick plain answers", icon: HelpCircle },
];

export function LandingNav() {
  const pathname = usePathname();
  const isDocsPage = pathname === "/docs";
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const handleAnchorClick = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
      setDrawerOpen(false);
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
            Live on Avalanche Fuji — Rent RTX GPUs for 65% less than cloud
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
          {/* Left: Mobile Hamburger + SERAC Mark */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#27272A] bg-[#111114] text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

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
          </div>

          {/* Center: Clean Section Anchor Links + Docs Tab (Desktop) */}
          <nav
            aria-label="Landing page sections"
            className="hidden items-center gap-4 text-sm text-[#A1A1AA] md:flex lg:gap-6"
          >
            {NAV_ANCHORS.map((item) => (
              <Link
                key={item.id}
                href={`/#${item.id}`}
                onClick={(e) => handleAnchorClick(e, item.id)}
                className="whitespace-nowrap rounded-sm transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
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

          {/* Right: Primary Avalanche Red CTA */}
          <div className="flex shrink-0 items-center">
            <Link
              href="/app"
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E84142] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 sm:gap-2 sm:px-5 sm:text-sm"
            >
              <span>Login Right Now</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Landing Mobile Slide-Over Drawer */}
      <MobileNavDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="SERAC"
        networkLabel="Airbnb of GPUs • Fuji"
        footer={
          <Link
            href="/app"
            onClick={() => setDrawerOpen(false)}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#E84142] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#D63334]"
          >
            <span>Login Right Now</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      >
        <nav aria-label="Mobile landing navigation" className="space-y-2">
          <p className="px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
            Explore SERAC
          </p>

          {NAV_ANCHORS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                href={`/#${item.id}`}
                onClick={(e) => handleAnchorClick(e, item.id)}
                className="flex min-h-[54px] items-center gap-3 rounded-xl border border-[#27272A]/80 bg-[#111114] px-3.5 py-2.5 transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#27272A] bg-[#09090B] text-[#A1A1AA]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#FAFAFA]">
                    {item.label}
                  </div>
                  <div className="truncate text-[11px] text-[#A1A1AA]">
                    {item.subtitle}
                  </div>
                </div>
              </Link>
            );
          })}

          <Link
            href="/docs"
            onClick={() => setDrawerOpen(false)}
            aria-current={isDocsPage ? "page" : undefined}
            className={cn(
              "flex min-h-[54px] items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors",
              isDocsPage
                ? "border-[#E84142]/55 bg-[#E84142]/12 text-[#FAFAFA]"
                : "border-[#27272A]/80 bg-[#111114] text-[#FAFAFA] hover:border-[#3F3F46] hover:bg-[#18181B]"
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
                isDocsPage
                  ? "border-[#E84142]/45 bg-[#E84142]/20 text-[#E84142]"
                  : "border-[#27272A] bg-[#09090B] text-[#A1A1AA]"
              )}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#FAFAFA]">
                Docs
              </div>
              <div className="truncate text-[11px] text-[#A1A1AA]">
                30-second guide &amp; specs
              </div>
            </div>
          </Link>
        </nav>
      </MobileNavDrawer>
    </>
  );
}
