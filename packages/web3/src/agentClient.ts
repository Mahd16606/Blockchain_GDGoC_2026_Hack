import {
  createPublicClient,
  createWalletClient,
  formatEther,
  http,
  isHex,
  zeroHash,
  type Address,
  type Hex,
  type PublicClient,
  type Transport,
  type WalletClient,
} from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import {
  compute402RouterAbi,
  computeLeaseManagerAbi,
  nodeRegistryAndVaultAbi,
  usdcAbi,
} from "./abis";
import {
  AVALANCHE_FUJI_RPC_URL,
  FUJI_DEPLOYMENTS,
  SHARE_DECIMALS,
  formatUsdc,
  getSnowtraceTxUrl,
} from "./addresses";
import {
  hashResponsePayload,
  signDeliveryAck as signDeliveryAckTyped,
  signReceiveWithAuthorization,
} from "./signing";
import {
  EscrowStatus,
  LeaseStatus,
  type Compute402DeploymentConfig,
  type EscrowOnChainInfo,
  type LeaseOnChainInfo,
  type NodeOnChainInfo,
  type SignedEIP3009Authorization,
  type TxExecutionResult,
} from "./types";

const SHARE_UNIT = 10n ** BigInt(SHARE_DECIMALS);

/**
 * Creates a read-only `viem` v2 PublicClient targeting Avalanche Fuji.
 */
export function createCompute402PublicClient(rpcUrl: string = AVALANCHE_FUJI_RPC_URL) {
  return createPublicClient({
    chain: avalancheFuji,
    transport: http(rpcUrl),
  });
}

export interface CreateDemoAgentClientOptions {
  rpcUrl?: string;
  deployments?: Partial<Compute402DeploymentConfig>;
}

export interface DemoAgentBalances {
  avax: bigint;
  usdc: bigint;
  formattedAvax: string;
  formattedUsdc: string;
}

export interface DemoAgentClient {
  address: Address;
  account: PrivateKeyAccount;
  publicClient: PublicClient<Transport, typeof avalancheFuji>;
  walletClient: WalletClient<Transport, typeof avalancheFuji, PrivateKeyAccount>;
  deployments: Compute402DeploymentConfig;
  getBalances: () => Promise<DemoAgentBalances>;
  getNodeInfo: (nodeId: bigint) => Promise<NodeOnChainInfo>;
  getEscrow: (requestId: Hex) => Promise<EscrowOnChainInfo>;
  signGaslessEscrowAuth: (
    amountUsdc: bigint,
    ttlSeconds?: number
  ) => Promise<SignedEIP3009Authorization>;
  signDeliveryAck: (
    requestId: Hex,
    responseTextOrHash: string | Hex,
    nodeId: bigint
  ) => Promise<Hex>;
  lockEscrow: (
    requestId: Hex,
    nodeId: bigint,
    amountUsdc: bigint
  ) => Promise<TxExecutionResult>;
  lockEscrowWithAuthorization: (
    requestId: Hex,
    nodeId: bigint,
    auth: SignedEIP3009Authorization
  ) => Promise<TxExecutionResult>;
  capturePayment: (
    requestId: Hex,
    responseHash: Hex,
    clientAckSig: Hex
  ) => Promise<TxExecutionResult>;
  refundExpired: (requestId: Hex) => Promise<TxExecutionResult>;
  slashNode: (nodeId: bigint) => Promise<TxExecutionResult>;
  buyShares: (nodeId: bigint, wholeShares: bigint) => Promise<TxExecutionResult>;
  clawbackUnvested: (nodeId: bigint, shareAmount: bigint) => Promise<TxExecutionResult>;
  getHourlyRate: (nodeId: bigint) => Promise<bigint>;
  getLease: (leaseId: Hex) => Promise<LeaseOnChainInfo>;
  createLease: (
    leaseId: Hex,
    nodeId: bigint,
    hoursCount: bigint,
    workloadType: string
  ) => Promise<TxExecutionResult>;
  settleEpoch: (leaseId: Hex, telemetryHash: Hex) => Promise<TxExecutionResult>;
  terminateAndRefund: (leaseId: Hex) => Promise<TxExecutionResult>;
  cancelEarly: (leaseId: Hex) => Promise<TxExecutionResult>;
}

function isBytes32Hex(value: string): value is Hex {
  return isHex(value) && value.length === 66;
}

/**
 * Creates a lightweight `viem` v2 wallet & relayer client backed by a local private key.
 * Ideal for `@compute402/sdk`, GPU hosts, and 1-click live-demo agents without MetaMask popups.
 */
