"use client";

import * as React from "react";
import { ArrowUp, Check, Loader2, Shield, Square, Zap } from "lucide-react";
import { useCompute402 } from "@/context/Compute402Context";
import { cn } from "@/lib/utils";

const PRIMARY_NODE_ID = "node-giki-a";
const BACKUP_NODE_ID = "node-isb-b";

export function PromptStudio() {
  const {
    nodes,
    messages,
    streamingText,
    activeStepSummary,
    loading,
    executePrompt,
    cancelPrompt,
  } = useCompute402();

  const [input, setInput] = React.useState("");
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);

  const primaryNode =
    nodes.find((n) => n.id === PRIMARY_NODE_ID) ?? nodes[0];
  const backupNode =
    nodes.find((n) => n.id === BACKUP_NODE_ID) ?? nodes[1];

  const isFailoverArmed = Boolean(
    primaryNode &&
      (primaryNode.isKilled ||
        primaryNode.status === "offline" ||
        primaryNode.status === "slashed")
  );

  const hasConversation = messages.length > 0 || Boolean(streamingText);

  // Smooth auto-scroll on new messages or streamed tokens
  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingText]);

  // Auto-grow textarea between 1 and 4 rows
  const syncTextareaHeight = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 104; // ~4 lines
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, []);

  React.useEffect(() => {
    syncTextareaHeight();
  }, [input, syncTextareaHeight]);

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || loading.prompt) return;
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await executePrompt(trimmed);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#27272A] bg-[#111114]">
      {/* Compact Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A]/80 px-4 py-3.5 sm:px-5">
        <div
          className={cn(
            "inline-flex min-w-0 items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-200",
            isFailoverArmed
              ? "border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]"
              : "border-[#27272A] bg-[#09090B] text-[#FAFAFA]"
          )}
        >
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              isFailoverArmed ? "bg-[#F59E0B]" : "bg-[#10B981]"
            )}
            aria-hidden="true"
          />
          <span className="truncate">
            {isFailoverArmed
              ? `Auto-Failover → ${backupNode?.name ?? "Islamabad-RTX4090-Backup"}`
              : (primaryNode?.name ?? "GIKI-RTX4060-Hostel11")}
          </span>
        </div>

        <span className="shrink-0 rounded-full border border-[#27272A] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
          $0.002 / prompt
        </span>
      </div>

      {/* Message Canvas */}
      <div className="flex-1 px-4 py-6 sm:px-5 lg:overflow-y-auto">
        {!hasConversation ? (
          /* Pure Blank Empty State */
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#27272A] bg-[#09090B] text-[#E84142]">
              <Shield className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold tracking-tight text-[#FAFAFA]">
              Pay-per-prompt AI on Avalanche
            </h2>
            <p className="mt-1.5 text-sm text-[#A1A1AA]">
              Protected by 8s Fuji Escrow
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl border border-[#27272A] bg-[#18181B] px-4 py-2.5 text-sm leading-relaxed text-[#FAFAFA]">
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex flex-col items-start gap-2">
                  <p className="max-w-[92%] text-sm leading-relaxed text-[#E4E4E7]">
                    {msg.content}
                  </p>
                  {msg.failedOverFrom ? (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F59E0B]">
                      <Zap className="h-3 w-3 shrink-0" />
                      <span>
                        Rerouted to {msg.nodeName ?? "Islamabad-RTX4090-Backup"}{" "}
                        • Node A 100% refunded
                      </span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#10B981]">
                      <Check className="h-3 w-3 shrink-0" />
                      <span className="tabular">
                        {msg.nodeName ?? "GIKI-RTX4060-Hostel11"} • $0.002 USDC
                        settled
                      </span>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Live Streaming Assistant Response */}
            {loading.prompt && (
              <div className="flex flex-col items-start gap-2">
                {streamingText ? (
                  <p className="max-w-[92%] text-sm leading-relaxed text-[#E4E4E7]">
                    {streamingText}
                    <span
                      className="ml-0.5 inline-block h-4 w-1.5 animate-pulse align-middle bg-[#E84142]"
                      aria-hidden="true"
                    />
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F59E0B]" />
                      <span>
                        {activeStepSummary ||
                          (isFailoverArmed
                            ? "Locking escrow & checking Node A..."
                            : "Locking 8s Fuji escrow...")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={cancelPrompt}
                      className="inline-flex items-center gap-1 rounded-md border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-2 py-0.5 text-[11px] font-medium text-[#FDA4AF] transition-colors hover:bg-[#F43F5E]/20 cursor-pointer"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Input Composer */}
      <div className="border-t border-[#27272A]/80 bg-[#09090B]/40 p-4">
        <div className="flex items-end gap-2 rounded-2xl border border-[#27272A] bg-[#09090B] p-2 pl-4 transition-colors focus-within:border-[#3F3F46]">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading.prompt}
            placeholder="Ask anything — $0.002 USDC per prompt..."
            aria-label="Prompt input"
            className="max-h-[104px] flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none disabled:opacity-50"
          />

          {loading.prompt ? (
            <button
              type="button"
              onClick={cancelPrompt}
              aria-label="Stop prompt execution"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#F43F5E]/55 bg-[#F43F5E]/15 px-4 text-xs font-semibold text-[#FDA4AF] transition-all duration-150 hover:bg-[#F43F5E]/25 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/70 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!input.trim()}
              onClick={() => void handleSubmit()}
              aria-label="Send prompt"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#E84142] px-4 text-xs font-medium text-white transition-all duration-150 hover:bg-[#D63334] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
            >
              <span>Send</span>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
