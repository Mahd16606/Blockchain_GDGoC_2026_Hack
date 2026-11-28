"use client";

import * as React from "react";
import { Check, CheckCircle2, Copy, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const INSTALL_CMD = "npm i @compute402/sdk";

const LEASE_SNIPPET = `import { Compute402Client } from "@compute402/sdk";

const gpu = new Compute402Client({ privateKey: process.env.AGENT_KEY });
const lease = await gpu.startGpuLease({
  nodeId: 2, hours: 1, workloadType: "PyTorch LoRA Fine-Tune"
});
console.log(lease.jupyterUrl, lease.snowtraceUrl);`;

const X402_SNIPPET = `import { createCompute402Middleware } from "@compute402/sdk";

app.post("/infer", createCompute402Middleware({
  nodeId: 1, amountUsdc: "2000", escrowTtlSeconds: 8
}), inferenceHandler);`;

export function SdkQuickstart() {
  const [tab, setTab] = React.useState<"lease" | "x402">("lease");
  const [copiedInstall, setCopiedInstall] = React.useState(false);
  const [copiedCode, setCopiedCode] = React.useState(false);

  const activeSnippet = tab === "lease" ? LEASE_SNIPPET : X402_SNIPPET;

  const handleCopyInstall = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      setCopiedInstall(true);
      toast.success("Install command copied", { description: INSTALL_CMD });
      setTimeout(() => setCopiedInstall(false), 2000);
    } catch {
      toast.info("Install command", { description: INSTALL_CMD });
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet);
      setCopiedCode(true);
      toast.success("SDK snippet copied", {
        description: tab === "lease" ? "Ready for lease.ts" : "Ready for server.ts",
      });
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.info("Copy manually");
    }
  };

  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-[#27272A] bg-[#111114] p-4 sm:p-6">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-sm font-semibold text-[#FAFAFA]">
              SERAC SDK
            </h2>
            <Badge variant="brand">Dual-Yield SDK</Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Hourly sandboxed GPU leasing + HTTP 402 Express middleware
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
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-[#27272A] hover:bg-[#18181B] hover:text-[#FAFAFA] cursor-pointer"
          >
            {copiedInstall ? (
              <Check className="h-3.5 w-3.5 text-[#10B981]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Snippet Switcher */}
        <div className="overflow-hidden rounded-xl border border-[#27272A] bg-[#09090B]">
          <div className="flex items-center justify-between border-b border-[#27272A]/80 px-3 py-2">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#111114] p-0.5">
              <button
                type="button"
                onClick={() => setTab("lease")}
                className={cn(
                  "rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                  tab === "lease"
                    ? "bg-[#18181B] text-[#FAFAFA]"
                    : "text-[#71717A] hover:text-[#FAFAFA]"
                )}
              >
                Hourly Lease
              </button>
              <button
                type="button"
                onClick={() => setTab("x402")}
                className={cn(
                  "rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                  tab === "x402"
                    ? "bg-[#18181B] text-[#FAFAFA]"
                    : "text-[#71717A] hover:text-[#FAFAFA]"
                )}
              >
                x402 Middleware
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#111114] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] transition-all hover:border-[#3F3F46] hover:text-[#FAFAFA] cursor-pointer"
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

          <pre className="max-w-full overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-[#E4E4E7]">
            <code>{activeSnippet}</code>
          </pre>
        </div>
      </div>

      <ul className="space-y-2.5 border-t border-[#27272A]/80 pt-4 text-xs text-[#A1A1AA]">
        <li className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>Escrows hourly GPU leases with 15m/10s checkpoint settlement</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Zap className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>Auto-refunds 100% of unspent epochs on load-shedding drops</span>
        </li>
        <li className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>Drop-in x402 middleware fills idle GPU gaps with $0.002 prompts</span>
        </li>
      </ul>
    </section>
  );
}
