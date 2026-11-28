"use client";

import { useMemo } from "react";
import type { Address, Hex } from "viem";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWatchContractEvent,
  useWriteContract,
} from "wagmi";
import {
  compute402RouterAbi,
  computeLeaseManagerAbi,
  nodeRegistryAndVaultAbi,
  nodeRevenueTokenAbi,
  usdcAbi,
} from "../abis";
import {
  AVALANCHE_FUJI_CHAIN_ID,
  FUJI_DEPLOYMENTS,
  parseShares,
} from "../addresses";
import {
  EscrowStatus,
  LeaseStatus,
  type EscrowOnChainInfo,
  type LeaseOnChainInfo,
  type NodeOnChainInfo,
} from "../types";

export interface UseNodeInfoOptions {
  registryAddress?: Address;
  enabled?: boolean;
}

/**
 * Reads `NodeRegistryAndVault.nodes(nodeId)` and returns a typed `NodeOnChainInfo`.
 */
export function useNodeInfo(nodeId: bigint, options?: UseNodeInfoOptions) {
  const registryAddress = options?.registryAddress ?? FUJI_DEPLOYMENTS.registry;
  const enabled = options?.enabled ?? nodeId > 0n;

  const query = useReadContract({
    address: registryAddress,
    abi: nodeRegistryAndVaultAbi,
    functionName: "nodes",
    args: [nodeId],
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled },
  });

  const node = useMemo<NodeOnChainInfo | undefined>(() => {
    const raw = query.data;
    if (!raw) return undefined;
    return {
      host: raw.host,
      revenueToken: raw.revenueToken,
      metadataURI: raw.metadataURI,
      avaxBond: raw.avaxBond,
      maxShares: raw.maxShares,
      sharesSold: raw.sharesSold,
      sharePriceUsdc: raw.sharePriceUsdc,
      totalRaisedNetUsdc: raw.totalRaisedNetUsdc,
      hostWithdrawnUsdc: raw.hostWithdrawnUsdc,
      totalProtocolRevenue: raw.totalProtocolRevenue,
      targetRevenueForFullVest: raw.targetRevenueForFullVest,
      completedInferences: raw.completedInferences,
      remainingUnvestedUsdc: raw.remainingUnvestedUsdc,
      consecutiveFailures: Number(raw.consecutiveFailures),
      isActive: raw.isActive,
      isSlashed: raw.isSlashed,
      hasClawbackOccurred: raw.hasClawbackOccurred,
    };
  }, [query.data]);

  return {
    ...query,
    data: node,
    node,
  };
}

export interface UseVestedAmountOptions {
  registryAddress?: Address;
  enabled?: boolean;
}

/**
 * Reads cumulative unlocked milestone-vested IPO USDC for a compute node.
 */
export function useVestedAmount(nodeId: bigint, options?: UseVestedAmountOptions) {
  const registryAddress = options?.registryAddress ?? FUJI_DEPLOYMENTS.registry;
  const enabled = options?.enabled ?? nodeId > 0n;

  return useReadContract({
    address: registryAddress,
    abi: nodeRegistryAndVaultAbi,
    functionName: "vestedAmount",
    args: [nodeId],
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled },
  });
}

export interface UseEscrowOptions {
  routerAddress?: Address;
}

/**
 * Reads `Compute402Router.escrows(requestId)` and maps the tuple into `EscrowOnChainInfo`.
 */
export function useEscrow(requestId?: Hex, options?: UseEscrowOptions) {
  const routerAddress = options?.routerAddress ?? FUJI_DEPLOYMENTS.router;

  const query = useReadContract({
    address: routerAddress,
    abi: compute402RouterAbi,
    functionName: "escrows",
    args: requestId ? [requestId] : undefined,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled: Boolean(requestId) },
  });

  const escrow = useMemo<EscrowOnChainInfo | undefined>(() => {
    const raw = query.data;
    if (!raw) return undefined;
    const [payer, nodeId, amountUsdc, expiresAt, status] = raw;
    return {
      payer,
      nodeId,
      amountUsdc,
      expiresAt,
      status: Number(status) as EscrowStatus,
    };
  }, [query.data]);

  return {
    ...query,
    data: escrow,
    escrow,
  };
}

