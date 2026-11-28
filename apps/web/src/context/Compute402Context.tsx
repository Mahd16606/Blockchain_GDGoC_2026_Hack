"use client";

import * as React from "react";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import type { Address } from "viem";
import { compute402Adapter, isMockMode } from "@/lib/compute402Adapter";
import { normalizeWeb3Error } from "@/lib/config";
import {
  formatAvax,
  formatUsdc,
  getSnowtraceTxUrl,
  shortenHash,
} from "@/lib/format";
import { connectFujiWallet } from "@/lib/fujiClient";
import { liveAdapterInstance } from "@/lib/liveAdapter";
import { createInitialMockSnapshot } from "@/lib/mockAdapter";
import type {
  ActiveGpuLease,
  Compute402Snapshot,
  EscrowCountdownState,
  GpuNode,
  PromptMessage,
  ProtocolStats,
  RegisterNodeInput,
  StartLeaseInput,
  UserWalletState,
  X402StepEvent,
  X402StepId,
} from "@/lib/types";

export type AppTab = "lease" | "playground" | "market" | "host" | "docs";

export interface ActionLoadingState {
  lease: boolean;
  leaseAction: boolean;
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

export interface ActiveNodeAction {
  nodeId: string;
  action: "buy" | "slash" | "clawback" | "timeout";
}

export interface DividendTickEvent {
  delta: number;
  at: number;
}

export interface StageActProgress {
  act1Done: boolean;
  act2Done: boolean;
  act3Done: boolean;
  act4Done: boolean;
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

const INITIAL_ACT_PROGRESS: StageActProgress = {
  act1Done: false,
  act2Done: false,
  act3Done: false,
  act4Done: false,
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
  activeLease: ActiveGpuLease | null;
  messages: PromptMessage[];
  streamingText: string;
  steps: X402StepsMap;
  activeStepSummary: string;
  escrowCountdown: EscrowCountdownState | null;
  escrowRemainingSec: number | null;
  lastReceiptMeta: LastReceiptMeta;
  lastDividendEvent: DividendTickEvent | null;
  actProgress: StageActProgress;
  loading: ActionLoadingState;
  activeNodeAction: ActiveNodeAction | null;
  isMockMode: boolean;
  activeTab: AppTab;
  hasUnreadDividendTick: boolean;
  setActiveTab: (tab: AppTab) => void;
  toggleDemoSession: () => void;
  toggleConnectWallet: () => Promise<void>;
  startGpuLease: (input: StartLeaseInput) => Promise<boolean>;
  extendGpuLease: (leaseId: string, extraHours?: number) => Promise<boolean>;
  terminateAndRefundLease: (leaseId: string) => Promise<boolean>;
  cancelLeaseEarly: (leaseId: string) => Promise<boolean>;
  executePrompt: (prompt: string) => Promise<boolean>;
  cancelPrompt: () => void;
  setNodeLoadShedding: (nodeId: string, killed: boolean) => Promise<void>;
  triggerSimulatedFailure: (nodeId: string) => Promise<void>;
  buyShares: (nodeId: string, amountUsdc: number) => Promise<boolean>;
  claimDividends: (nodeId?: string) => Promise<boolean>;
  slashNode: (nodeId: string) => Promise<boolean>;
  clawbackUnvested: (nodeId: string) => Promise<boolean>;
  registerNode: (input: RegisterNodeInput) => Promise<boolean>;
  resetDemo: () => Promise<void>;
}

const Compute402Context = React.createContext<Compute402ContextValue | null>(
  null
);

const INITIAL_LOADING: ActionLoadingState = {
  lease: false,
  leaseAction: false,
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
    browserAddress: Address | null;
  }>({
    isDemoSession: initialSnapshot.wallet.isDemoSession,
    isConnected: initialSnapshot.wallet.isConnected,
    browserAddress: null,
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
  const [lastDividendEvent, setLastDividendEvent] =
    React.useState<DividendTickEvent | null>(null);
  const [actProgress, setActProgress] =
    React.useState<StageActProgress>(INITIAL_ACT_PROGRESS);
  const [loading, setLoading] =
    React.useState<ActionLoadingState>(INITIAL_LOADING);
  const [activeNodeAction, setActiveNodeAction] =
    React.useState<ActiveNodeAction | null>(null);

  const [activeLease, setActiveLease] = React.useState<ActiveGpuLease | null>(
    null
  );
  const [activeTab, setActiveTabState] = React.useState<AppTab>("lease");
  const [hasUnreadDividendTick, setHasUnreadDividendTick] =
    React.useState<boolean>(false);

  const activeTabRef = React.useRef<AppTab>(activeTab);
  const walletSessionRef = React.useRef(walletSession);
  const sessionGenRef = React.useRef<number>(0);
  const inFlightRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  React.useEffect(() => {
    walletSessionRef.current = walletSession;
  }, [walletSession]);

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

  const enableDemoSession = React.useCallback(() => {
    const next = {
      isDemoSession: true,
      isConnected: true,
      browserAddress: walletSessionRef.current.browserAddress,
    };
    walletSessionRef.current = next;
    setWalletSession(next);
    if (!isMockMode) {
      liveAdapterInstance.configureSigner({
        useDemoSession: true,
        browserAddress: next.browserAddress,
      });
      void compute402Adapter
        .getInitialSnapshot()
        .then((snap) => {
          setNodes(snap.nodes);
          setBaseWallet(snap.wallet);
          setStats(snap.stats);
        })
        .catch(() => null);
    }
    toast.success("Demo Session active — instant signing");
  }, []);

  const toggleDemoSession = React.useCallback(() => {
    const prev = walletSessionRef.current;
    const nextDemo = !prev.isDemoSession;
    const next = nextDemo
      ? {
          isDemoSession: true,
          isConnected: true,
          browserAddress: prev.browserAddress,
        }
      : {
          isDemoSession: false,
          isConnected: Boolean(prev.browserAddress),
          browserAddress: prev.browserAddress,
        };
    walletSessionRef.current = next;
    setWalletSession(next);

    if (!isMockMode) {
      liveAdapterInstance.configureSigner({
        useDemoSession: next.isDemoSession,
        browserAddress: next.browserAddress,
      });
      void compute402Adapter
        .getInitialSnapshot()
        .then((snap) => {
          setNodes(snap.nodes);
          setBaseWallet(snap.wallet);
          setStats(snap.stats);
        })
        .catch(() => null);
    }

    if (nextDemo) {
      toast.success("Demo Session active — instant signing");
    } else {
      toast.info("Standard wallet mode");
    }
  }, []);

  const toggleConnectWallet = React.useCallback(async () => {
    const prev = walletSessionRef.current;
    if (prev.isDemoSession) {
      toast.info("Demo Session active — instant signing");
      return;
    }

    if (isMockMode) {
      const nextConnected = !prev.isConnected;
      const next = { ...prev, isConnected: nextConnected };
      walletSessionRef.current = next;
      setWalletSession(next);
      if (nextConnected) {
        toast.success("Wallet connected", {
          description: "Avalanche Fuji (43113) session ready.",
        });
      } else {
        toast.info("Wallet disconnected");
      }
      return;
    }

    // Live Mode: real MetaMask / Core Wallet connect + Fuji 0xa869 auto-switch
    if (prev.isConnected) {
      const next = {
        isDemoSession: false,
        isConnected: false,
        browserAddress: null,
      };
      walletSessionRef.current = next;
      setWalletSession(next);
      liveAdapterInstance.configureSigner({
        useDemoSession: false,
        browserAddress: null,
      });
      toast.info("Wallet disconnected");
      return;
    }

    try {
      const address = await connectFujiWallet();
      const next = {
        isDemoSession: false,
        isConnected: true,
        browserAddress: address,
      };
      walletSessionRef.current = next;
      setWalletSession(next);
      liveAdapterInstance.configureSigner({
        useDemoSession: false,
        browserAddress: address,
      });
      const snapshot = await compute402Adapter.getInitialSnapshot();
      setNodes(snapshot.nodes);
      setBaseWallet(snapshot.wallet);
      setStats(snapshot.stats);
      toast.success("Fuji Wallet connected", {
        description: `${address.slice(0, 6)}...${address.slice(-4)} on Avalanche Fuji`,
      });
    } catch (error) {
      toast.error("Wallet connection failed", {
        description: normalizeWeb3Error(error),
      });
    }
  }, []);

  const ensureSignerReady = React.useCallback((): boolean => {
    const session = walletSessionRef.current;
    if (session.isDemoSession || session.isConnected) {
      return true;
    }
    toast.warning("Wallet disconnected", {
      description: "Enable Demo Session or connect wallet in top-right",
      action: {
        label: "Enable Demo",
        onClick: () => enableDemoSession(),
      },
    });
    return false;
  }, [enableDemoSession]);

  const wallet = React.useMemo<UserWalletState>(
    () => ({
      ...baseWallet,
      address:
        !walletSession.isDemoSession && walletSession.browserAddress
          ? walletSession.browserAddress
          : baseWallet.address,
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

  const startGpuLease = React.useCallback(
    async (input: StartLeaseInput): Promise<boolean> => {
      if (inFlightRef.current.has("lease")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("lease");
      setActionLoading("lease", true);
      try {
        const result = await compute402Adapter.createLease(input, {
          onLeaseUpdate: (lease) => {
            if (opGen !== sessionGenRef.current) return;
            setActiveLease(lease);
          },
          onSnapshot: (snapshot) => {
            if (opGen !== sessionGenRef.current) return;
            applySnapshot(snapshot);
          },
          onEpochSettled: ({ lease, epoch, dividendTickUsdc }) => {
            if (opGen !== sessionGenRef.current) return;
            setActProgress((prev) => ({ ...prev, act1Done: true }));
            if (dividendTickUsdc > 0) {
              setLastDividendEvent({ delta: dividendTickUsdc, at: Date.now() });
              if (activeTabRef.current !== "market") {
                setHasUnreadDividendTick(true);
              }
            }
            showTxToast(
              "success",
              `Epoch ${epoch.epochIndex}/${lease.totalEpochs} Settled on Fuji`,
              `${formatUsdc(epoch.amountUsdc, 4)} split 70/25/5 · +25% IPO vesting unlocked`,
              epoch.txHash
            );
          },
          onPowerLoss: (lease) => {
            if (opGen !== sessionGenRef.current) return;
            toast.warning("POWER_LOSS_DETECTED", {
              description: `${lease.nodeName} dropped container heartbeats. Refund unlocks after grace window.`,
            });
          },
          onCompleted: (lease) => {
            if (opGen !== sessionGenRef.current) return;
            toast.success("GPU Lease Completed", {
              description: `${lease.nodeName} settled all ${lease.totalEpochs}/${lease.totalEpochs} epochs cleanly.`,
            });
          },
        });
        if (opGen !== sessionGenRef.current) return false;
        setActiveLease(result.lease);
        applySnapshot(result.snapshot);
        showTxToast(
          "success",
          "Sandboxed GPU Lease Launched",
          `${result.lease.workloadType} on ${result.lease.nodeName} (${formatUsdc(result.lease.totalLockedUsdc, 2)} escrowed)`,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Failed to launch GPU lease";
        if (message !== "Demo session was reset.") {
          toast.error("GPU Lease failed", { description: message });
        }
        return false;
      } finally {
        inFlightRef.current.delete("lease");
        if (opGen === sessionGenRef.current) {
          setActionLoading("lease", false);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const extendGpuLease = React.useCallback(
    async (leaseId: string, extraHours = 1): Promise<boolean> => {
      if (inFlightRef.current.has("leaseAction")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("leaseAction");
      setActionLoading("leaseAction", true);
      try {
        const result = await compute402Adapter.extendLease(leaseId, extraHours);
        if (opGen !== sessionGenRef.current) return false;
        setActiveLease(result.lease);
        applySnapshot(result.snapshot);
        showTxToast(
          "success",
          `Extended GPU Lease (+${extraHours} Hr)`,
          result.summary,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        toast.error("Lease extension failed", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
        return false;
      } finally {
        inFlightRef.current.delete("leaseAction");
        if (opGen === sessionGenRef.current) {
          setActionLoading("leaseAction", false);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const terminateAndRefundLease = React.useCallback(
    async (leaseId: string): Promise<boolean> => {
      if (inFlightRef.current.has("leaseAction")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("leaseAction");
      setActionLoading("leaseAction", true);
      try {
        const result = await compute402Adapter.terminateAndRefundLease(leaseId);
        if (opGen !== sessionGenRef.current) return false;
        setActiveLease(result.lease);
        applySnapshot(result.snapshot);
        setActProgress((prev) => ({ ...prev, act2Done: true }));
        showTxToast(
          "info",
          "Power-Cut Refund Claimed (100%)",
          result.summary,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        toast.error("Refund unavailable", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
        return false;
      } finally {
        inFlightRef.current.delete("leaseAction");
        if (opGen === sessionGenRef.current) {
          setActionLoading("leaseAction", false);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const cancelLeaseEarly = React.useCallback(
    async (leaseId: string): Promise<boolean> => {
      if (inFlightRef.current.has("leaseAction")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("leaseAction");
      setActionLoading("leaseAction", true);
      try {
        const prevClaimable = baseWallet.claimableDividendsUsdc;
        const result = await compute402Adapter.cancelLeaseEarly(leaseId);
        if (opGen !== sessionGenRef.current) return false;
        setActiveLease(result.lease);
        applySnapshot(result.snapshot);
        const divDelta =
          result.snapshot.wallet.claimableDividendsUsdc - prevClaimable;
        if (divDelta > 0.00001) {
          setLastDividendEvent({ delta: divDelta, at: Date.now() });
          if (activeTabRef.current !== "market") {
            setHasUnreadDividendTick(true);
          }
        }
        showTxToast(
          "info",
          "Lease Stopped & Unused Refunded",
          result.summary,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        toast.error("Early stop failed", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
        return false;
      } finally {
        inFlightRef.current.delete("leaseAction");
        if (opGen === sessionGenRef.current) {
          setActionLoading("leaseAction", false);
        }
      }
    },
    [applySnapshot, baseWallet.claimableDividendsUsdc, ensureSignerReady, setActionLoading]
  );

  const executePrompt = React.useCallback(
    async (prompt: string): Promise<boolean> => {
      const trimmed = prompt.trim();
      if (!trimmed) return false;
      if (inFlightRef.current.has("prompt")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("prompt");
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

      const PROMPT_TIMEOUT_MS = 65_000;
      let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

      try {
        const timeoutPromise = new Promise<never>((_resolve, reject) => {
          timeoutTimer = setTimeout(() => {
            reject(
              new Error(
                "Transaction timed out waiting for wallet confirmation — you can retry now."
              )
            );
          }, PROMPT_TIMEOUT_MS);
        });

        const result = await Promise.race([
          compute402Adapter.executePrompt(trimmed, {
            onStep: (event) => {
              if (opGen !== sessionGenRef.current) return;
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
              if (opGen !== sessionGenRef.current) return;
              setStreamingText(fullText);
            },
            onSnapshot: (snapshot) => {
              if (opGen !== sessionGenRef.current) return;
              applySnapshot(snapshot);
            },
            onEscrowTick: (countdown) => {
              if (opGen !== sessionGenRef.current) return;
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
              if (opGen !== sessionGenRef.current) return;
              setLastReceiptMeta((prev) => ({
                ...prev,
                settlementTxHash: txHash,
                settlementNodeName: nodeName,
                failedOverFrom,
                dividendTickUsdc,
              }));
              if (dividendTickUsdc > 0) {
                setLastDividendEvent({ delta: dividendTickUsdc, at: Date.now() });
                setActProgress((prev) => ({ ...prev, act1Done: true }));
                if (activeTabRef.current !== "market") {
                  setHasUnreadDividendTick(true);
                }
              } else if (!failedOverFrom) {
                setActProgress((prev) => ({ ...prev, act1Done: true }));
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
              if (opGen !== sessionGenRef.current) return;
              applySnapshot(snapshot);
              setLastReceiptMeta((prev) => ({
                ...prev,
                refundTxHash: txHash,
              }));
              setActProgress((prev) => ({ ...prev, act2Done: true }));
              setActiveStepSummary("Auto-refunded $0.002 USDC");
              showTxToast(
                "info",
                "Escrow 100% Refunded",
                `${formatUsdc(amountUsdc, 4)} USDC returned from ${nodeName}`,
                txHash
              );
            },
          }),
          timeoutPromise,
        ]);

        if (opGen !== sessionGenRef.current) return false;
        setStreamingText("");
        setMessages((prev) => [...prev, result.assistantMessage]);
        applySnapshot(result.snapshot);
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Prompt execution failed.";
        // Clear any spinner steps left in active state on failure/timeout
        setSteps((prev) => {
          const next = { ...prev };
          (Object.keys(next) as X402StepId[]).forEach((key) => {
            if (next[key].status === "active") {
              next[key] = { ...next[key], status: "idle" };
            }
          });
          return next;
        });
        setStreamingText("");
        setActiveStepSummary("Protected by 8s Escrow");
        if (message !== "Demo session was reset.") {
          toast.error("Prompt failed", { description: message });
        }
        return false;
      } finally {
        if (timeoutTimer) clearTimeout(timeoutTimer);
        inFlightRef.current.delete("prompt");
        if (opGen === sessionGenRef.current) {
          setActionLoading("prompt", false);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const cancelPrompt = React.useCallback(() => {
    if (!inFlightRef.current.has("prompt") && !loading.prompt) return;
    sessionGenRef.current += 1;
    inFlightRef.current.delete("prompt");
    setActionLoading("prompt", false);
    setStreamingText("");
    setSteps(createIdleSteps());
    setEscrowCountdown(null);
    setEscrowDeadlineMs(null);
    setActiveStepSummary("Execution cancelled");
    toast.info("Prompt execution stopped", {
      description: "Pending wallet/network request was cancelled.",
    });
  }, [loading.prompt, setActionLoading]);

  const setNodeLoadShedding = React.useCallback(
    async (nodeId: string, killed: boolean) => {
      if (inFlightRef.current.has(`toggle:${nodeId}`)) return;
      const opGen = sessionGenRef.current;
      inFlightRef.current.add(`toggle:${nodeId}`);
      setActionLoading("toggleNode", true);
      try {
        const snapshot = await compute402Adapter.setNodeLoadShedding(
          nodeId,
          killed
        );
        if (opGen !== sessionGenRef.current) return;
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
        if (opGen !== sessionGenRef.current) return;
        toast.error("Could not update node power", {
          description: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        inFlightRef.current.delete(`toggle:${nodeId}`);
        if (opGen === sessionGenRef.current) {
          setActionLoading("toggleNode", false);
        }
      }
    },
    [applySnapshot, setActionLoading]
  );

  const triggerSimulatedFailure = React.useCallback(
    async (nodeId: string) => {
      const lockKey = `timeout:${nodeId}`;
      if (inFlightRef.current.has(lockKey)) return;
      const opGen = sessionGenRef.current;
      inFlightRef.current.add(lockKey);
      setActiveNodeAction({ nodeId, action: "timeout" });
      try {
        const snapshot =
          await compute402Adapter.triggerSimulatedFailure(nodeId);
        if (opGen !== sessionGenRef.current) return;
        applySnapshot(snapshot);
        const target = snapshot.nodes.find((n) => n.id === nodeId);
        if (target) {
          if (target.consecutiveFailures >= target.maxFailures) {
            toast.warning("3/3 Failures — Slash Bond Unlocked", {
              description: `${target.name} missed 3 consecutive prompts. Bond slashing is now active.`,
            });
          } else {
            toast.warning("Node Timeout Recorded", {
              description: `${target.name} recorded ${target.consecutiveFailures}/${target.maxFailures} consecutive failures.`,
            });
          }
        }
      } catch (error) {
        if (opGen !== sessionGenRef.current) return;
        const message =
          error instanceof Error ? error.message : "Unknown error";
        if (message !== "Demo session was reset.") {
          toast.error("Could not record timeout", { description: message });
        }
      } finally {
        inFlightRef.current.delete(lockKey);
        if (opGen === sessionGenRef.current) {
          setActiveNodeAction(null);
        }
      }
    },
    [applySnapshot]
  );

  const buyShares = React.useCallback(
    async (nodeId: string, amountUsdc: number): Promise<boolean> => {
      const lockKey = `buy:${nodeId}`;
      if (inFlightRef.current.has(lockKey)) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add(lockKey);
      setActionLoading("buyShares", true);
      setActiveNodeAction({ nodeId, action: "buy" });
      try {
        const result = await compute402Adapter.buyShares(nodeId, amountUsdc);
        if (opGen !== sessionGenRef.current) return false;
        applySnapshot(result.snapshot);
        showTxToast(
          "success",
          "GPU Micro-Equity Purchased",
          result.summary,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Unknown error";
        if (message !== "Demo session was reset.") {
          toast.error("Share purchase failed", { description: message });
        }
        return false;
      } finally {
        inFlightRef.current.delete(lockKey);
        if (opGen === sessionGenRef.current) {
          setActionLoading("buyShares", false);
          setActiveNodeAction(null);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const claimDividends = React.useCallback(
    async (nodeId?: string): Promise<boolean> => {
      if (inFlightRef.current.has("claim")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("claim");
      setActionLoading("claimDividends", true);
      try {
        const result = await compute402Adapter.claimDividends(nodeId);
        if (opGen !== sessionGenRef.current) return false;
        applySnapshot(result.snapshot);
        setHasUnreadDividendTick(false);
        setLastDividendEvent(null);
        showTxToast(
          "success",
          "Dividends Claimed to Wallet",
          `${formatUsdc(result.claimedUsdc, 4)} USDC added to balance`,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Unknown error";
        if (message !== "Demo session was reset.") {
          toast.error("Claim failed", { description: message });
        }
        return false;
      } finally {
        inFlightRef.current.delete("claim");
        if (opGen === sessionGenRef.current) {
          setActionLoading("claimDividends", false);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const slashNode = React.useCallback(
    async (nodeId: string): Promise<boolean> => {
      const lockKey = `slash:${nodeId}`;
      if (inFlightRef.current.has(lockKey)) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add(lockKey);
      setActionLoading("slashNode", true);
      setActiveNodeAction({ nodeId, action: "slash" });
      try {
        const result = await compute402Adapter.slashNode(nodeId);
        if (opGen !== sessionGenRef.current) return false;
        applySnapshot(result.snapshot);
        showTxToast(
          "warning",
          "Operator Bond Slashed",
          `${formatAvax(result.slashedAvax)} redistributed to shareholders`,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Unknown error";
        if (message !== "Demo session was reset.") {
          toast.error("Slashing unavailable", { description: message });
        }
        return false;
      } finally {
        inFlightRef.current.delete(lockKey);
        if (opGen === sessionGenRef.current) {
          setActionLoading("slashNode", false);
          setActiveNodeAction(null);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const clawbackUnvested = React.useCallback(
    async (nodeId: string): Promise<boolean> => {
      const lockKey = `clawback:${nodeId}`;
      if (inFlightRef.current.has(lockKey)) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add(lockKey);
      setActionLoading("clawback", true);
      setActiveNodeAction({ nodeId, action: "clawback" });
      try {
        const result = await compute402Adapter.clawbackUnvested(nodeId);
        if (opGen !== sessionGenRef.current) return false;
        applySnapshot(result.snapshot);
        setActProgress((prev) => ({ ...prev, act3Done: true }));
        showTxToast(
          "success",
          "Unvested Capital Recovered",
          result.summary,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Unknown error";
        if (message !== "Demo session was reset.") {
          toast.error("Clawback failed", { description: message });
        }
        return false;
      } finally {
        inFlightRef.current.delete(lockKey);
        if (opGen === sessionGenRef.current) {
          setActionLoading("clawback", false);
          setActiveNodeAction(null);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const registerNode = React.useCallback(
    async (input: RegisterNodeInput): Promise<boolean> => {
      if (inFlightRef.current.has("register")) return false;
      if (!ensureSignerReady()) return false;

      const opGen = sessionGenRef.current;
      inFlightRef.current.add("register");
      setActionLoading("registerNode", true);
      try {
        const result = await compute402Adapter.registerNode(input);
        if (opGen !== sessionGenRef.current) return false;
        applySnapshot(result.snapshot);
        setActProgress((prev) => ({ ...prev, act4Done: true }));
        showTxToast(
          "success",
          "GPU Node Live on Fuji",
          result.summary,
          result.txHash
        );
        return true;
      } catch (error) {
        if (opGen !== sessionGenRef.current) return false;
        const message =
          error instanceof Error ? error.message : "Unknown error";
        if (message !== "Demo session was reset.") {
          toast.error("Registration failed", { description: message });
        }
        return false;
      } finally {
        inFlightRef.current.delete("register");
        if (opGen === sessionGenRef.current) {
          setActionLoading("registerNode", false);
        }
      }
    },
    [applySnapshot, ensureSignerReady, setActionLoading]
  );

  const resetDemo = React.useCallback(async () => {
    if (inFlightRef.current.has("reset")) return;
    inFlightRef.current.clear();
    inFlightRef.current.add("reset");
    sessionGenRef.current += 1;
    setLoading({ ...INITIAL_LOADING, reset: true });
    setActiveNodeAction(null);

    try {
      const snapshot = await compute402Adapter.resetDemo();
      applySnapshot(snapshot);
      const restoredSession = {
        isDemoSession: snapshot.wallet.isDemoSession,
        isConnected: snapshot.wallet.isConnected,
        browserAddress: walletSessionRef.current.browserAddress,
      };
      walletSessionRef.current = restoredSession;
      setWalletSession(restoredSession);
      setMessages([]);
      setActiveLease(null);
      setStreamingText("");
      setSteps(createIdleSteps());
      setEscrowCountdown(null);
      setEscrowDeadlineMs(null);
      setLastReceiptMeta(INITIAL_RECEIPT_META);
      setLastDividendEvent(null);
      setActProgress(INITIAL_ACT_PROGRESS);
      setHasUnreadDividendTick(false);
      setActiveStepSummary("Protected by 8s Escrow");
      toast.info("Demo Session Reset", {
        description: "Restored $25.00 USDC, 3 healthy GPUs, and initial shares.",
      });
    } finally {
      inFlightRef.current.delete("reset");
      setLoading(INITIAL_LOADING);
    }
  }, [applySnapshot]);

  const value = React.useMemo<Compute402ContextValue>(
    () => ({
      nodes,
      wallet,
      stats,
      activeLease,
      messages,
      streamingText,
      steps,
      activeStepSummary,
      escrowCountdown,
      escrowRemainingSec,
      lastReceiptMeta,
      lastDividendEvent,
      actProgress,
      loading,
      activeNodeAction,
      isMockMode,
      activeTab,
      hasUnreadDividendTick,
      setActiveTab,
      toggleDemoSession,
      toggleConnectWallet,
      startGpuLease,
      extendGpuLease,
      terminateAndRefundLease,
      cancelLeaseEarly,
      executePrompt,
      cancelPrompt,
      setNodeLoadShedding,
      triggerSimulatedFailure,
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
      activeLease,
      messages,
      streamingText,
      steps,
      activeStepSummary,
      escrowCountdown,
      escrowRemainingSec,
      lastReceiptMeta,
      lastDividendEvent,
      actProgress,
      loading,
      activeNodeAction,
      activeTab,
      hasUnreadDividendTick,
      setActiveTab,
      toggleDemoSession,
      toggleConnectWallet,
      startGpuLease,
      extendGpuLease,
      terminateAndRefundLease,
      cancelLeaseEarly,
      executePrompt,
      cancelPrompt,
      setNodeLoadShedding,
      triggerSimulatedFailure,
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
