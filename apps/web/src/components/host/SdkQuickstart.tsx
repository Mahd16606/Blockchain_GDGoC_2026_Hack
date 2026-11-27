"use client";

import * as React from "react";
import { Check, CheckCircle2, Copy, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

const INSTALL_CMD = "npm i @compute402/sdk";

const SDK_SNIPPET = `import { Compute402 } from "@compute402/sdk";

const ai = new Compute402({ network: "avalanche-fuji", ttl: 8 });
const res = await ai.prompt("Explain x402 escrow", { autoFailover: true });
console.log(res.output, res.snowtraceTx);`;

export function SdkQuickstart() {
  const [copiedInstall, setCopiedInstall] = React.useState(false);
  const [copiedCode, setCopiedCode] = React.useState(false);

  const handleCopyInstall = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      setCopiedInstall(true);
      toast.success("Install command copied", {
        description: INSTALL_CMD,
      });
      setTimeout(() => setCopiedInstall(false), 2000);
    } catch {
      toast.info("Install command", { description: INSTALL_CMD });
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(SDK_SNIPPET);
      setCopiedCode(true);
      toast.success("SDK snippet copied", {
        description: "Ready to paste into agent.ts",
      });
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.info("Copy failed", {
        description: "Select and copy the snippet manually.",
      });
    }
  };

  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-[#27272A] bg-[#111114] p-5 sm:p-6">
      <div className="space-y-4">
        {/* Header */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-sm font-semibold text-[#FAFAFA]">
              @compute402/sdk
            </h2>
            <Badge variant="brand">Track 02 • Open Source</Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            4 lines for trustless inference
          </p>
        </div>

        {/* Install Pill */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2.5">
          <code className="truncate font-mono text-xs text-[#FAFAFA]">
            <span className="select-none text-[#71717A]">$ </span>
            {INSTALL_CMD}
          </code>
          <button
            type="button"
            onClick={() => void handleCopyInstall()}
            aria-label="Copy install command"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-[#27272A] hover:bg-[#18181B] hover:text-[#FAFAFA] cursor-pointer"
          >
            {copiedInstall ? (
              <Check className="h-3.5 w-3.5 text-[#10B981]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* 4-Line Syntax-Highlighted Code Block */}
        <div className="overflow-hidden rounded-xl border border-[#27272A] bg-[#09090B]">
          <div className="flex items-center justify-between border-b border-[#27272A]/80 px-3.5 py-2">
            <span className="font-mono text-[11px] text-[#A1A1AA]">
              agent.ts
            </span>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#111114] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] transition-all hover:border-[#3F3F46] hover:text-[#FAFAFA] active:scale-[0.98] cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3 w-3 text-[#10B981]" />
                  <span className="text-[#10B981]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-[#E4E4E7]">
            <code>
              <div>
                <span className="text-[#F43F5E]">import</span>{" "}
                <span className="text-[#71717A]">{"{"}</span>{" "}
                <span className="text-[#FAFAFA]">Compute402</span>{" "}
                <span className="text-[#71717A]">{"}"}</span>{" "}
                <span className="text-[#F43F5E]">from</span>{" "}
                <span className="text-[#10B981]">&quot;@compute402/sdk&quot;</span>
                <span className="text-[#71717A]">;</span>
              </div>
              <div className="h-3" aria-hidden="true" />
              <div>
                <span className="text-[#F43F5E]">const</span>{" "}
                <span className="text-[#FAFAFA]">ai</span>{" "}
                <span className="text-[#71717A]">=</span>{" "}
                <span className="text-[#F43F5E]">new</span>{" "}
                <span className="text-[#F59E0B]">Compute402</span>
                <span className="text-[#71717A]">({"{"}</span>{" "}
                <span className="text-[#A1A1AA]">network:</span>{" "}
                <span className="text-[#10B981]">&quot;avalanche-fuji&quot;</span>
                <span className="text-[#71717A]">,</span>{" "}
                <span className="text-[#A1A1AA]">ttl:</span>{" "}
                <span className="text-[#F59E0B]">8</span>{" "}
                <span className="text-[#71717A]">{"});"}</span>
              </div>
              <div>
                <span className="text-[#F43F5E]">const</span>{" "}
                <span className="text-[#FAFAFA]">res</span>{" "}
                <span className="text-[#71717A]">=</span>{" "}
                <span className="text-[#F43F5E]">await</span>{" "}
                <span className="text-[#FAFAFA]">ai</span>
                <span className="text-[#71717A]">.</span>
                <span className="text-[#F59E0B]">prompt</span>
                <span className="text-[#71717A]">(</span>
                <span className="text-[#10B981]">
                  &quot;Explain x402 escrow&quot;
                </span>
                <span className="text-[#71717A]">, {"{"}</span>{" "}
                <span className="text-[#A1A1AA]">autoFailover:</span>{" "}
                <span className="text-[#F59E0B]">true</span>{" "}
                <span className="text-[#71717A]">{"});"}</span>
              </div>
              <div>
                <span className="text-[#A1A1AA]">console</span>
                <span className="text-[#71717A]">.</span>
                <span className="text-[#F59E0B]">log</span>
                <span className="text-[#71717A]">(</span>
                <span className="text-[#FAFAFA]">res</span>
                <span className="text-[#71717A]">.</span>
                <span className="text-[#A1A1AA]">output</span>
                <span className="text-[#71717A]">,</span>{" "}
                <span className="text-[#FAFAFA]">res</span>
                <span className="text-[#71717A]">.</span>
                <span className="text-[#A1A1AA]">snowtraceTx</span>
                <span className="text-[#71717A]">);</span>
              </div>
            </code>
          </pre>
        </div>
      </div>

      {/* 3 Scannable Auto-Handling Guarantees */}
      <ul className="space-y-2.5 border-t border-[#27272A]/80 pt-4 text-xs text-[#A1A1AA]">
        <li className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>Auto-pays HTTP 402 quotes</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Zap className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>Fails over 502/504 in &lt;2s</span>
        </li>
        <li className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>Auto-refunds expired 8s escrows</span>
        </li>
      </ul>
    </section>
  );
}
