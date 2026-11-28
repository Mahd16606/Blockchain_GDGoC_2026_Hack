"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Coins,
  Copy,
  Cpu,
  Gavel,
  PieChart,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { type AppTab, useCompute402 } from "@/context/Compute402Context";

interface FactCard {
  id: string;
  tab: AppTab;
  title: string;
  headline: string;
  ctaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  bullets: string[];
}

const TLDR_STEPS = [
  {
    num: "01",
    title: "Start in 1 Click",
    body: "Demo Mode is ready now—or connect MetaMask or Core Wallet.",
  },
  {
    num: "02",
    title: "Rent, Prompt, or Own",
    body: "Lease RTX GPUs hourly, run $0.002 prompts, or buy $5 shares.",
  },
  {
    num: "03",
    title: "Protected by Escrow",
    body: "Unused lease hours and power cuts refund automatically on Avalanche.",
  },
];

const KEY_FACT_CARDS: FactCard[] = [
  {
    id: "lease",
    tab: "lease",
    title: "Hourly GPU Lease",
    headline: "Rent RTX 4090s at $0.25/hr—65% below cloud.",
    ctaLabel: "Open GPU Lease",
    icon: Cpu,
    iconClass: "border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142]",
    bullets: [
      "Pick 1h, 4h, 8h, or 24h",
      "Instant SSH access once escrow locks",
      "Stop early for 100% unused refund",
    ],
  },
  {
    id: "x402",
    tab: "playground",
    title: "x402 Escrow & 8s Refund",
    headline: "Pay $0.002 per AI prompt with zero subscriptions.",
    ctaLabel: "Open AI Chat",
    icon: Zap,
    iconClass: "border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#F59E0B]",
    bullets: [
      "Funds lock in an 8s Fuji escrow",
      "Power cuts reroute under 2 seconds",
      "Failed nodes auto-refund 100% USDC",
    ],
  },
  {
    id: "slashing",
    tab: "market",
    title: "1.0 AVAX Slashing",
    headline: "Hosts lock 1.0+ AVAX collateral for strict uptime.",
    ctaLabel: "View Slash Guard",
    icon: Gavel,
    iconClass: "border-[#F43F5E]/35 bg-[#F43F5E]/12 text-[#F43F5E]",
    bullets: [
      "3 consecutive failures unlock bond slashing",
      "Slashed AVAX pays straight to shareholders",
      "Unvested capital can be clawed back",
    ],
  },
  {
    id: "split",
    tab: "market",
    title: "70 / 25 / 5 Split",
    headline: "Every lease and prompt splits automatically on-chain.",
    ctaLabel: "Open GPU Market",
    icon: PieChart,
    iconClass: "border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]",
    bullets: [
      "70% goes directly to the GPU host",
      "25% streams live to $5 shareholders",
      "5% funds protocol treasury & gas",
    ],
  },
  {
    id: "shares",
    tab: "market",
    title: "$5 GPU Shares",
    headline: "Own fractional RTX hardware and claim live USDC.",
    ctaLabel: "Buy $5 Shares",
    icon: Coins,
    iconClass: "border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]",
    bullets: [
      "Start with just $5 USDC per rig",
      "Zero lockups—click Claim All anytime",
      "Milestone vesting prevents host rug-pulls",
    ],
  },
  {
    id: "sdk",
    tab: "host",
    title: "SDK Quickstart",
    headline: "Plug GPU leasing and x402 billing into any app.",
    ctaLabel: "Open Host & SDK",
    icon: Terminal,
    iconClass: "border-[#3F3F46] bg-[#18181B] text-[#FAFAFA]",
    bullets: [
      "Install via npm i @compute402/sdk",
      "3-line Express HTTP 402 middleware",
      "Programmatic hourly leases for AI agents",
    ],
  },
];

const SDK_INSTALL_CMD = "npm i @compute402/sdk";

const SDK_SNIPPET = `import { Compute402Client } from "@compute402/sdk";

const client = new Compute402Client({ privateKey: process.env.AGENT_KEY });
const lease = await client.startGpuLease({
  nodeId: 2,
  hours: 4,
  workloadType: "PyTorch LoRA Fine-Tune",
});
console.log(lease.sshCommand, lease.snowtraceUrl);`;

interface DocsViewProps {
  /** When true (e.g., on public /docs), section CTAs jump straight into /app on the chosen tab. */
  navigateToApp?: boolean;
}

