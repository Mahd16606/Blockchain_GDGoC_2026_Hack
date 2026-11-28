"use client";

import * as React from "react";
import { NodeChaosCard } from "@/components/playground/NodeChaosCard";
import { PromptStudio } from "@/components/playground/PromptStudio";
import { ProtocolInspector } from "@/components/playground/ProtocolInspector";

export function PlaygroundView() {
  return (
    <div className="grid min-h-[540px] grid-cols-1 gap-5 lg:h-[calc(100vh-11.5rem)] lg:grid-cols-12">
      {/* Left Pane (~60%): Minimal Prompt Studio */}
      <div className="flex min-h-0 flex-col lg:col-span-7">
        <PromptStudio />
      </div>

      {/* Right Pane (~40%): Chaos Switch + Live 4-Step x402 Wallet Receipt */}
      <div className="flex min-h-0 flex-col gap-4 lg:col-span-5">
        <NodeChaosCard />
        <ProtocolInspector />
      </div>
    </div>
  );
}
