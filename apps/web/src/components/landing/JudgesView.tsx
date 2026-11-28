"use client";

import * as React from "react";
import {
  Bot,
  Coins,
  Flame,
  GraduationCap,
  Landmark,
  Monitor,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react";

const MARKET_STATS = [
  {
    value: "2.37M+",
    label: "Pakistani Freelancers",
    detail: "$1.76B+ annual digital earnings blocked by card fees",
    accent: "text-[#FAFAFA]",
  },
  {
    value: "30,000+",
    label: "CS Graduates / Year",
    detail: "Inside a $4.6B IT export market needing cheap AI",
    accent: "text-[#FAFAFA]",
  },
  {
    value: "$0.25–$0.40",
    label: "Hourly RTX Compute",
    detail: "Sandboxed PyTorch/Jupyter training + $0.002 x402 inference",
    accent: "text-[#10B981]",
  },
  {
    value: "<1 sec",
    label: "Avalanche Finality",
    detail: "Sub-cent C-Chain fees make micro-escrow profitable",
    accent: "text-[#10B981]",
  },
];

const AVALANCHE_WINS = [
  {
    icon: Flame,
    iconColor: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "More On-Chain Volume & AVAX Burn",
    body: "Every AI prompt triggers Fuji/C-Chain escrow and settlement transactions, permanently burning AVAX gas at scale.",
  },
  {
    icon: ShieldCheck,
    iconColor: "text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/25",
    title: "Real AVAX Collateral Sink",
    body: "Every GPU host must lock 1.0+ AVAX as a slashable bond—tying real hardware supply directly to AVAX demand.",
  },
  {
    icon: Coins,
    iconColor: "text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25",
    title: "Yield-Bearing RWA & Stablecoins",
    body: "Turns idle student and cybercafe GPUs into fractional ERC-20 micro-equities streaming live USDC dividends.",
  },
];

const REVENUE_SPLIT = [
  {
    pct: "70%",
    role: "GPU Host",
    note: "Paid instantly after verified AI output",
    dotClass: "bg-[#FAFAFA]",
  },
  {
    pct: "25%",
    role: "GPU Shareholders",
    note: "Streams live in USDC via O(1) dividends",
    dotClass: "bg-[#10B981]",
  },
  {
    pct: "5%",
    role: "Protocol Treasury",
    note: "Self-sustaining revenue from day one",
    dotClass: "bg-[#F59E0B]",
  },
];

const REAL_WORLD_APPS = [
  {
    icon: GraduationCap,
    title: "University & Student AI Access",
    detail: "Pay pennies per prompt with zero foreign credit card.",
  },
  {
    icon: Bot,
    title: "Autonomous AI Agents",
    detail: "Drop-in @compute402/sdk lets bots pay other bots via HTTP 402.",
  },
  {
    icon: Monitor,
    title: "Cybercafe & Lab Monetization",
    detail: "Idle overnight RTX GPUs earn passive USDC.",
  },
  {
    icon: Landmark,
    title: "Fractional Hardware Investing",
    detail:
      "Anyone invests $5 in real compute yield, protected by milestone vesting and bond slashing.",
  },
];

const ONBOARDING_STEPS = [
  {
    icon: Zap,
    stage: "Today · Live Fuji Demo",
    title: "1-Click Demo Session Wallet",
    detail:
      "Judges & students run real Fuji x402 transactions immediately with zero wallet popups or seed phrases (or connect MetaMask / Core).",
  },
  {
    icon: Sparkles,
    stage: "Gasless Settlement",
    title: "EIP-3009 USDC + EIP-712 Ack",
    detail:
      "Users sign off-chain USDC ReceiveWithAuthorization & DeliveryAck payloads—zero native AVAX gas required from end users.",
  },
  {
    icon: Wallet,
    stage: "Mainnet Consumer Ramp",
    title: "Google Smart Wallet + PKR Ramp",
    detail:
      "Embedded Google Social Smart Wallet paired with a PVARA-licensed PKR on/off-ramp unlocks non-crypto students & freelancers.",
  },
];

const GRANT_MILESTONES = [
  {
    phase: "Days 1–15 · Audit & Launch",
    budget: "$3.0K",
    detail:
      "Smart contract audit, C-Chain mainnet deployment (1-arg Circle USDC swap), and embedded Google Social Smart Wallet + EIP-3009 gasless relay.",
  },
  {
    phase: "Days 16–40 · 4,000+ Wallets",
    budget: "$4.0K",
    detail:
      "$1 USDC student inference credits across GIKI, NUST, FAST & LUMS = 4,000+ active Avalanche wallets & 2,000,000+ settled C-Chain prompts.",
  },
  {
    phase: "Days 41–60 · 100 Campus GPUs",
    budget: "$3.0K",
    detail:
      "$30 host onboarding & uptime bounties to bootstrap 100 bonded campus & cybercafe RTX nodes locking 100+ AVAX on-chain.",
  },
];

export function JudgesView() {
  return (
    <div className="space-y-8">
      {/* Block A: The Market Opportunity */}
      <section aria-labelledby="judges-market-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="judges-market-heading"
            className="font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
          >
            The Market Opportunity
          </h2>
          <span className="font-mono text-[11px] text-[#71717A] tabular">
            Pakistan & Emerging AI Compute
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MARKET_STATS.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
            >
              <div
                className={`font-mono text-2xl font-semibold tracking-tight tabular sm:text-3xl ${stat.accent}`}
              >
                {stat.value}
              </div>
              <div className="mt-2 text-sm font-medium text-[#FAFAFA]">
                {stat.label}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                {stat.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Block B: How Avalanche Wins */}
      <section aria-labelledby="judges-avalanche-heading">
        <h2
          id="judges-avalanche-heading"
          className="mb-3 font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
        >
          How Avalanche Wins
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {AVALANCHE_WINS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
              >
                <div
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border ${card.iconColor}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight text-[#FAFAFA]">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                  {card.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Block C: Money, Unit Economics & Real-World Applications */}
      <section
        aria-label="Unit economics and real-world applications"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {/* Left Card: Simple Revenue Split */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-6">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
              Dual-Yield Revenue Split (Hourly Lease + x402)
            </h2>
            <p className="mt-1 text-xs text-[#71717A]">
              Both hourly GPU epochs and x402 prompts stream into the exact same O(1) dividend pool.
            </p>

            {/* 3-Part Horizontal Bar */}
            <div
              className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-[#18181B]"
              role="img"
              aria-label="Revenue split: 70% GPU Host, 25% GPU Shareholders, 5% Protocol Treasury"
            >
              <div className="h-full w-[70%] bg-[#FAFAFA]" />
              <div className="h-full w-[25%] bg-[#10B981]" />
              <div className="h-full w-[5%] bg-[#F59E0B]" />
            </div>

            <div className="mt-5 space-y-3">
              {REVENUE_SPLIT.map((row) => (
                <div
                  key={row.role}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#27272A]/80 bg-[#09090B]/60 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${row.dotClass}`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-sm font-semibold text-[#FAFAFA] tabular">
                      {row.pct}
                    </span>
                    <span className="text-sm font-medium text-[#FAFAFA]">
                      → {row.role}
                    </span>
                  </div>
                  <span className="text-right text-xs text-[#A1A1AA]">
                    {row.note}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#27272A] bg-[#18181B]/70 px-4 py-3 font-mono text-xs leading-relaxed text-[#A1A1AA] tabular-nums">
            <span className="font-medium text-[#10B981]">
              3 Treasury Fee Streams:
            </span>{" "}
            5% inference clearing · 2% GPU share IPO · 10% bond slash —
            100k daily prompts = $200/day volume &amp; $3,650+/yr clearing fees.
          </div>
        </div>

        {/* Right Card: Real-World Applications */}
        <div className="rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-6">
          <h2 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
            Real-World Applications
          </h2>
          <p className="mt-1 text-xs text-[#71717A]">
            Built for campuses, developers, and retail hardware investors.
          </p>

          <ul className="mt-5 space-y-3.5">
            {REAL_WORLD_APPS.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-xl border border-[#27272A]/80 bg-[#09090B]/60 p-3.5"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#27272A] bg-[#18181B] text-[#FAFAFA]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-sm font-medium text-[#FAFAFA]">
                      {item.title}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                      {item.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Block D: Zero-Crypto Consumer Onboarding Path */}
      <section aria-labelledby="judges-onboarding-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="judges-onboarding-heading"
            className="font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
          >
            Non-Crypto Onboarding Path
          </h2>
          <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
            Zero Seed Phrases · Gasless USDC · Local PKR Rails
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {ONBOARDING_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#27272A] bg-[#18181B] text-[#E84142]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[#A1A1AA] tabular-nums">
                    {step.stage}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold tracking-tight text-[#FAFAFA]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                  {step.detail}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Block E: Scope & $10,000 60-Day Mainnet Rollout */}
      <section aria-labelledby="judges-grant-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="judges-grant-heading"
            className="font-mono text-xs font-medium uppercase tracking-wider text-[#71717A]"
          >
            Scope &amp; $10,000 Mainnet Rollout
          </h2>
          <span className="rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#10B981] tabular-nums">
            60-Day C-Chain Mainnet Plan
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {GRANT_MILESTONES.map((milestone) => (
            <div
              key={milestone.phase}
              className="rounded-2xl border border-[#27272A] bg-[#111114]/90 backdrop-blur-[2px] p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#FAFAFA]">
                  {milestone.phase}
                </span>
                <span className="rounded-lg border border-[#27272A] bg-[#18181B] px-2.5 py-1 font-mono text-xs font-semibold text-[#10B981] tabular-nums">
                  {milestone.budget}
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
                {milestone.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
