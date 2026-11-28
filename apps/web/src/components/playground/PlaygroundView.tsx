"use client";

import * as React from "react";
import { NodeChaosCard } from "@/components/playground/NodeChaosCard";
import { PromptStudio } from "@/components/playground/PromptStudio";
import { ProtocolInspector } from "@/components/playground/ProtocolInspector";

export function PlaygroundView() {
  return (
    <div className="space-y-6 pb-8 lg:grid lg:h-[calc(100vh-11.5rem)] lg:grid-cols-12 lg:gap-5 lg:space-y-0 lg:pb-0">
      {/* Left Pane (~60%): Minimal Prompt Studio */}
      <div className="flex min-h-0 flex-col lg:col-span-7">
        <PromptStudio />
      </div>

      {/* Right Pane (~40%): Chaos Switch + Live 4-Step x402 Wallet Receipt */}
      <div className="flex min-h-0 flex-col gap-5 lg:col-span-5 lg:gap-4">
        <NodeChaosCard />
        <ProtocolInspector />
      </div>
    </div>
  );
}
