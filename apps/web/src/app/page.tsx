"use client";

import * as React from "react";
import {
  Cpu,
  Plus,
  Power,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCompute402 } from "@/context/Compute402Context";
import { formatUsdc, shortenAddress } from "@/lib/format";

const PRIMARY_NODE_ID = "node-giki-a";
const SAMPLE_PROMPT =
  "Explain how Compute402 protects my $0.002 AI prompt on Avalanche Fuji.";

export default function HomePage() {
  const {
    nodes,
    wallet,
    messages,
    streamingText,
    activeStepSummary,
    escrowCountdown,
    loading,
    executePrompt,
    setNodeLoadShedding,
    buyShares,
    resetDemo,
  } = useCompute402();

  const primaryNode =
    nodes.find((n) => n.id === PRIMARY_NODE_ID) ?? nodes[0];
  const isPowerCut = Boolean(primaryNode?.isKilled);

  const latestAssistant = React.useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "assistant") {
        return messages[i];
      }
    }
    return null;
  }, [messages]);

  const liveAnswer = streamingText || latestAssistant?.content || "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#09090B] px-4 py-8 text-[#FAFAFA]">
      <div className="w-full max-w-md space-y-4">
        <Card padding="lg" className="space-y-6">
          {/* Top Row: Brand + Fuji Testnet Indicator */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142]">
                <Cpu className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
                  Compute402
                </h1>
                <p className="font-mono text-[11px] text-[#71717A] tabular">
                  {shortenAddress(wallet.address)}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#27272A] bg-[#18181B] px-3 py-1 text-xs text-[#A1A1AA]">
              <span
                className="h-2 w-2 rounded-full bg-[#10B981]"
                aria-hidden="true"
              />
              <span>Fuji Testnet</span>
            </div>
          </div>

          {/* Hero Balance + Live Claimable Dividends Pill */}
          <div className="flex flex-col items-center py-2 text-center">
            <span className="text-xs font-medium text-[#71717A]">
              Wallet Balance
            </span>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-tight text-[#FAFAFA] tabular">
                {formatUsdc(wallet.usdcBalance, 2)}
              </span>
              <span className="text-sm font-medium text-[#71717A]">USDC</span>
            </div>

            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1 text-xs font-medium text-[#10B981] tabular">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#10B981]"
                aria-hidden="true"
              />
              <span>
                +{formatUsdc(wallet.claimableDividendsUsdc, 4)} claimable
                dividends
              </span>
            </div>
          </div>

          {/* Clean Status Line: Node A State + Escrow / Failover Summary */}
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    isPowerCut ? "bg-[#F43F5E]" : "bg-[#10B981]"
                  }`}
                  aria-hidden="true"
                />
                <span className="font-medium text-[#FAFAFA]">
                  Node A · {isPowerCut ? "Power Cut" : "Online"}
                </span>
              </div>

              {escrowCountdown?.active ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#F59E0B] tabular">
                  <Timer className="h-3 w-3" />
                  Refund in {escrowCountdown.secondsLeft}s
                </span>
              ) : (
                <span className="font-mono text-[11px] text-[#71717A] tabular">
                  Equity {formatUsdc(wallet.totalEquityUsdc, 0)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
              <span className="truncate">{activeStepSummary}</span>
            </div>

            {liveAnswer && (
              <p className="border-t border-[#27272A] pt-2.5 text-xs leading-relaxed text-[#A1A1AA] line-clamp-2">
                {liveAnswer}
              </p>
            )}
          </div>

          {/* 3 Simple, Tactile Interactive Actions */}
          <div className="space-y-2.5">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={loading.prompt}
              onClick={() => executePrompt(SAMPLE_PROMPT)}
            >
              <Sparkles className="h-4 w-4" />
              Test $0.002 Prompt
            </Button>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant={isPowerCut ? "danger" : "secondary"}
                size="md"
                className="w-full"
                loading={loading.toggleNode}
                onClick={() =>
                  setNodeLoadShedding(PRIMARY_NODE_ID, !isPowerCut)
                }
              >
                <Power className="h-4 w-4" />
                {isPowerCut ? "Restore Node A" : "Cut Node A Power"}
              </Button>

              <Button
                variant="secondary"
                size="md"
                className="w-full"
                loading={loading.buyShares}
                onClick={() => buyShares(PRIMARY_NODE_ID, 5)}
              >
                <Plus className="h-4 w-4" />
                Buy $5 GPU Share
              </Button>
            </div>
          </div>
        </Card>

        {/* Quiet Reset Link */}
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading.reset}
            onClick={() => resetDemo()}
            className="text-xs text-[#71717A] transition-colors hover:text-[#FAFAFA] disabled:opacity-45 cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>
    </main>
  );
}
