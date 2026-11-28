"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { BlockchainBackground } from "@/components/landing/BlockchainBackground";
import { JudgesView } from "@/components/landing/JudgesView";
import {
  type LandingAudience,
  LandingHero,
} from "@/components/landing/LandingHero";
import { LandingNav } from "@/components/landing/LandingNav";
import { UsersView } from "@/components/landing/UsersView";

function LandingContent() {
  const searchParams = useSearchParams();
  const initialView: LandingAudience =
    searchParams.get("view") === "users" ? "users" : "judges";

  const [audience, setAudience] = React.useState<LandingAudience>(initialView);

  const handleSelectAudience = React.useCallback((next: LandingAudience) => {
    setAudience(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "users") {
        url.searchParams.set("view", "users");
      } else {
        url.searchParams.delete("view");
      }
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      <BlockchainBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <LandingNav />

        <main className="flex-1">
          <LandingHero
            audience={audience}
            onSelectAudience={handleSelectAudience}
          />

          <div className="mx-auto w-full max-w-6xl px-6 pb-16">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={audience}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                {audience === "judges" ? <JudgesView /> : <UsersView />}
              </motion.div>
            </AnimatePresence>

            {/* Compact Closing CTA Banner */}
            <section className="mt-12 rounded-2xl border border-[#27272A] bg-[#111114]/90 px-6 py-8 text-center backdrop-blur-[2px] sm:px-10 sm:py-10">
              <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                Ready to see it live on Avalanche Fuji?
              </h2>
              <p className="mx-auto mt-2.5 max-w-xl text-sm text-[#A1A1AA] sm:text-base">
                Try a{" "}
                <span className="font-mono font-medium text-[#FAFAFA] tabular">
                  $0.002
                </span>{" "}
                prompt, simulate load-shedding, or trade GPU shares in 10 seconds.
              </p>
              <div className="mt-6 flex justify-center">
                <Link
                  href="/app"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#E84142] px-7 text-sm font-medium text-white transition-colors hover:bg-[#D63334] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
                >
                  <span>Login Right Now</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </div>
        </main>

        <footer className="border-t border-[#27272A]/80 bg-[#09090B]/70 py-6 text-center text-xs text-[#71717A] backdrop-blur-[2px]">
          Compute402 • Avalanche Team1 Basecamp Pakistan (GIKI)
        </footer>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <React.Suspense
      fallback={<div className="min-h-screen bg-[#09090B]" />}
    >
      <LandingContent />
    </React.Suspense>
  );
}
