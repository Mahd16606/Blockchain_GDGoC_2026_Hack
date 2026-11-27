"use client";

import * as React from "react";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { compute402Adapter, isMockMode } from "@/lib/compute402Adapter";
import {
  formatAvax,
  formatUsdc,
  getSnowtraceTxUrl,
  shortenHash,
} from "@/lib/format";
import { createInitialMockSnapshot } from "@/lib/mockAdapter";
import type {
  Compute402Snapshot,
  EscrowCountdownState,
  GpuNode,
  PromptMessage,
  ProtocolStats,
  RegisterNodeInput,
  UserWalletState,
  X402StepEvent,
  X402StepId,
} from "@/lib/types";

export type AppTab = "playground" | "market" | "host";

export interface ActionLoadingState {
  prompt: boolean;
  toggleNode: boolean;
  buyShares: boolean;
  claimDividends: boolean;
  slashNode: boolean;
  clawback: boolean;
  registerNode: boolean;
  reset: boolean;
}

export interface LastReceiptMeta {
  settlementTxHash?: string;
  settlementNodeName?: string;
  failedOverFrom?: string;
  refundTxHash?: string;
  dividendTickUsdc: number;
}

export type X402StepsMap = Record<X402StepId, X402StepEvent>;

function createIdleSteps(): X402StepsMap {
  return {
    "402_challenge": {
      step: "402_challenge",
      status: "idle",
      label: "HTTP 402 Quote",
      summary: "Ready for prompt",
      nodeName: "GIKI-RTX4060-Hostel11",
    },
    escrow_locked: {
      step: "escrow_locked",
      status: "idle",
      label: "8s Escrow Lock",
      summary: "Protected by 8s Escrow",
      nodeName: "GIKI-RTX4060-Hostel11",
    },
    capture_or_failover: {
      step: "capture_or_failover",
      status: "idle",
      label: "Inference & Verify",
      summary: "Waiting for response",
      nodeName: "GIKI-RTX4060-Hostel11",
    },
    settled_or_refunded: {
      step: "settled_or_refunded",
      status: "idle",
      label: "Fuji Settlement",
      summary: "Auto-settles on Fuji",
      nodeName: "GIKI-RTX4060-Hostel11",
    },
  };
}

const INITIAL_RECEIPT_META: LastReceiptMeta = {
  dividendTickUsdc: 0,
};

