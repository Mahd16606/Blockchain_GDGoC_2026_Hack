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
      "SERAC turns idle local RTX laptops and university lab GPUs into rentable cloud hardware on Avalanche. Renters lock USDC in an on-chain escrow to lease dedicated GPUs by the hour (or run $0.002 AI prompts), while 70% pays the GPU host, 25% streams live to fractional GPU shareholders, and 5% funds the protocol treasury.",
  },
  {
    id: "power-cut",
    question:
      "What happens if a GPU loses electricity or internet mid-job?",
    answer:
      "Every job is guarded by Avalanche smart-contract escrows. For AI prompts, dropped nodes automatically reroute to a healthy backup GPU in under 2 seconds and auto-refund 100% of your USDC after the 8-second TTL. For hourly leases, you can stop anytime or claim a 100% refund on all unused time—and the host receives a failure strike.",
  },
  {
    id: "shareholder-safety",
    question:
      "How do $5 GPU shareholders earn money and stay safe from rug-pulls?",
    answer:
      "Anyone can buy $5 fractional GPU shares (NodeRevenueToken) and claim real USDC cash dividends from every hourly lease and prompt with zero lockups. Host capital only unlocks via milestone vesting as real compute completes, and every host locks a slashable 1.0+ AVAX reliability bond that pays out to shareholders if a host fails 3 times in a row.",
  },
  {
    id: "avalanche-profit",
    question:
      "How does SERAC create real profit and growth for Avalanche?",
    answer:
      "Avalanche C-Chain permanently burns 100% of transaction fees from every hourly lease escrow, epoch settlement, x402 prompt, and dividend claim. On top of nonstop AVAX burn, every GPU host locks 1.0+ AVAX as collateral—creating direct AVAX demand and real USDC yield-bearing RWA TVL.",
  },
];

export function LandingFaq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 sm:px-6"
    >
      <h2
        id="faq-heading"
        className="text-center text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl"
      >
        Frequently Asked Questions
      </h2>

      <div className="mt-6 rounded-2xl border border-[#27272A] bg-[#111114]/95 px-4 backdrop-blur-[2px] sm:px-6">
        <Accordion type="single" collapsible defaultValue="how-it-works">
          {FAQ_ITEMS.map((item) => (
            <AccordionItem key={item.id} value={item.id}>
              <AccordionTrigger className="min-h-[52px] py-4 text-sm font-medium sm:text-base">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-sm leading-relaxed text-[#A1A1AA]">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
