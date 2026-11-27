"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { DividendTickEvent } from "@/context/Compute402Context";
import { formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";

interface DividendTickerProps {
  amountUsdc: number;
  recentEvent?: DividendTickEvent | null;
  className?: string;
}

const CELEBRATED_EVENTS = new WeakSet<DividendTickEvent>();

export function DividendTicker({
  amountUsdc,
  recentEvent,
  className,
}: DividendTickerProps) {
  const prevAmountRef = React.useRef<number>(amountUsdc);
  const [pulseDelta, setPulseDelta] = React.useState<{
    delta: number;
    key: number;
  } | null>(null);

  React.useEffect(() => {
    const prev = prevAmountRef.current;
    prevAmountRef.current = amountUsdc;

    const liveDelta = amountUsdc - prev;
    let deltaToShow = 0;

    if (liveDelta > 0.000001) {
      deltaToShow = liveDelta;
      if (recentEvent) {
        CELEBRATED_EVENTS.add(recentEvent);
      }
    } else if (
      recentEvent &&
      recentEvent.delta > 0 &&
      !CELEBRATED_EVENTS.has(recentEvent) &&
      Date.now() - recentEvent.at < 15000
    ) {
      CELEBRATED_EVENTS.add(recentEvent);
      deltaToShow = recentEvent.delta;
    }

    if (deltaToShow <= 0) return;

    let clearTimer: ReturnType<typeof setTimeout> | null = null;
    const rafId = requestAnimationFrame(() => {
      setPulseDelta({ delta: deltaToShow, key: Date.now() });
      clearTimer = setTimeout(() => {
        setPulseDelta(null);
      }, 850);
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [amountUsdc, recentEvent]);

  const isPulsing = pulseDelta !== null;

  return (
    <span className="relative inline-flex items-baseline">
      <span
        className={cn(
          "font-mono text-3xl font-semibold tracking-tight transition-colors duration-300 tabular sm:text-4xl",
          isPulsing ? "text-[#10B981]" : "text-[#FAFAFA]",
          className
        )}
      >
        {formatUsdc(amountUsdc, 4)}
      </span>

      <AnimatePresence>
        {pulseDelta && (
          <motion.span
            key={pulseDelta.key}
            initial={{ opacity: 0, y: 4, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute -top-5 left-0 whitespace-nowrap rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-0.5 font-mono text-[11px] font-medium text-[#10B981] tabular"
          >
            +{formatUsdc(pulseDelta.delta, 4)}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
