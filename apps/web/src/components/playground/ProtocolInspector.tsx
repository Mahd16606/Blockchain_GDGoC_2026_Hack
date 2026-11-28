"use client";

import * as React from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Code2,
  Loader2,
  RotateCcw,
  Timer,
  Zap,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useCompute402 } from "@/context/Compute402Context";
import { getSnowtraceTxUrl, shortenHash } from "@/lib/format";
import type { X402StepStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const ESCROW_TOTAL_SECONDS = 8;

function StepIcon({ status }: { status: X402StepStatus }) {
  if (status === "active") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </span>
    );
  }
  if (status === "success") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]">
        <Check className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (status === "failover") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#F59E0B]/45 bg-[#F59E0B]/12 text-[#F59E0B]">
        <Zap className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (status === "refunded") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]">
        <RotateCcw className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#27272A] bg-[#09090B]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#3F3F46]" />
    </span>
  );
}

function StepProofAccordion({
  stepId,
  rawPayload,
}: {
  stepId: string;
  rawPayload?: Record<string, unknown>;
}) {
  if (!rawPayload) return null;

  return (
    <Accordion type="single" collapsible className="mt-1.5">
      <AccordionItem value={stepId} className="border-b-0">
        <AccordionTrigger className="w-fit gap-1.5 py-0.5 font-mono text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA]">
          <span className="inline-flex items-center gap-1">
            <Code2 className="h-3 w-3" />
            Raw 402 / EIP-712
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-0 pt-1.5">
          <pre className="max-h-36 overflow-auto rounded-lg border border-[#27272A] bg-[#09090B] p-2.5 font-mono text-[10px] leading-relaxed text-[#A1A1AA] tabular">
            {JSON.stringify(rawPayload, null, 2)}
          </pre>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

export function ProtocolInspector() {
  const {
    steps,
    escrowCountdown,
    escrowRemainingSec,
    lastReceiptMeta,
    loading,
    setActiveTab,
  } = useCompute402();

  const step402 = steps["402_challenge"];
  const stepEscrow = steps.escrow_locked;
  const stepCapture = steps.capture_or_failover;
  const stepSettle = steps.settled_or_refunded;

  const isCountdownActive = Boolean(escrowCountdown?.active);
  const displayRemaining =
    escrowRemainingSec ?? escrowCountdown?.secondsLeft ?? ESCROW_TOTAL_SECONDS;
  const progressPct = isCountdownActive
    ? Math.max(
        0,
        Math.min(100, (displayRemaining / ESCROW_TOTAL_SECONDS) * 100)
      )
    : 0;

  // Header status pill state
  let headerPillText = "8.0s TTL Ready";
  let headerPillClass =
    "border-[#27272A] bg-[#09090B] text-[#A1A1AA]";

  if (isCountdownActive) {
    headerPillText = `Escrow ${displayRemaining.toFixed(1)}s`;
    headerPillClass =
      "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]";
  } else if (stepEscrow.status === "active") {
    headerPillText = "Escrow 8.0s";
    headerPillClass =
      "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]";
  } else if (
    escrowCountdown?.refunded ||
    stepSettle.status === "refunded"
  ) {
    headerPillText = "100% Refunded";
    headerPillClass =
      "border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]";
  } else if (stepSettle.status === "success") {
    headerPillText = "Settled";
    headerPillClass =
      "border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]";
  }

  // Step 1-4 concise summaries
  const summary402 =
    step402.status === "idle"
      ? "Awaiting prompt"
      : step402.status === "active"
        ? "Requesting $0.002 quote..."
        : "Quoted $0.002 USDC";

  const summaryEscrow =
    stepEscrow.status === "idle"
      ? "Protected by Fuji Router"
      : stepEscrow.status === "failover"
        ? "Node A timed out (504)"
        : "Protected by Fuji Router";

  const summaryCapture =
    stepCapture.status === "idle"
      ? "70% Host • 25% Equity • 5% Fee"
      : stepCapture.status === "active"
        ? "Streaming verified output..."
        : stepCapture.status === "failover"
          ? "Node A timed out → Node B"
          : "70% Host • 25% Equity • 5% Fee";

  const showDividendBridge =
    !loading.prompt && lastReceiptMeta.dividendTickUsdc > 0;

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#27272A] bg-[#111114]">
      {/* Receipt Header + 2px Amber Countdown Progress Bar */}
      <div className="relative flex items-center justify-between gap-2 border-b border-[#27272A]/80 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold tracking-tight text-[#FAFAFA]">
            Live x402 Receipt
          </h3>
          <span className="rounded-md border border-[#27272A] bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
            Fuji Escrow
          </span>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors tabular",
            headerPillClass
          )}
        >
          {isCountdownActive && <Timer className="h-3 w-3 shrink-0" />}
          {headerPillText}
        </span>

        {isCountdownActive && (
          <div
            className="absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-[#F59E0B] transition-transform duration-100 ease-linear will-change-transform"
            style={{ transform: `scaleX(${progressPct / 100})` }}
            aria-hidden="true"
          />
        )}
      </div>

      {/* 4-Step Vertical Pipeline */}
      <div className="flex-1 p-4 sm:p-5 lg:overflow-y-auto">
        <ol className="relative space-y-3">
          {/* Vertical Connector Line */}
          <span
            className="pointer-events-none absolute left-[11px] top-3 bottom-3 w-px bg-[#27272A]"
            aria-hidden="true"
          />

          {/* Step 1: 402 Payment Required */}
          <li className="relative flex items-start gap-3">
            <StepIcon status={step402.status} />
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-xs font-medium text-[#FAFAFA]">
                402 Payment Required
              </p>
              <p className="mt-0.5 text-[11px] text-[#A1A1AA] tabular">
                {summary402}
              </p>
              <StepProofAccordion
                stepId="402_challenge"
                rawPayload={step402.rawPayload}
              />
            </div>
          </li>

          {/* Step 2: Escrow Locked (8s TTL) */}
          <li className="relative flex items-start gap-3">
            <StepIcon status={stepEscrow.status} />
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-xs font-medium text-[#FAFAFA]">
                Escrow Locked (8s TTL)
              </p>
              <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                {summaryEscrow}
              </p>
              {stepEscrow.txHash && (
                <a
                  href={getSnowtraceTxUrl(stepEscrow.txHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex w-fit items-center gap-1 font-mono text-[11px] text-[#F59E0B] transition-colors hover:text-[#FAFAFA] tabular-nums"
                >
                  <span>lockEscrow() · {shortenHash(stepEscrow.txHash)}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </a>
              )}
              <StepProofAccordion
                stepId="escrow_locked"
                rawPayload={stepEscrow.rawPayload}
              />
            </div>
          </li>

          {/* Step 3: Capture / Auto-Failover */}
          <li
            className={cn(
              "relative flex items-start gap-3 rounded-xl transition-colors duration-200",
              stepCapture.status === "failover" &&
                "-mx-2 border border-[#F59E0B]/30 bg-[#F59E0B]/[0.06] px-2 py-1.5"
            )}
          >
            <StepIcon status={stepCapture.status} />
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-xs font-medium text-[#FAFAFA]">
                Capture / Auto-Failover
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[11px]",
                  stepCapture.status === "failover"
                    ? "font-medium text-[#F59E0B]"
                    : "text-[#A1A1AA]"
                )}
              >
                {summaryCapture}
              </p>
              <StepProofAccordion
                stepId="capture_or_failover"
                rawPayload={stepCapture.rawPayload}
              />
            </div>
          </li>

          {/* Step 4: Settled on Snowtrace */}
          <li className="relative flex items-start gap-3">
            <StepIcon status={stepSettle.status} />
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-xs font-medium text-[#FAFAFA]">
                Settled on Snowtrace
              </p>

              {stepSettle.status === "idle" &&
              !lastReceiptMeta.settlementTxHash ? (
                <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                  Fuji tx hash appears on completion
                </p>
              ) : (
                <div className="mt-1 flex flex-col gap-1">
                  {lastReceiptMeta.settlementTxHash && (
                    <a
                      href={getSnowtraceTxUrl(lastReceiptMeta.settlementTxHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-fit items-center gap-1 font-mono text-[11px] text-[#10B981] transition-colors hover:text-[#FAFAFA] tabular"
                    >
                      <span>
                        {lastReceiptMeta.failedOverFrom
                          ? "Node B settled · "
                          : "Fuji tx · "}
                        {shortenHash(lastReceiptMeta.settlementTxHash)}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                    </a>
                  )}

                  {isCountdownActive && (
                    <span className="inline-flex w-fit items-center gap-1 font-mono text-[11px] text-[#F59E0B] tabular">
                      <Timer className="h-3 w-3 shrink-0" />
                      Node A refundExpired() in {displayRemaining.toFixed(1)}s
                    </span>
                  )}

                  {lastReceiptMeta.refundTxHash && (
                    <a
                      href={getSnowtraceTxUrl(lastReceiptMeta.refundTxHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-fit items-center gap-1 font-mono text-[11px] text-[#10B981] transition-colors hover:text-[#FAFAFA] tabular"
                    >
                      <span>
                        refundExpired() ·{" "}
                        {shortenHash(lastReceiptMeta.refundTxHash)}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                </div>
              )}

              <StepProofAccordion
                stepId="settled_or_refunded"
                rawPayload={stepSettle.rawPayload}
              />
            </div>
          </li>
        </ol>
      </div>

      {/* Conditional Act 1 -> Act 2 Stage Bridge Footer */}
      {showDividendBridge && (
        <div className="border-t border-[#10B981]/25 bg-[#10B981]/[0.06] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("market")}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 text-xs font-medium text-[#10B981] transition-colors hover:text-[#34D399] cursor-pointer"
          >
            <span>Dividends ticked up → View GPU Market</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      )}
    </section>
  );
}
