"use client";

import * as React from "react";
import { NodeEquityCard } from "@/components/market/NodeEquityCard";
import { PortfolioStrip } from "@/components/market/PortfolioStrip";
import { useCompute402 } from "@/context/Compute402Context";

export function MarketView() {
  const { nodes } = useCompute402();

  return (
    <div className="space-y-6 pb-8">
      {/* Top Phantom-Style Portfolio Hero Strip */}
      <PortfolioStrip />

      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 className="text-sm font-semibold tracking-tight text-[#FAFAFA]">
          Live GPU Nodes
        </h2>
        <p className="text-xs text-[#A1A1AA]">
          25% of every prompt streams here
        </p>
      </div>

      {/* 3-Column GPU Micro-Equity Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {nodes.map((node) => (
          <NodeEquityCard key={node.id} node={node} />
        ))}
      </div>
    </div>
  );
}