function showTxToast(
  kind: "success" | "info" | "warning",
  title: string,
  subtitle: string,
  txHash?: string
) {
  const description = (
    <div className="mt-1 flex flex-col gap-1.5">
      <span className="text-xs text-[#A1A1AA] tabular">{subtitle}</span>
      {txHash && (
        <a
          href={getSnowtraceTxUrl(txHash)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center gap-1 font-mono text-[11px] font-medium text-[#E84142] transition-colors hover:text-[#FAFAFA]"
        >
          {shortenHash(txHash)} · Snowtrace
          <ArrowUpRight className="h-3 w-3" />
        </a>
      )}
    </div>
  );

  if (kind === "warning") {
    toast.warning(title, { description });
  } else if (kind === "info") {
    toast.info(title, { description });
  } else {
    toast.success(title, { description });
  }
}

export interface Compute402ContextValue {
  nodes: GpuNode[];
  wallet: UserWalletState;
  stats: ProtocolStats;
  messages: PromptMessage[];
  streamingText: string;
  steps: X402StepsMap;
  activeStepSummary: string;
  escrowCountdown: EscrowCountdownState | null;
  escrowRemainingSec: number | null;
  lastReceiptMeta: LastReceiptMeta;
  loading: ActionLoadingState;
  isMockMode: boolean;
  activeTab: AppTab;
  hasUnreadDividendTick: boolean;
  setActiveTab: (tab: AppTab) => void;
  toggleDemoSession: () => void;
  toggleConnectWallet: () => void;
  executePrompt: (prompt: string) => Promise<void>;
  setNodeLoadShedding: (nodeId: string, killed: boolean) => Promise<void>;
  buyShares: (nodeId: string, amountUsdc: number) => Promise<void>;
  claimDividends: (nodeId?: string) => Promise<void>;
  slashNode: (nodeId: string) => Promise<void>;
  clawbackUnvested: (nodeId: string) => Promise<void>;
  registerNode: (input: RegisterNodeInput) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const Compute402Context = React.createContext<Compute402ContextValue | null>(
  null
);

const INITIAL_LOADING: ActionLoadingState = {
  prompt: false,
  toggleNode: false,
  buyShares: false,
  claimDividends: false,
  slashNode: false,
  clawback: false,
  registerNode: false,
  reset: false,
};

export function Compute402Provider({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialSnapshot = React.useMemo(() => createInitialMockSnapshot(), []);
  const [nodes, setNodes] = React.useState<GpuNode[]>(initialSnapshot.nodes);
  const [baseWallet, setBaseWallet] = React.useState<UserWalletState>(
    initialSnapshot.wallet
  );
  const [walletSession, setWalletSession] = React.useState<{
    isDemoSession: boolean;
    isConnected: boolean;
  }>({
    isDemoSession: initialSnapshot.wallet.isDemoSession,
    isConnected: initialSnapshot.wallet.isConnected,
  });
  const [stats, setStats] = React.useState<ProtocolStats>(
    initialSnapshot.stats
  );
  const [messages, setMessages] = React.useState<PromptMessage[]>([]);
  const [streamingText, setStreamingText] = React.useState<string>("");
  const [steps, setSteps] = React.useState<X402StepsMap>(() =>
    createIdleSteps()
  );
  const [activeStepSummary, setActiveStepSummary] = React.useState<string>(
    "Protected by 8s Escrow"
  );
  const [escrowCountdown, setEscrowCountdown] =
    React.useState<EscrowCountdownState | null>(null);
  const [escrowDeadlineMs, setEscrowDeadlineMs] = React.useState<number | null>(
    null
  );
  const [countdownNowMs, setCountdownNowMs] = React.useState<number>(0);
  const [lastReceiptMeta, setLastReceiptMeta] =
    React.useState<LastReceiptMeta>(INITIAL_RECEIPT_META);
  const [loading, setLoading] =
    React.useState<ActionLoadingState>(INITIAL_LOADING);

  const [activeTab, setActiveTabState] = React.useState<AppTab>("playground");
  const [hasUnreadDividendTick, setHasUnreadDividendTick] =
    React.useState<boolean>(false);

  const activeTabRef = React.useRef<AppTab>(activeTab);
  React.useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Smooth 0.1s clock driven strictly inside the interval callback while an escrow deadline is active
  React.useEffect(() => {
    if (escrowDeadlineMs === null) return;
    const timer = setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 100);
    return () => clearInterval(timer);
  }, [escrowDeadlineMs]);

  const escrowRemainingSec = React.useMemo<number | null>(() => {
    if (!escrowCountdown) return null;
    if (!escrowCountdown.active) {
      return escrowCountdown.refunded ? 0 : null;
    }
    if (escrowDeadlineMs === null || countdownNowMs === 0) {
      return escrowCountdown.secondsLeft;
    }
    const remaining = Math.max(0, (escrowDeadlineMs - countdownNowMs) / 1000);
    return Math.round(remaining * 10) / 10;
  }, [escrowCountdown, escrowDeadlineMs, countdownNowMs]);

  const setActiveTab = React.useCallback((tab: AppTab) => {
    setActiveTabState(tab);
    if (tab === "market") {
      setHasUnreadDividendTick(false);
    }
  }, []);

  const toggleDemoSession = React.useCallback(() => {
    setWalletSession((prev) => {
      const nextDemo = !prev.isDemoSession;
      if (nextDemo) {
        toast.success("Demo Session active — instant signing");
        return { isDemoSession: true, isConnected: true };
      }
      toast.info("Standard wallet mode");
      return { isDemoSession: false, isConnected: false };
    });
  }, []);

  const toggleConnectWallet = React.useCallback(() => {
    setWalletSession((prev) => {
      if (prev.isDemoSession) {
        toast.info("Demo Session active — instant signing");
        return prev;
      }
      const nextConnected = !prev.isConnected;
      if (nextConnected) {
        toast.success("Wallet connected", {
          description: "Avalanche Fuji (43113) session ready.",
        });
      } else {
        toast.info("Wallet disconnected");
      }
      return { ...prev, isConnected: nextConnected };
    });
  }, []);

  const wallet = React.useMemo<UserWalletState>(
    () => ({
      ...baseWallet,
      isDemoSession: walletSession.isDemoSession,
      isConnected: walletSession.isConnected,
    }),
    [baseWallet, walletSession]
  );

  const applySnapshot = React.useCallback((snapshot: Compute402Snapshot) => {
    setNodes(snapshot.nodes);
    setBaseWallet(snapshot.wallet);
    setStats(snapshot.stats);
  }, []);

  React.useEffect(() => {
    let active = true;
    compute402Adapter
      .getInitialSnapshot()
      .then((snapshot) => {
        if (active) {
          applySnapshot(snapshot);
        }
      })
      .catch(() => {
        // Fallback already seeded from initial snapshot in mock mode
      });
    return () => {
      active = false;
    };
  }, [applySnapshot]);

  const setActionLoading = React.useCallback(
    (key: keyof ActionLoadingState, value: boolean) => {
      setLoading((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const executePrompt = React.useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;

      setActionLoading("prompt", true);
      setStreamingText("");
      setSteps(createIdleSteps());
      setLastReceiptMeta(INITIAL_RECEIPT_META);
      setEscrowCountdown(null);
      setEscrowDeadlineMs(null);

      const userMsg: PromptMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);

      try {
        const result = await compute402Adapter.executePrompt(trimmed, {
          onStep: (event) => {
            setSteps((prev) => ({
              ...prev,
              [event.step]: {
                ...event,
                rawPayload: event.rawPayload ?? prev[event.step]?.rawPayload,
              },
            }));
            setActiveStepSummary(event.summary);
          },
          onToken: (_token, fullText) => {
            setStreamingText(fullText);
          },
          onSnapshot: (snapshot) => {
            applySnapshot(snapshot);
          },
          onEscrowTick: (countdown) => {
            setEscrowCountdown(countdown);
            if (countdown?.active) {
              const now = Date.now();
              const expected = now + countdown.secondsLeft * 1000;
              setCountdownNowMs(now);
              setEscrowDeadlineMs((prev) =>
                prev === null || Math.abs(prev - expected) > 350
                  ? expected
                  : prev
              );
            } else {
              setEscrowDeadlineMs(null);
            }
          },
          onSettlement: ({
            nodeName,
            costUsdc,
            txHash,
            failedOverFrom,
            dividendTickUsdc,
          }) => {
            setLastReceiptMeta((prev) => ({
              ...prev,
              settlementTxHash: txHash,
              settlementNodeName: nodeName,
              failedOverFrom,
              dividendTickUsdc,
            }));
            if (dividendTickUsdc > 0 && activeTabRef.current !== "market") {
              setHasUnreadDividendTick(true);
            }
            const title = failedOverFrom
              ? "Auto-Switched to Backup GPU"
              : "Prompt Settled on Fuji";
            const dividendSuffix =
              dividendTickUsdc > 0
                ? ` · +${formatUsdc(dividendTickUsdc, 4)} dividends`
                : "";
            const subtitle = `${formatUsdc(costUsdc, 4)} USDC on ${nodeName}${dividendSuffix}`;
            showTxToast("success", title, subtitle, txHash);
          },
          onRefund: ({ nodeName, amountUsdc, txHash, snapshot }) => {
            applySnapshot(snapshot);
            setLastReceiptMeta((prev) => ({
              ...prev,
              refundTxHash: txHash,
            }));
            setActiveStepSummary("Auto-refunded $0.002 USDC");
            showTxToast(
              "info",
              "Escrow Auto-Refunded",
              `${formatUsdc(amountUsdc, 4)} USDC returned from ${nodeName}`,
              txHash
            );
          },
        });

        setStreamingText("");
        setMessages((prev) => [...prev, result.assistantMessage]);
        applySnapshot(result.snapshot);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Prompt execution failed.";
        if (message !== "Demo session was reset.") {
          toast.error("Prompt failed", { description: message });
        }
      } finally {
        setActionLoading("prompt", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const setNodeLoadShedding = React.useCallback(
    async (nodeId: string, killed: boolean) => {
      setActionLoading("toggleNode", true);
      try {
        const snapshot = await compute402Adapter.setNodeLoadShedding(
          nodeId,
          killed
        );
        applySnapshot(snapshot);
        const target = snapshot.nodes.find((n) => n.id === nodeId);
        if (killed) {
          setActiveStepSummary("Power cut on Node A");
          toast.warning("Node A Power Cut Simulated", {
            description: `${target?.name ?? "Primary GPU"} is offline. Next prompt will auto-failover & refund.`,
          });
        } else {
          setActiveStepSummary("Protected by 8s Escrow");
          toast.success("Node A Back Online", {
            description: `${target?.name ?? "Primary GPU"} is ready for x402 inference.`,
          });
        }
      } catch (error) {
        toast.error("Could not update node power", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        setActionLoading("toggleNode", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const buyShares = React.useCallback(
    async (nodeId: string, amountUsdc: number) => {
      setActionLoading("buyShares", true);
      try {
        const result = await compute402Adapter.buyShares(nodeId, amountUsdc);
        applySnapshot(result.snapshot);
        showTxToast(
          "success",
          "GPU Micro-Equity Purchased",
          result.summary,
          result.txHash
        );
      } catch (error) {
        toast.error("Share purchase failed", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        setActionLoading("buyShares", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const claimDividends = React.useCallback(
    async (nodeId?: string) => {
      setActionLoading("claimDividends", true);
      try {
        const result = await compute402Adapter.claimDividends(nodeId);
        applySnapshot(result.snapshot);
        setHasUnreadDividendTick(false);
        showTxToast(
          "success",
          "Dividends Claimed to Wallet",
          `${formatUsdc(result.claimedUsdc, 4)} USDC added to balance`,
          result.txHash
        );
      } catch (error) {
        toast.error("Claim failed", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        setActionLoading("claimDividends", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const slashNode = React.useCallback(
    async (nodeId: string) => {
      setActionLoading("slashNode", true);
      try {
        const result = await compute402Adapter.slashNode(nodeId);
        applySnapshot(result.snapshot);
        showTxToast(
          "warning",
          "Operator Bond Slashed",
          `${formatAvax(result.slashedAvax)} redistributed to shareholders`,
          result.txHash
        );
      } catch (error) {
        toast.error("Slashing unavailable", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        setActionLoading("slashNode", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const clawbackUnvested = React.useCallback(
    async (nodeId: string) => {
      setActionLoading("clawback", true);
      try {
        const result = await compute402Adapter.clawbackUnvested(nodeId);
        applySnapshot(result.snapshot);
        showTxToast(
          "success",
          "Unvested Capital Recovered",
          result.summary,
          result.txHash
        );
      } catch (error) {
        toast.error("Clawback failed", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        setActionLoading("clawback", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const registerNode = React.useCallback(
    async (input: RegisterNodeInput) => {
      setActionLoading("registerNode", true);
      try {
        const result = await compute402Adapter.registerNode(input);
        applySnapshot(result.snapshot);
        showTxToast(
          "success",
          "GPU Node Live on Fuji",
          result.summary,
          result.txHash
        );
      } catch (error) {
        toast.error("Registration failed", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        setActionLoading("registerNode", false);
      }
    },
    [applySnapshot, setActionLoading]
  );

  const resetDemo = React.useCallback(async () => {
    setActionLoading("reset", true);
    try {
      const snapshot = await compute402Adapter.resetDemo();
      applySnapshot(snapshot);
      setWalletSession({
        isDemoSession: snapshot.wallet.isDemoSession,
        isConnected: snapshot.wallet.isConnected,
      });
      setMessages([]);
      setStreamingText("");
      setSteps(createIdleSteps());
      setEscrowCountdown(null);
      setEscrowDeadlineMs(null);
      setLastReceiptMeta(INITIAL_RECEIPT_META);
      setHasUnreadDividendTick(false);
      setActiveStepSummary("Protected by 8s Escrow");
      toast.info("Demo Session Reset", {
        description: "Restored $25.00 USDC, 3 healthy GPUs, and initial shares.",
      });
    } finally {
      setActionLoading("reset", false);
    }
  }, [applySnapshot, setActionLoading]);

  const value = React.useMemo<Compute402ContextValue>(
    () => ({
      nodes,
      wallet,
      stats,
      messages,
      streamingText,
      steps,
      activeStepSummary,
      escrowCountdown,
      escrowRemainingSec,
      lastReceiptMeta,
      loading,
      isMockMode,
      activeTab,
      hasUnreadDividendTick,
      setActiveTab,
      toggleDemoSession,
      toggleConnectWallet,
      executePrompt,
      setNodeLoadShedding,
      buyShares,
      claimDividends,
      slashNode,
      clawbackUnvested,
      registerNode,
      resetDemo,
    }),
    [
      nodes,
      wallet,
      stats,
      messages,
      streamingText,
      steps,
      activeStepSummary,
      escrowCountdown,
      escrowRemainingSec,
      lastReceiptMeta,
      loading,
      activeTab,
      hasUnreadDividendTick,
      setActiveTab,
      toggleDemoSession,
      toggleConnectWallet,
      executePrompt,
      setNodeLoadShedding,
      buyShares,
      claimDividends,
      slashNode,
      clawbackUnvested,
      registerNode,
      resetDemo,
    ]
  );

  return (
    <Compute402Context.Provider value={value}>
      {children}
    </Compute402Context.Provider>
  );
}

export function useCompute402(): Compute402ContextValue {
  const ctx = React.useContext(Compute402Context);
  if (!ctx) {
    throw new Error("useCompute402 must be used within a Compute402Provider.");
  }
  return ctx;
}