/**
 * Reads the active `Compute402Router.escrowTTL()` timeout window in seconds.
 */
export function useRouterTTL(options?: { routerAddress?: Address }) {
  const routerAddress = options?.routerAddress ?? FUJI_DEPLOYMENTS.router;

  return useReadContract({
    address: routerAddress,
    abi: compute402RouterAbi,
    functionName: "escrowTTL",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });
}

/**
 * Reads pending USDC and slashed AVAX dividends for `holder` (defaults to connected wallet) on a `NodeRevenueToken`.
 */
export function usePendingDividends(revenueToken?: Address, holder?: Address) {
  const { address: connectedAddress } = useAccount();
  const targetHolder = holder ?? connectedAddress;

  const query = useReadContract({
    address: revenueToken,
    abi: nodeRevenueTokenAbi,
    functionName: "pendingDividends",
    args: targetHolder ? [targetHolder] : undefined,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled: Boolean(revenueToken && targetHolder) },
  });

  return {
    ...query,
    pendingUsdc: query.data?.[0] ?? 0n,
    pendingAvax: query.data?.[1] ?? 0n,
  };
}

/**
 * Reads a holder's 18-decimal share balance on a `NodeRevenueToken`.
 */
export function useShareBalance(revenueToken?: Address, holder?: Address) {
  const { address: connectedAddress } = useAccount();
  const targetHolder = holder ?? connectedAddress;

  return useReadContract({
    address: revenueToken,
    abi: nodeRevenueTokenAbi,
    functionName: "balanceOf",
    args: targetHolder ? [targetHolder] : undefined,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled: Boolean(revenueToken && targetHolder) },
  });
}

/**
 * Reads the 6-decimal USDC balance for `address` (defaults to connected wallet).
 */
export function useUsdcBalance(
  address?: Address,
  options?: { usdcAddress?: Address }
) {
  const { address: connectedAddress } = useAccount();
  const targetAddress = address ?? connectedAddress;
  const usdcAddress = options?.usdcAddress ?? FUJI_DEPLOYMENTS.usdc;

  return useReadContract({
    address: usdcAddress,
    abi: usdcAbi,
    functionName: "balanceOf",
    args: targetAddress ? [targetAddress] : undefined,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled: Boolean(targetAddress) },
  });
}

/**
 * Reads the 6-decimal USDC allowance granted by `owner` (defaults to connected wallet) to `spender`.
 */
export function useUsdcAllowance(
  owner?: Address,
  spender?: Address,
  options?: { usdcAddress?: Address }
) {
  const { address: connectedAddress } = useAccount();
  const targetOwner = owner ?? connectedAddress;
  const usdcAddress = options?.usdcAddress ?? FUJI_DEPLOYMENTS.usdc;

  return useReadContract({
    address: usdcAddress,
    abi: usdcAbi,
    functionName: "allowance",
    args: targetOwner && spender ? [targetOwner, spender] : undefined,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled: Boolean(targetOwner && spender) },
  });
}

/**
 * Write hook to approve USDC spending for `Compute402Router` or `NodeRegistryAndVault`.
 */
