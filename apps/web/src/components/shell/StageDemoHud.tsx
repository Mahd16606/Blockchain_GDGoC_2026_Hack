"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useCompute402 } from "@/context/Compute402Context";
import { cn } from "@/lib/utils";

export function StageDemoHud() {
  const { actProgress } = useCompute402();
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!event.shiftKey || event.key.toLowerCase() !== "d") return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      event.preventDefault();
      setVisible((prev) => !prev);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const acts = [
    { id: "act1", label: "Act 1: Prompt + Dividends", done: actProgress.act1Done },
    { id: "act2", label: "Act 2: Kill Node A + Refund", done: actProgress.act2Done },
    { id: "act3", label: "Act 3: 3/3 Slash + Clawback", done: actProgress.act3Done },
    { id: "act4", label: "Act 4: Register GPU", done: actProgress.act4Done },
  ];

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.97 }}
          transition={{ duration: 0.16 }}
          aria-label="Stage presenter cue bar"
          className="fixed bottom-12 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-full border border-[#3F3F46] bg-[#111114]/95 px-4 py-2 text-[11px] shadow-2xl backdrop-blur-md"
        >
          {acts.map((act) => (
            <span
              key={act.id}
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors",
                act.done ? "text-[#10B981]" : "text-[#A1A1AA]"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  act.done ? "bg-[#10B981]" : "bg-[#3F3F46]"
                )}
                aria-hidden="true"
              />
              {act.label}
            </span>
          ))}

          <span
            className="hidden h-3 w-px bg-[#27272A] sm:inline-block"
            aria-hidden="true"
          />

          <span className="font-mono text-[10px] text-[#71717A] whitespace-nowrap">
            1-3 Tabs • Shift+D Hide
          </span>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
