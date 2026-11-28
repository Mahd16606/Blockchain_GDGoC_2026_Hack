"use client";

import * as React from "react";
import { Info, Landmark } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCompute402 } from "@/context/Compute402Context";
import { formatAvax, formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";

function useValuePulse(value: number, durationMs = 550): boolean {
  const prevRef = React.useRef<number>(value);
  const [pulsing, setPulsing] = React.useState(false);

  React.useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = value;
    if (value <= prev) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const rafId = requestAnimationFrame(() => {
      setPulsing(true);
      timer = setTimeout(() => setPulsing(false), durationMs);
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (timer) clearTimeout(timer);
    };
  }, [value, durationMs]);

  return pulsing;
}

export function TelemetryBar() {
  const { stats, isMockMode } = useCompute402();

  const usdcFee = stats.protocolRevenueUsdc ?? stats.protocolTreasuryUsdc;
  const avaxFee = stats.protocolRevenueAvax ?? 0;

  const usdcPulsing = useValuePulse(usdcFee);
  const avaxPulsing = useValuePulse(avaxFee);
  const isPulsing = usdcPulsing || avaxPulsing;

  return (
    <TooltipProvider delayDuration={120}>
      <div className="border-b border-[#27272A]/60 bg-[#09090B]/95">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px] sm:px-6 sm:py-1.5">
          {/* Left: Fuji Demo Scale Transparency Pill */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#27272A] bg-[#111114] px-2.5 py-1 font-mono text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 cursor-pointer tabular-nums"
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    isMockMode ? "bg-[#F59E0B]" : "bg-[#E84142]"
                  )}
                  aria-hidden="true"
                />
                <span className="truncate">
                  <span className="sm:hidden">Fuji · 10s epoch · 8s TTL</span>
                  <span className="hidden sm:inline">
                    Fuji Demo Scale · 10s/epoch · 8s x402 TTL
                  </span>
                </span>
                <Info className="h-3 w-3 shrink-0 text-[#71717A]" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent
              align="start"
              className="max-w-xs border-[#27272A] bg-[#111114] px-3 py-2 text-[11px] leading-relaxed text-[#D4D4D8]"
            >
              Fuji live demo compression:{" "}
              <span className="font-mono text-[#FAFAFA] tabular-nums">
                10s demo epoch = 15-min mainnet checkpoint
              </span>{" "}
              (4 epochs = 1 leased hour ·{" "}
              <span className="font-mono text-[#10B981] tabular-nums">
                +25% IPO vest/epoch
              </span>
              ),{" "}
              <span className="font-mono text-[#FAFAFA] tabular-nums">
                6s grace
              </span>
              ,{" "}
              <span className="font-mono text-[#FAFAFA] tabular-nums">
                8s x402 TTL
              </span>
              . Mainnet production uses 15m checkpoints, 1.0+ AVAX bond, and 30s x402 TTL.
            </TooltipContent>
          </Tooltip>

          {/* Right: Live Protocol Treasury Revenue Ticker Pill */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 cursor-pointer tabular-nums",
                  isPulsing
                    ? "border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]"
                    : "border-[#27272A] bg-[#111114] text-[#FAFAFA] hover:border-[#3F3F46]"
                )}
              >
                <Landmark
                  className={cn(
                    "h-3 w-3 shrink-0",
                    isPulsing ? "text-[#10B981]" : "text-[#F59E0B]"
                  )}
                  aria-hidden="true"
                />
                <span className="text-[#A1A1AA]">Protocol Treasury</span>
                <span className="font-semibold text-[#10B981] tabular-nums">
                  {formatUsdc(usdcFee, 4)}
                </span>
                {avaxFee > 0 && (
                  <>
                    <span className="text-[#3F3F46]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-medium text-[#FAFAFA] tabular-nums">
                      +{formatAvax(avaxFee, 3)}
                    </span>
                  </>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent
              align="end"
              className="border-[#27272A] bg-[#111114] px-3 py-1.5 font-mono text-[11px] text-[#D4D4D8] tabular-nums"
            >
              5% inference clearing · 2% GPU IPO · 10% bond slash
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </TooltipProvider>
  );
}
