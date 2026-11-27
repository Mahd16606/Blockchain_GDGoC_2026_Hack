"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useCompute402 } from "@/context/Compute402Context";
import { cn } from "@/lib/utils";

const PRIMARY_NODE_ID = "node-giki-a";

export function NodeChaosCard() {
  const { nodes, loading, setNodeLoadShedding } = useCompute402();

  const nodeA =
    nodes.find((n) => n.id === PRIMARY_NODE_ID) ?? nodes[0];

  if (!nodeA) return null;

  const isSlashed = nodeA.status === "slashed";
  const isKilled = nodeA.isKilled;
  const isTripped = isKilled || isSlashed;

  const failureBadgeVariant =
    nodeA.consecutiveFailures >= nodeA.maxFailures
      ? "danger"
      : nodeA.consecutiveFailures > 0
        ? "escrow"
        : "neutral";

  return (
    <section
      className={cn(
        "rounded-2xl border p-4 transition-all duration-200",
        isTripped
          ? "border-[#F43F5E]/60 bg-[#F43F5E]/[0.05]"
          : "border-[#27272A] bg-[#111114]"
      )}
    >
      {/* Top Row: Node Name, Live Status Pill, Failure Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {isTripped ? (
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F43F5E] opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#F43F5E]" />
            </span>
          ) : (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#10B981]"
              aria-hidden="true"
            />
          )}
          <span className="truncate text-sm font-semibold tracking-tight text-[#FAFAFA]">
            {nodeA.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Badge variant={isTripped ? "danger" : "healthy"}>
            {isSlashed ? "Slashed" : isKilled ? "Power Cut" : "Online"}
          </Badge>
          <Badge variant={failureBadgeVariant} className="font-mono tabular">
            {nodeA.consecutiveFailures}/{nodeA.maxFailures} Failures
          </Badge>
        </div>
      </div>

      {/* Bottom Hardware Control Strip */}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#27272A]/80 pt-3">
        {isSlashed ? (
          <div className="flex w-full items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#FAFAFA]">
                Node A slashed — routed to Node B
              </p>
              <p className="text-[11px] text-[#A1A1AA]">
                Reset Demo State in Wallet to restore Node A
              </p>
            </div>
            <Switch
              variant="danger"
              checked={true}
              disabled={true}
              aria-label="Node A slashed"
            />
          </div>
        ) : (
          <>
            <div>
              <p className="text-xs font-semibold text-[#FAFAFA]">
                Simulate Load-Shedding
              </p>
              <p
                className={cn(
                  "text-[11px] transition-colors duration-200",
                  isKilled ? "text-[#F43F5E]" : "text-[#A1A1AA]"
                )}
              >
                {isKilled
                  ? "Node A offline — failover armed"
                  : "Cut power to Node A"}
              </p>
            </div>
            <Switch
              variant="danger"
              checked={isKilled}
              disabled={loading.toggleNode}
              onCheckedChange={(checked) =>
                void setNodeLoadShedding(PRIMARY_NODE_ID, checked)
              }
              aria-label="Simulate Load-Shedding on Node A"
            />
          </>
        )}
      </div>
    </section>
  );
}