export function DocsView({ navigateToApp = false }: DocsViewProps) {
  const router = useRouter();
  const { setActiveTab } = useCompute402();
  const [copiedSdk, setCopiedSdk] = React.useState(false);

  const handleOpenTab = React.useCallback(
    (tab: AppTab) => {
      setActiveTab(tab);
      if (navigateToApp) {
        router.push("/app");
      }
    },
    [navigateToApp, router, setActiveTab]
  );

  const handleCopySdk = async () => {
    try {
      await navigator.clipboard.writeText(SDK_SNIPPET);
      setCopiedSdk(true);
      toast.success("SDK snippet copied");
      setTimeout(() => setCopiedSdk(false), 1800);
    } catch {
      toast.info("Copy manually from the code box");
    }
  };

  return (
    <div className="space-y-10 pb-8 sm:space-y-12">
      {/* 1. TL;DR in 30 Seconds */}
      <section
        id="docs-tldr"
        className="scroll-mt-32 rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E84142]/35 bg-[#E84142]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E84142]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              TL;DR in 30 Seconds
            </span>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
              How SERAC Works
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
              Rent idle RTX GPUs for 65% less, or earn live USDC from $5 GPU
              shares.
            </p>
          </div>

          <div className="hidden rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-[#A1A1AA] md:block">
            <div className="text-[10px] uppercase tracking-wider text-[#71717A]">
              App Shortcuts
            </div>
            <div className="mt-1 text-[#FAFAFA]">
              1 Lease · 2 Chat · 3 Market · 4 Host · 5 Docs
            </div>
          </div>
        </div>

        {/* 3 Simple Numbered Steps */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {TLDR_STEPS.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-[#27272A] bg-[#09090B] p-4"
            >
              <span className="inline-flex rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#10B981] tabular-nums">
                STEP {step.num}
              </span>
              <h2 className="mt-2.5 text-sm font-semibold text-[#FAFAFA]">
                {step.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Simple Key-Fact Cards */}
      <section
        id="docs-facts"
        aria-labelledby="docs-facts-heading"
        className="scroll-mt-32 space-y-5"
      >
        <div>
          <h2
            id="docs-facts-heading"
            className="text-lg font-semibold tracking-tight text-[#FAFAFA] sm:text-xl"
          >
            Core Concepts at a Glance
          </h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Everything important in plain English—no jargon required.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {KEY_FACT_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.id}
                className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111114] p-5"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${card.iconClass}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
                      {card.title}
                    </h3>
                  </div>

                  <p className="mt-3 text-sm font-medium leading-snug text-[#E4E4E7]">
                    {card.headline}
                  </p>

                  <ul className="mt-3.5 space-y-2">
                    {card.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2 text-xs leading-relaxed text-[#A1A1AA]"
                      >
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                          aria-hidden="true"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenTab(card.tab)}
                  className="mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-xs font-semibold text-[#FAFAFA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B]"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#E84142]"
                    aria-hidden="true"
                  />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Visual 70/25/5 Split Strip */}
      <section className="rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#FAFAFA]">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            <span>Automatic Revenue Split on Avalanche</span>
          </div>
          <span className="font-mono text-xs text-[#A1A1AA]">
            100% C-Chain gas burn
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 text-center font-mono">
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3">
            <div className="text-lg font-bold text-[#FAFAFA] tabular-nums sm:text-xl">
              70%
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1AA]">GPU Host</div>
          </div>
          <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 p-3">
            <div className="text-lg font-bold text-[#10B981] tabular-nums sm:text-xl">
              25%
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1AA]">
              Shareholders
            </div>
          </div>
          <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3">
            <div className="text-lg font-bold text-[#F59E0B] tabular-nums sm:text-xl">
              5%
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1AA]">Treasury</div>
          </div>
        </div>
      </section>

      {/* 4. Progressive Disclosure: Collapsible Technical Details */}
      <section
        id="docs-specs"
        aria-labelledby="docs-specs-heading"
        className="scroll-mt-32 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-[#E84142]" aria-hidden="true" />
          <h2
            id="docs-specs-heading"
            className="text-lg font-semibold tracking-tight text-[#FAFAFA] sm:text-xl"
          >
            Read Technical Details
          </h2>
        </div>
        <p className="text-sm text-[#A1A1AA]">
          Expand any section below for contract architecture, x402 signatures,
          and SDK setup.
        </p>

        <div className="rounded-2xl border border-[#27272A] bg-[#111114] px-4 sm:px-6">
          <Accordion type="multiple">
            <AccordionItem value="contracts">
              <AccordionTrigger className="min-h-[54px] py-4 text-sm font-medium text-[#FAFAFA]">
                Smart Contract Architecture (Avalanche Fuji)
              </AccordionTrigger>
              <AccordionContent className="space-y-3 pb-5 text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
                <ul className="space-y-2">
                  <li>
                    <code className="font-mono text-[#FAFAFA]">
                      SeracEscrowRouter
                    </code>{" "}
                    — Holds hourly GPU lease USDC and settles 15-minute mainnet
                    epochs (compressed to 10s on Fuji demo).
                  </li>
                  <li>
                    <code className="font-mono text-[#FAFAFA]">
                      Compute402Router
                    </code>{" "}
                    — Enforces HTTP 402 $0.002 micro-escrows with an 8-second
                    TTL and permissionless{" "}
                    <code className="font-mono text-[#10B981]">
                      refundExpired()
                    </code>
                    .
                  </li>
                  <li>
                    <code className="font-mono text-[#FAFAFA]">
                      NodeRevenueToken
                    </code>{" "}
                    — O(1) dividend accumulator streaming 25% of every job to $5
                    fractional GPU shareholders with zero lockups.
                  </li>
                  <li>
                    <code className="font-mono text-[#FAFAFA]">
                      NodeRegistry
                    </code>{" "}
                    — Custodies 1.0+ AVAX host reliability bonds, tracks
                    consecutive failures, and unlocks slashing at 3/3 strikes.
                  </li>
                </ul>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="x402-eip712">
              <AccordionTrigger className="min-h-[54px] py-4 text-sm font-medium text-[#FAFAFA]">
                HTTP 402 &amp; EIP-712 Payment Flow
              </AccordionTrigger>
              <AccordionContent className="space-y-3 pb-5 text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
                <ol className="list-decimal space-y-2 pl-4">
                  <li>
                    Client calls inference endpoint and receives{" "}
                    <code className="font-mono text-[#F59E0B]">
                      402 Payment Required
                    </code>{" "}
                    with USDC quote, nodeId, and 8s expiry nonce.
                  </li>
                  <li>
                    Wallet signs EIP-712 authorization and locks $0.002 USDC in{" "}
                    <code className="font-mono text-[#FAFAFA]">
                      lockEscrow()
                    </code>{" "}
                    on Avalanche Fuji.
                  </li>
                  <li>
                    If the node delivers a verified completion hash,{" "}
                    <code className="font-mono text-[#10B981]">capture()</code>{" "}
                    executes the 70/25/5 split atomically.
                  </li>
                  <li>
                    If grid power drops, the router fails over to a healthy GPU
                    under 2s and refunds the timed-out escrow after 8s.
                  </li>
                </ol>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="vesting-slashing">
              <AccordionTrigger className="min-h-[54px] py-4 text-sm font-medium text-[#FAFAFA]">
                Milestone Vesting &amp; Bond Slashing Rules
              </AccordionTrigger>
              <AccordionContent className="space-y-3 pb-5 text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
                <ul className="space-y-2">
                  <li>
                    <strong className="text-[#FAFAFA]">
                      Milestone Vesting:
                    </strong>{" "}
                    Raised GPU IPO capital stays locked in escrow and vests
                    +25% per completed compute epoch.
                  </li>
                  <li>
                    <strong className="text-[#FAFAFA]">
                      3/3 Strike Slash:
                    </strong>{" "}
                    After 3 consecutive timeouts, anyone can call{" "}
                    <code className="font-mono text-[#F43F5E]">
                      slashNode()
                    </code>{" "}
                    to distribute the host&apos;s 1.0+ AVAX bond to
                    shareholders.
                  </li>
                  <li>
                    <strong className="text-[#FAFAFA]">
                      Unvested Clawback:
                    </strong>{" "}
                    Shareholders can reclaim all unvested USDC immediately after
                    a host slash.
                  </li>
                </ul>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="sdk-code">
              <AccordionTrigger className="min-h-[54px] py-4 text-sm font-medium text-[#FAFAFA]">
                SDK Installation &amp; Code Example
              </AccordionTrigger>
              <AccordionContent className="space-y-3 pb-5">
                <div className="max-w-full overflow-x-auto rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-[#FAFAFA]">
                  <code>
                    <span className="select-none text-[#71717A]">$ </span>
                    {SDK_INSTALL_CMD}
                  </code>
                </div>

                <div className="max-w-full overflow-hidden rounded-xl border border-[#27272A] bg-[#09090B]">
                  <div className="flex items-center justify-between gap-2 border-b border-[#27272A] px-3.5 py-2">
                    <span className="font-mono text-[11px] text-[#A1A1AA]">
                      lease.ts
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopySdk()}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#111114] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                    >
                      {copiedSdk ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          <span className="text-[#10B981]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="max-w-full overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#E4E4E7]">
                    <code>{SDK_SNIPPET}</code>
                  </pre>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </section>
    </div>
  );
}