export function useApproveUsdc(usdcAddress: Address = FUJI_DEPLOYMENTS.usdc) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function approveUsdc(spender: Address, amount: bigint): Promise<Hex> {
    return writeContractAsync({
      address: usdcAddress,
      abi: usdcAbi,
      functionName: "approve",
      args: [spender, amount],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    approveUsdc,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to buy primary-market revenue shares on `NodeRegistryAndVault`.
 */
export function useBuyShares(registryAddress: Address = FUJI_DEPLOYMENTS.registry) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function buyShares(nodeId: bigint, shareAmount: bigint): Promise<Hex> {
    return writeContractAsync({
      address: registryAddress,
      abi: nodeRegistryAndVaultAbi,
      functionName: "buyShares",
      args: [nodeId, shareAmount],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  async function buyWholeShares(nodeId: bigint, wholeShares: number | string | bigint): Promise<Hex> {
    return buyShares(nodeId, parseShares(wholeShares));
  }

  return {
    buyShares,
    buyWholeShares,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to claim accrued USDC and slashed AVAX dividends from a `NodeRevenueToken`.
 */
export function useClaimDividends() {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function claimDividends(revenueToken: Address): Promise<Hex> {
    return writeContractAsync({
      address: revenueToken,
      abi: nodeRevenueTokenAbi,
      functionName: "claimDividends",
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    claimDividends,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to burn revenue shares on a slashed node and claw back unvested IPO USDC + dividends.
 */
export function useClawbackUnvested(registryAddress: Address = FUJI_DEPLOYMENTS.registry) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function clawbackUnvested(nodeId: bigint, shareAmount: bigint): Promise<Hex> {
    return writeContractAsync({
      address: registryAddress,
      abi: nodeRegistryAndVaultAbi,
      functionName: "clawbackUnvested",
      args: [nodeId, shareAmount],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    clawbackUnvested,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook for a node host to withdraw unlocked milestone-vested IPO USDC proceeds.
 */
export function useClaimVestedProceeds(registryAddress: Address = FUJI_DEPLOYMENTS.registry) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function claimVestedProceeds(nodeId: bigint): Promise<Hex> {
    return writeContractAsync({
      address: registryAddress,
      abi: nodeRegistryAndVaultAbi,
      functionName: "claimVestedProceeds",
      args: [nodeId],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    claimVestedProceeds,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to permissionlessly slash a delinquent compute node once `consecutiveFailures >= 3`.
 */
export function useSlashNode(registryAddress: Address = FUJI_DEPLOYMENTS.registry) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function slashNode(nodeId: bigint): Promise<Hex> {
    return writeContractAsync({
      address: registryAddress,
      abi: nodeRegistryAndVaultAbi,
      functionName: "slashNode",
      args: [nodeId],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    slashNode,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Reads `NodeRegistryAndVault.getHourlyRate(nodeId)` (6-decimal USDC per hour).
 */
export function useHourlyRate(nodeId: bigint, options?: { registryAddress?: Address; enabled?: boolean }) {
  const registryAddress = options?.registryAddress ?? FUJI_DEPLOYMENTS.registry;
  const enabled = options?.enabled ?? nodeId > 0n;

  return useReadContract({
    address: registryAddress,
    abi: nodeRegistryAndVaultAbi,
    functionName: "getHourlyRate",
    args: [nodeId],
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled },
  });
}

/**
 * Reads `ComputeLeaseManager.getLease(leaseId)` and returns a typed `LeaseOnChainInfo`.
 */
export function useLease(leaseId?: Hex, options?: { leaseManagerAddress?: Address }) {
  const leaseManagerAddress = options?.leaseManagerAddress ?? FUJI_DEPLOYMENTS.leaseManager;

  const query = useReadContract({
    address: leaseManagerAddress,
    abi: computeLeaseManagerAbi,
    functionName: "getLease",
    args: leaseId ? [leaseId] : undefined,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    query: { enabled: Boolean(leaseId) },
  });

  const lease = useMemo<LeaseOnChainInfo | undefined>(() => {
    const raw = query.data;
    if (!raw) return undefined;
    return {
      leaseId: raw.leaseId,
      nodeId: raw.nodeId,
      renter: raw.renter,
      totalEpochs: raw.totalEpochs,
      settledEpochs: raw.settledEpochs,
      pricePerEpoch: raw.pricePerEpoch,
      totalLockedUsdc: raw.totalLockedUsdc,
      startedAt: raw.startedAt,
      lastEpochSettledAt: raw.lastEpochSettledAt,
      workloadType: raw.workloadType,
      status: Number(raw.status) as LeaseStatus,
    };
  }, [query.data]);

  return {
    ...query,
    data: lease,
    lease,
  };
}

/**
 * Write hook to create an escrowed hourly GPU lease on `ComputeLeaseManager`.
 */
export function useCreateLease(leaseManagerAddress: Address = FUJI_DEPLOYMENTS.leaseManager) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function createLease(
    leaseId: Hex,
    nodeId: bigint,
    hoursCount: bigint,
    workloadType: string
  ): Promise<Hex> {
    return writeContractAsync({
      address: leaseManagerAddress,
      abi: computeLeaseManagerAbi,
      functionName: "createLease",
      args: [leaseId, nodeId, hoursCount, workloadType],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    createLease,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to settle a completed epoch checkpoint on `ComputeLeaseManager`.
 */
export function useSettleEpoch(leaseManagerAddress: Address = FUJI_DEPLOYMENTS.leaseManager) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function settleEpoch(leaseId: Hex, telemetryHash: Hex): Promise<Hex> {
    return writeContractAsync({
      address: leaseManagerAddress,
      abi: computeLeaseManagerAbi,
      functionName: "settleEpoch",
      args: [leaseId, telemetryHash],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    settleEpoch,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to permissionlessly terminate a stalled GPU lease and refund unspent epochs.
 */
export function useTerminateAndRefund(leaseManagerAddress: Address = FUJI_DEPLOYMENTS.leaseManager) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function terminateAndRefund(leaseId: Hex): Promise<Hex> {
    return writeContractAsync({
      address: leaseManagerAddress,
      abi: computeLeaseManagerAbi,
      functionName: "terminateAndRefund",
      args: [leaseId],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    terminateAndRefund,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook for a renter to voluntarily cancel a GPU lease early without penalizing the host.
 */
export function useCancelEarly(leaseManagerAddress: Address = FUJI_DEPLOYMENTS.leaseManager) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function cancelEarly(leaseId: Hex): Promise<Hex> {
    return writeContractAsync({
      address: leaseManagerAddress,
      abi: computeLeaseManagerAbi,
      functionName: "cancelEarly",
      args: [leaseId],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    cancelEarly,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

/**
 * Write hook to permissionlessly refund an expired locked escrow back to its payer.
 */
export function useRefundExpired(routerAddress: Address = FUJI_DEPLOYMENTS.router) {
  const { writeContractAsync, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: AVALANCHE_FUJI_CHAIN_ID,
  });

  async function refundExpired(requestId: Hex): Promise<Hex> {
    return writeContractAsync({
      address: routerAddress,
      abi: compute402RouterAbi,
      functionName: "refundExpired",
      args: [requestId],
      chainId: AVALANCHE_FUJI_CHAIN_ID,
    });
  }

  return {
    refundExpired,
    hash,
    receipt: receipt.data,
    isPending,
    isConfirming: receipt.isLoading,
    isSuccess: receipt.isSuccess,
    error: error ?? receipt.error,
    reset,
  };
}

export interface EscrowLockedEventPayload {
  requestId: Hex;
  nodeId: bigint;
  payer: Address;
  amountUsdc: bigint;
  expiresAt: bigint;
  viaEIP3009: boolean;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface PaymentCapturedEventPayload {
  requestId: Hex;
  nodeId: bigint;
  responseHash: Hex;
  hostUsdc: bigint;
  shareholderUsdc: bigint;
  treasuryUsdc: bigint;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface EscrowRefundedEventPayload {
  requestId: Hex;
  nodeId: bigint;
  payer: Address;
  amountUsdc: bigint;
  triggeredBy: Address;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface NodeSlashedEventPayload {
  nodeId: bigint;
  caller: Address;
  slashedAvax: bigint;
  shareholderPoolAvax: bigint;
  treasuryAvax: bigint;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface SharesPurchasedEventPayload {
  nodeId: bigint;
  buyer: Address;
  shareAmount: bigint;
  grossUsdc: bigint;
  ipoFeeUsdc: bigint;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface DividendsClaimedEventPayload {
  nodeId: bigint;
  holder: Address;
  usdcAmount: bigint;
  avaxAmount: bigint;
  revenueToken: Address;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface UnvestedClawedBackEventPayload {
  nodeId: bigint;
  investor: Address;
  sharesBurned: bigint;
  unvestedUsdcReturned: bigint;
  dividendsUsdc: bigint;
  dividendsAvax: bigint;
  transactionHash: Hex | null;
  blockNumber: bigint | null;
}

export interface Compute402EventHandlers {
  onEscrowLocked?: (event: EscrowLockedEventPayload) => void;
  onPaymentCaptured?: (event: PaymentCapturedEventPayload) => void;
  onEscrowRefunded?: (event: EscrowRefundedEventPayload) => void;
  onNodeSlashed?: (event: NodeSlashedEventPayload) => void;
  onSharesPurchased?: (event: SharesPurchasedEventPayload) => void;
  onDividendsClaimed?: (event: DividendsClaimedEventPayload) => void;
  onUnvestedClawedBack?: (event: UnvestedClawedBackEventPayload) => void;
}

export interface UseCompute402EventsOptions {
  routerAddress?: Address;
  registryAddress?: Address;
  revenueTokenAddresses?: Address[];
  enabled?: boolean;
}

/**
 * Live event watcher subscribing to `Compute402Router`, `NodeRegistryAndVault`,
 * and `NodeRevenueToken` events on Avalanche Fuji via `wagmi` v2.
 */
export function useCompute402Events(
  handlers: Compute402EventHandlers,
  options?: UseCompute402EventsOptions
) {
  const routerAddress = options?.routerAddress ?? FUJI_DEPLOYMENTS.router;
  const registryAddress = options?.registryAddress ?? FUJI_DEPLOYMENTS.registry;
  const revenueTokenAddresses = options?.revenueTokenAddresses ?? [
    FUJI_DEPLOYMENTS.nodeARevenueToken,
    FUJI_DEPLOYMENTS.nodeBRevenueToken,
  ];
  const enabled = options?.enabled ?? true;

  useWatchContractEvent({
    address: routerAddress,
    abi: compute402RouterAbi,
    eventName: "EscrowLocked",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled: enabled && Boolean(handlers.onEscrowLocked),
    onLogs(logs) {
      for (const log of logs) {
        const { requestId, nodeId, payer, amountUsdc, expiresAt, viaEIP3009 } = log.args;
        if (
          requestId !== undefined &&
          nodeId !== undefined &&
          payer !== undefined &&
          amountUsdc !== undefined &&
          expiresAt !== undefined &&
          viaEIP3009 !== undefined
        ) {
          handlers.onEscrowLocked?.({
            requestId,
            nodeId,
            payer,
            amountUsdc,
            expiresAt,
            viaEIP3009,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });

  useWatchContractEvent({
    address: routerAddress,
    abi: compute402RouterAbi,
    eventName: "PaymentCaptured",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled: enabled && Boolean(handlers.onPaymentCaptured),
    onLogs(logs) {
      for (const log of logs) {
        const { requestId, nodeId, responseHash, hostUsdc, shareholderUsdc, treasuryUsdc } =
          log.args;
        if (
          requestId !== undefined &&
          nodeId !== undefined &&
          responseHash !== undefined &&
          hostUsdc !== undefined &&
          shareholderUsdc !== undefined &&
          treasuryUsdc !== undefined
        ) {
          handlers.onPaymentCaptured?.({
            requestId,
            nodeId,
            responseHash,
            hostUsdc,
            shareholderUsdc,
            treasuryUsdc,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });

  useWatchContractEvent({
    address: routerAddress,
    abi: compute402RouterAbi,
    eventName: "EscrowRefunded",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled: enabled && Boolean(handlers.onEscrowRefunded),
    onLogs(logs) {
      for (const log of logs) {
        const { requestId, nodeId, payer, amountUsdc, triggeredBy } = log.args;
        if (
          requestId !== undefined &&
          nodeId !== undefined &&
          payer !== undefined &&
          amountUsdc !== undefined &&
          triggeredBy !== undefined
        ) {
          handlers.onEscrowRefunded?.({
            requestId,
            nodeId,
            payer,
            amountUsdc,
            triggeredBy,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });

  useWatchContractEvent({
    address: registryAddress,
    abi: nodeRegistryAndVaultAbi,
    eventName: "NodeSlashed",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled: enabled && Boolean(handlers.onNodeSlashed),
    onLogs(logs) {
      for (const log of logs) {
        const { nodeId, caller, slashedAvax, shareholderPoolAvax, treasuryAvax } = log.args;
        if (
          nodeId !== undefined &&
          caller !== undefined &&
          slashedAvax !== undefined &&
          shareholderPoolAvax !== undefined &&
          treasuryAvax !== undefined
        ) {
          handlers.onNodeSlashed?.({
            nodeId,
            caller,
            slashedAvax,
            shareholderPoolAvax,
            treasuryAvax,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });

  useWatchContractEvent({
    address: registryAddress,
    abi: nodeRegistryAndVaultAbi,
    eventName: "SharesPurchased",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled: enabled && Boolean(handlers.onSharesPurchased),
    onLogs(logs) {
      for (const log of logs) {
        const { nodeId, buyer, shareAmount, grossUsdc, ipoFeeUsdc } = log.args;
        if (
          nodeId !== undefined &&
          buyer !== undefined &&
          shareAmount !== undefined &&
          grossUsdc !== undefined &&
          ipoFeeUsdc !== undefined
        ) {
          handlers.onSharesPurchased?.({
            nodeId,
            buyer,
            shareAmount,
            grossUsdc,
            ipoFeeUsdc,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });

  useWatchContractEvent({
    address: registryAddress,
    abi: nodeRegistryAndVaultAbi,
    eventName: "UnvestedClawedBack",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled: enabled && Boolean(handlers.onUnvestedClawedBack),
    onLogs(logs) {
      for (const log of logs) {
        const {
          nodeId,
          investor,
          sharesBurned,
          unvestedUsdcReturned,
          dividendsUsdc,
          dividendsAvax,
        } = log.args;
        if (
          nodeId !== undefined &&
          investor !== undefined &&
          sharesBurned !== undefined &&
          unvestedUsdcReturned !== undefined &&
          dividendsUsdc !== undefined &&
          dividendsAvax !== undefined
        ) {
          handlers.onUnvestedClawedBack?.({
            nodeId,
            investor,
            sharesBurned,
            unvestedUsdcReturned,
            dividendsUsdc,
            dividendsAvax,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });

  useWatchContractEvent({
    address: revenueTokenAddresses,
    abi: nodeRevenueTokenAbi,
    eventName: "DividendsClaimed",
    chainId: AVALANCHE_FUJI_CHAIN_ID,
    enabled:
      enabled &&
      Boolean(handlers.onDividendsClaimed) &&
      revenueTokenAddresses.length > 0,
    onLogs(logs) {
      for (const log of logs) {
        const { nodeId, holder, usdcAmount, avaxAmount } = log.args;
        if (
          nodeId !== undefined &&
          holder !== undefined &&
          usdcAmount !== undefined &&
          avaxAmount !== undefined
        ) {
          handlers.onDividendsClaimed?.({
            nodeId,
            holder,
            usdcAmount,
            avaxAmount,
            revenueToken: log.address,
            transactionHash: log.transactionHash,
            blockNumber: log.blockNumber,
          });
        }
      }
    },
  });
}