export function createDemoAgentClient(
  privateKey: Hex,
  options?: CreateDemoAgentClientOptions
): DemoAgentClient {
  const rpcUrl = options?.rpcUrl ?? AVALANCHE_FUJI_RPC_URL;
  const deployments: Compute402DeploymentConfig = {
    ...FUJI_DEPLOYMENTS,
    ...options?.deployments,
  };

  const account = privateKeyToAccount(privateKey);
  const publicClient = createPublicClient({
    chain: avalancheFuji,
    transport: http(rpcUrl),
  });
  const walletClient = createWalletClient({
    account,
    chain: avalancheFuji,
    transport: http(rpcUrl),
  });

  async function finalizeTx(hash: Hex): Promise<TxExecutionResult> {
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    return {
      hash,
      receipt,
      snowtraceUrl: getSnowtraceTxUrl(hash),
    };
  }

  async function ensureUsdcAllowance(spender: Address, requiredAmount: bigint): Promise<void> {
    const currentAllowance = await publicClient.readContract({
      address: deployments.usdc,
      abi: usdcAbi,
      functionName: "allowance",
      args: [account.address, spender],
    });

    if (currentAllowance < requiredAmount) {
      const approveHash = await walletClient.writeContract({
        address: deployments.usdc,
        abi: usdcAbi,
        functionName: "approve",
        args: [spender, requiredAmount],
      });
      await publicClient.waitForTransactionReceipt({ hash: approveHash });
    }
  }

  async function getNodeInfo(nodeId: bigint): Promise<NodeOnChainInfo> {
    const raw = await publicClient.readContract({
      address: deployments.registry,
      abi: nodeRegistryAndVaultAbi,
      functionName: "nodes",
      args: [nodeId],
    });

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
  }

  return {
    address: account.address,
    account,
    publicClient,
    walletClient,
    deployments,

    async getBalances(): Promise<DemoAgentBalances> {
      const [avax, usdc] = await Promise.all([
        publicClient.getBalance({ address: account.address }),
        publicClient.readContract({
          address: deployments.usdc,
          abi: usdcAbi,
          functionName: "balanceOf",
          args: [account.address],
        }),
      ]);

      return {
        avax,
        usdc,
        formattedAvax: formatEther(avax),
        formattedUsdc: formatUsdc(usdc),
      };
    },

    getNodeInfo,

    async getEscrow(requestId: Hex): Promise<EscrowOnChainInfo> {
      const [payer, nodeId, amountUsdc, expiresAt, status] = await publicClient.readContract({
        address: deployments.router,
        abi: compute402RouterAbi,
        functionName: "escrows",
        args: [requestId],
      });

      return {
        payer,
        nodeId,
        amountUsdc,
        expiresAt,
        status: Number(status) as EscrowStatus,
      };
    },

    async signGaslessEscrowAuth(
      amountUsdc: bigint,
      ttlSeconds = 300
    ): Promise<SignedEIP3009Authorization> {
      const validBefore = BigInt(Math.floor(Date.now() / 1000) + ttlSeconds);
      return signReceiveWithAuthorization(walletClient, {
        account,
        from: account.address,
        to: deployments.router,
        value: amountUsdc,
        validAfter: 0n,
        validBefore,
        usdcAddress: deployments.usdc,
        chainId: deployments.chainId,
      });
    },

    async signDeliveryAck(
      requestId: Hex,
      responseTextOrHash: string | Hex,
      nodeId: bigint
    ): Promise<Hex> {
      const responseHash: Hex = isBytes32Hex(responseTextOrHash)
        ? responseTextOrHash
        : hashResponsePayload(responseTextOrHash);

      if (responseHash === zeroHash) {
        throw new Error("responseHash must not be bytes32(0)");
      }

      return signDeliveryAckTyped(walletClient, {
        account,
        requestId,
        responseHash,
        nodeId,
        routerAddress: deployments.router,
        chainId: deployments.chainId,
      });
    },

    async lockEscrow(
      requestId: Hex,
      nodeId: bigint,
      amountUsdc: bigint
    ): Promise<TxExecutionResult> {
      await ensureUsdcAllowance(deployments.router, amountUsdc);
      const hash = await walletClient.writeContract({
        address: deployments.router,
        abi: compute402RouterAbi,
        functionName: "lockEscrow",
        args: [requestId, nodeId, amountUsdc],
      });
      return finalizeTx(hash);
    },

    async lockEscrowWithAuthorization(
      requestId: Hex,
      nodeId: bigint,
      auth: SignedEIP3009Authorization
    ): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.router,
        abi: compute402RouterAbi,
        functionName: "lockEscrowWithAuthorization",
        args: [
          requestId,
          nodeId,
          auth.value,
          auth.from,
          auth.validAfter,
          auth.validBefore,
          auth.nonce,
          auth.v,
          auth.r,
          auth.s,
        ],
      });
      return finalizeTx(hash);
    },

    async capturePayment(
      requestId: Hex,
      responseHash: Hex,
      clientAckSig: Hex
    ): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.router,
        abi: compute402RouterAbi,
        functionName: "capturePayment",
        args: [requestId, responseHash, clientAckSig],
      });
      return finalizeTx(hash);
    },

    async refundExpired(requestId: Hex): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.router,
        abi: compute402RouterAbi,
        functionName: "refundExpired",
        args: [requestId],
      });
      return finalizeTx(hash);
    },

    async slashNode(nodeId: bigint): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.registry,
        abi: nodeRegistryAndVaultAbi,
        functionName: "slashNode",
        args: [nodeId],
      });
      return finalizeTx(hash);
    },

    async buyShares(nodeId: bigint, wholeShares: bigint): Promise<TxExecutionResult> {
      if (wholeShares <= 0n) {
        throw new Error("wholeShares must be a positive integer (>= 1n)");
      }
      const node = await getNodeInfo(nodeId);
      const shareAmount = wholeShares * SHARE_UNIT;
      const grossUsdc = wholeShares * node.sharePriceUsdc;

      await ensureUsdcAllowance(deployments.registry, grossUsdc);
      const hash = await walletClient.writeContract({
        address: deployments.registry,
        abi: nodeRegistryAndVaultAbi,
        functionName: "buyShares",
        args: [nodeId, shareAmount],
      });
      return finalizeTx(hash);
    },

    async clawbackUnvested(
      nodeId: bigint,
      shareAmount: bigint
    ): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.registry,
        abi: nodeRegistryAndVaultAbi,
        functionName: "clawbackUnvested",
        args: [nodeId, shareAmount],
      });
      return finalizeTx(hash);
    },

    async getHourlyRate(nodeId: bigint): Promise<bigint> {
      return publicClient.readContract({
        address: deployments.registry,
        abi: nodeRegistryAndVaultAbi,
        functionName: "getHourlyRate",
        args: [nodeId],
      });
    },

    async getLease(leaseId: Hex): Promise<LeaseOnChainInfo> {
      const raw = await publicClient.readContract({
        address: deployments.leaseManager,
        abi: computeLeaseManagerAbi,
        functionName: "getLease",
        args: [leaseId],
      });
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
    },

    async createLease(
      leaseId: Hex,
      nodeId: bigint,
      hoursCount: bigint,
      workloadType: string
    ): Promise<TxExecutionResult> {
      const hourlyRate = await publicClient.readContract({
        address: deployments.registry,
        abi: nodeRegistryAndVaultAbi,
        functionName: "getHourlyRate",
        args: [nodeId],
      });
      const pricePerEpoch = hourlyRate / 4n;
      const totalCost = pricePerEpoch * hoursCount * 4n;
      await ensureUsdcAllowance(deployments.leaseManager, totalCost);

      const hash = await walletClient.writeContract({
        address: deployments.leaseManager,
        abi: computeLeaseManagerAbi,
        functionName: "createLease",
        args: [leaseId, nodeId, hoursCount, workloadType],
      });
      return finalizeTx(hash);
    },

    async settleEpoch(leaseId: Hex, telemetryHash: Hex): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.leaseManager,
        abi: computeLeaseManagerAbi,
        functionName: "settleEpoch",
        args: [leaseId, telemetryHash],
      });
      return finalizeTx(hash);
    },

    async terminateAndRefund(leaseId: Hex): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.leaseManager,
        abi: computeLeaseManagerAbi,
        functionName: "terminateAndRefund",
        args: [leaseId],
      });
      return finalizeTx(hash);
    },

    async cancelEarly(leaseId: Hex): Promise<TxExecutionResult> {
      const hash = await walletClient.writeContract({
        address: deployments.leaseManager,
        abi: computeLeaseManagerAbi,
        functionName: "cancelEarly",
        args: [leaseId],
      });
      return finalizeTx(hash);
    },
  };
}
