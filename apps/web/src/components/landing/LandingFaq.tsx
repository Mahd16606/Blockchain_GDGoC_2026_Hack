"use client";

import * as React from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQ_ITEMS = [
  {
    id: "how-it-works",
    question: "How does SERAC work?",
    answer:
      "SERAC lets you rent idle local RTX GPUs hourly or run $0.002 AI prompts via Avalanche escrow. Every payment splits automatically: 70% to the GPU host, 25% to shareholders, and 5% to treasury.",
  },
  {
    id: "power-cut",
    question: "What happens if a GPU loses power mid-job?",
    answer:
      "AI prompts reroute to a backup GPU in under 2 seconds and auto-refund after the 8-second escrow timer. Hourly leases let you stop anytime and get 100% of unused time refunded.",
  },
  {
    id: "shareholder-safety",
    question: "How do $5 GPU shareholders earn safely?",
    answer:
      "Shareholders claim live USDC dividends from every lease and prompt with zero lockups. Host funds unlock via milestone vesting, and 3 failures let anyone slash the host's 1.0 AVAX bond.",
  },
  {
    id: "avalanche-profit",
    question: "How does SERAC grow Avalanche?",
    answer:
      "Avalanche C-Chain burns 100% of gas fees from every lease, prompt, and dividend claim. Plus, every new GPU locks a 1.0+ AVAX bond, creating direct AVAX demand and real RWA TVL.",
  },
];

export function LandingFaq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="flex min-h-[85svh] w-full scroll-mt-16 flex-col justify-center border-t border-[#27272A]/60 px-4 py-14 sm:px-6 sm:py-20 md:min-h-0"
    >
      <div className="mx-auto w-full max-w-3xl">
        <h2
          id="faq-heading"
          className="text-center text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl"
        >
          Frequently Asked Questions
        </h2>
        <p className="mt-2 text-center text-sm text-[#A1A1AA]">
          Quick, plain-English answers. Tap any question to expand.
        </p>

        <div className="mt-6 rounded-2xl border border-[#27272A] bg-[#111114]/95 px-4 backdrop-blur-[2px] sm:px-6">
          <Accordion type="single" collapsible>
            {FAQ_ITEMS.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger className="min-h-[54px] py-4 text-sm font-medium sm:text-base">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="pb-4 text-sm leading-relaxed text-[#A1A1AA]">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
