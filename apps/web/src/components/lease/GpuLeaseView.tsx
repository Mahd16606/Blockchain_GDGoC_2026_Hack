"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ActiveLeaseCard } from "@/components/lease/ActiveLeaseCard";
import { GpuSelectorCard } from "@/components/lease/GpuSelectorCard";
import { LeaseCheckoutCard } from "@/components/lease/LeaseCheckoutCard";
import { useCompute402 } from "@/context/Compute402Context";

export function GpuLeaseView() {
  const {
    nodes,
    wallet,
    activeLease,
    loading,
    startGpuLease,
    extendGpuLease,
    cancelLeaseEarly,
    terminateAndRefundLease,
  } = useCompute402();

  const isLeaseRunning =
    activeLease?.status === "active" || activeLease?.status === "power_loss";

  // Default to the RTX 4090 or first healthy GPU
  const defaultNodeId = React.useMemo(() => {
    const preferred =
      nodes.find(
        (n) =>
          n.gpuModel.toLowerCase().includes("4090") &&
          !n.isKilled &&
          n.status !== "offline" &&
          n.status !== "slashed"
      ) ??
      nodes.find(
        (n) => !n.isKilled && n.status !== "offline" && n.status !== "slashed"
      ) ??
      nodes[0];
    return preferred?.id ?? "";
  }, [nodes]);

  const [selectedNodeId, setSelectedNodeId] = React.useState<string>("");
  const [hours, setHours] = React.useState<number>(8);

  // Derive a guaranteed valid selected GPU without synchronous setState in an effect
  const selectedNode = React.useMemo(() => {
    if (isLeaseRunning && activeLease) {
      return nodes.find((n) => n.id === activeLease.nodeId) ?? nodes[0];
    }
    const chosen = nodes.find((n) => n.id === selectedNodeId);
    if (
      chosen &&
      !chosen.isKilled &&
      chosen.status !== "offline" &&
      chosen.status !== "slashed"
    ) {
      return chosen;
    }
    return nodes.find((n) => n.id === defaultNodeId) ?? nodes[0];
  }, [activeLease, defaultNodeId, isLeaseRunning, nodes, selectedNodeId]);

  const handleStartLease = React.useCallback(async () => {
    if (!selectedNode) return;
    await startGpuLease({
      nodeId: selectedNode.id,
      hours,
      workloadType: "PyTorch LoRA Fine-Tune",
    });
  }, [hours, selectedNode, startGpuLease]);

  const handleExtendOneHour = React.useCallback(async () => {
    if (!activeLease) return;
    await extendGpuLease(activeLease.leaseId, 1);
  }, [activeLease, extendGpuLease]);

  const handleStopAndRefund = React.useCallback(async () => {
    if (!activeLease) return;
    await cancelLeaseEarly(activeLease.leaseId);
  }, [activeLease, cancelLeaseEarly]);

  const handleClaimPowerCutRefund = React.useCallback(async () => {
    if (!activeLease) return;
    await terminateAndRefundLease(activeLease.leaseId);
  }, [activeLease, terminateAndRefundLease]);

  return (
    <div className="space-y-6 pb-8 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:space-y-0 lg:pb-0">
      {/* Left Pane (7 cols): Step 1 — Pick Your GPU */}
      <section aria-labelledby="pick-gpu-heading" className="space-y-3.5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h1
            id="pick-gpu-heading"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]"
          >
            Step 1 — Pick Your GPU
          </h1>
          <span className="font-mono text-xs text-[#71717A] tabular-nums">
            {
              nodes.filter(
                (n) =>
                  !n.isKilled && n.status !== "offline" && n.status !== "slashed"
              ).length
            }{" "}
            GPUs Online
          </span>
        </div>

        <div className="space-y-3.5">
          {nodes.map((node) => {
            const isActiveOnNode = Boolean(
              isLeaseRunning && activeLease?.nodeId === node.id
            );
            return (
              <GpuSelectorCard
                key={node.id}
                node={node}
                isSelected={selectedNode?.id === node.id}
                isActiveLease={isActiveOnNode}
                onSelect={setSelectedNodeId}
              />
            );
          })}
        </div>
      </section>

      {/* Right Pane (5 cols): Step 2 & 3 — Giant Checkout <-> Live Active GPU Card */}
      <section aria-label="GPU Lease Checkout and Live Session" className="lg:col-span-5">
        <AnimatePresence mode="wait" initial={false}>
          {isLeaseRunning && activeLease ? (
            <motion.div
              key="active-lease"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <ActiveLeaseCard
                lease={activeLease}
                usdcBalance={wallet.usdcBalance}
                isBusy={loading.leaseAction}
                onExtendOneHour={() => void handleExtendOneHour()}
                onStopAndRefund={() => void handleStopAndRefund()}
                onClaimPowerCutRefund={() => void handleClaimPowerCutRefund()}
              />
            </motion.div>
          ) : (
            <motion.div
              key="lease-checkout"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <LeaseCheckoutCard
                selectedNode={selectedNode}
                hours={hours}
                usdcBalance={wallet.usdcBalance}
                isSubmitting={loading.lease}
                onChangeHours={setHours}
                onStartLease={() => void handleStartLease()}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
