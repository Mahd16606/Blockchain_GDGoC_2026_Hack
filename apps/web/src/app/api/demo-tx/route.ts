import { NextResponse } from "next/server";
import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  parseEther,
  parseUnits,
  toBytes,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import {
  COMPUTE402_ROUTER_ABI,
  COMPUTE_LEASE_MANAGER_ABI,
  ERC20_ABI,
  NODE_REGISTRY_AND_VAULT_ABI,
  NODE_REVENUE_TOKEN_ABI,
} from "@/lib/abis";
import { fujiConfig, normalizeWeb3Error } from "@/lib/config";

const SHARE_UNIT = BigInt("1000000000000000000");
const ZERO = BigInt(0);
const ONE = BigInt(1);

function getDemoAccount() {
  const rawKey = process.env.DEMO_AGENT_PRIVATE_KEY?.trim();
  if (!rawKey) return null;
  const normalized = (
    rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`
  ) as Hex;
  if (normalized.length !== 66) return null;
  return privateKeyToAccount(normalized);
}

function getServerClients() {
  const account = getDemoAccount();
  if (!account) {
    throw new Error("DEMO_AGENT_PRIVATE_KEY is not configured on the server");
  }
  const publicClient = createPublicClient({
    chain: avalancheFuji,
    transport: http(fujiConfig.rpcUrl),
  });
  const walletClient = createWalletClient({
    account,
    chain: avalancheFuji,
    transport: http(fujiConfig.rpcUrl),
  });
  return { account, publicClient, walletClient };
}

export async function GET() {
  const account = getDemoAccount();
  return NextResponse.json({
    configured: Boolean(account),
    address: account?.address ?? null,
    chainId: fujiConfig.chainId,
  });
}

type DemoTxPayload =
  | { action: "buyShares"; nodeId: number; amountUsdc: number }
  | { action: "claimDividends"; revenueTokenAddresses: Address[] }
  | { action: "slashNode"; nodeId: number }
  | { action: "clawbackUnvested"; nodeId: number }
  | {
      action: "registerNode";
      metadataURI: string;
      tokenName: string;
      tokenSymbol: string;
      maxShares: number;
      sharePriceUsdc: number;
      targetRevenueUsdc: number;
      hourlyRateUsdc: number;
    }
  | {
      action: "lockPromptEscrow";
      requestId: Hex;
      nodeId: number;
      amountUsdc?: number;
    }
  | {
      action: "capturePromptPayment";
      requestId: Hex;
      nodeId: number;
      responseHash: Hex;
      clientAckSig?: Hex;
    }
  | { action: "refundExpired"; requestId: Hex }
  | {
      action: "createLease";
      leaseId: Hex;
      nodeId: number;
      hoursCount: number;
      workloadType: string;
    }
  | { action: "settleEpoch"; leaseId: Hex; telemetryHash?: Hex }
  | { action: "terminateAndRefund"; leaseId: Hex }
  | { action: "cancelEarly"; leaseId: Hex };

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as DemoTxPayload;
    const { account, publicClient, walletClient } = getServerClients();

    if (body.action === "createLease") {
      if (!fujiConfig.leaseManagerAddress || !fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_LEASE_MANAGER_ADDRESS is not configured");
      }
      const [boundRegistry, boundUsdc] = await Promise.all([
        publicClient
          .readContract({
            address: fujiConfig.leaseManagerAddress,
            abi: COMPUTE_LEASE_MANAGER_ABI,
            functionName: "registry",
          })
          .catch(() => fujiConfig.registryAddress),
        publicClient
          .readContract({
            address: fujiConfig.leaseManagerAddress,
            abi: COMPUTE_LEASE_MANAGER_ABI,
            functionName: "usdc",
          })
          .catch(() => fujiConfig.usdcAddress),
      ]);
      const registryAddr = boundRegistry || fujiConfig.registryAddress;
      const usdcAddr = boundUsdc || fujiConfig.usdcAddress;

      const hourlyRate = await publicClient.readContract({
        address: registryAddr,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "getHourlyRate",
        args: [BigInt(body.nodeId)],
      });
      if (hourlyRate === ZERO) {
        throw new Error("HourlyRateNotSet");
      }
      const hoursBig = BigInt(Math.max(1, Math.min(24, Math.round(body.hoursCount))));
      const pricePerEpoch = hourlyRate / BigInt(4);
      const totalCost = pricePerEpoch * hoursBig * BigInt(4);

      const [usdcBalance, allowance] = await Promise.all([
        publicClient.readContract({
          address: usdcAddr,
          abi: ERC20_ABI,
          functionName: "balanceOf",
          args: [account.address],
        }),
        publicClient.readContract({
          address: usdcAddr,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [account.address, fujiConfig.leaseManagerAddress],
        }),
      ]);
      if (usdcBalance < totalCost) {
        throw new Error("ERC20InsufficientBalance");
      }
      if (allowance < totalCost) {
        const approveHash = await walletClient.writeContract({
          address: usdcAddr,
          abi: ERC20_ABI,
          functionName: "approve",
          args: [fujiConfig.leaseManagerAddress, totalCost * BigInt(4)],
        });
        await publicClient.waitForTransactionReceipt({ hash: approveHash });
      }

      const txHash = await walletClient.writeContract({
        address: fujiConfig.leaseManagerAddress,
        abi: COMPUTE_LEASE_MANAGER_ABI,
        functionName: "createLease",
        args: [body.leaseId, BigInt(body.nodeId), hoursBig, body.workloadType],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "settleEpoch") {
      if (!fujiConfig.leaseManagerAddress) {
        throw new Error("NEXT_PUBLIC_LEASE_MANAGER_ADDRESS is not configured");
      }
      const telemetryHash =
        body.telemetryHash ??
        keccak256(toBytes(`fuji-epoch-telemetry:${body.leaseId}:${Date.now()}`));

      // Ensure Fuji block timestamp has crossed lastEpochSettledAt + epochDuration
      const [lease, epochDuration] = await Promise.all([
        publicClient.readContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "getLease",
          args: [body.leaseId],
        }),
        publicClient.readContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "epochDuration",
        }),
      ]);
      const latestBlock = await publicClient.getBlock();
      const targetTs = lease.lastEpochSettledAt + epochDuration;
      if (latestBlock.timestamp < targetTs) {
        const waitMs = Math.min(12_000, Number(targetTs - latestBlock.timestamp) * 1000 + 1200);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      const txHash = await walletClient.writeContract({
        address: fujiConfig.leaseManagerAddress,
        abi: COMPUTE_LEASE_MANAGER_ABI,
        functionName: "settleEpoch",
        args: [body.leaseId, telemetryHash],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash, telemetryHash });
    }

    if (body.action === "terminateAndRefund") {
      if (!fujiConfig.leaseManagerAddress) {
        throw new Error("NEXT_PUBLIC_LEASE_MANAGER_ADDRESS is not configured");
      }
      const [lease, epochDuration, heartbeatGrace] = await Promise.all([
        publicClient.readContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "getLease",
          args: [body.leaseId],
        }),
        publicClient.readContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "epochDuration",
        }),
        publicClient.readContract({
          address: fujiConfig.leaseManagerAddress,
          abi: COMPUTE_LEASE_MANAGER_ABI,
          functionName: "heartbeatGrace",
        }),
      ]);
      const latestBlock = await publicClient.getBlock();
      const unlockTs = lease.lastEpochSettledAt + epochDuration + heartbeatGrace + ONE;
      if (latestBlock.timestamp < unlockTs) {
        const waitMs = Math.min(18_000, Number(unlockTs - latestBlock.timestamp) * 1000 + 1200);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      const txHash = await walletClient.writeContract({
        address: fujiConfig.leaseManagerAddress,
        abi: COMPUTE_LEASE_MANAGER_ABI,
        functionName: "terminateAndRefund",
        args: [body.leaseId],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "cancelEarly") {
      if (!fujiConfig.leaseManagerAddress) {
        throw new Error("NEXT_PUBLIC_LEASE_MANAGER_ADDRESS is not configured");
      }
      const txHash = await walletClient.writeContract({
        address: fujiConfig.leaseManagerAddress,
        abi: COMPUTE_LEASE_MANAGER_ABI,
        functionName: "cancelEarly",
        args: [body.leaseId],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "buyShares") {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }

      const [nodeInfo, onChainUsdc] = await Promise.all([
        publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "getNode",
          args: [BigInt(body.nodeId)],
        }),
        publicClient
          .readContract({
            address: fujiConfig.registryAddress,
            abi: NODE_REGISTRY_AND_VAULT_ABI,
            functionName: "usdc",
          })
          .catch(() => fujiConfig.usdcAddress),
      ]);

      if (!nodeInfo.isActive || nodeInfo.isSlashed) {
        throw new Error("NodeNotActive");
      }

      const sharePriceUsdc = nodeInfo.sharePriceUsdc;
      const desiredUsdc = parseUnits(body.amountUsdc.toFixed(6), 6);
      const wholeShares =
        sharePriceUsdc > ZERO
          ? desiredUsdc / sharePriceUsdc > ZERO
            ? desiredUsdc / sharePriceUsdc
            : ONE
          : ONE;

      const remainingWholeShares =
        nodeInfo.maxShares > nodeInfo.sharesSold
          ? (nodeInfo.maxShares - nodeInfo.sharesSold) / SHARE_UNIT
          : ZERO;

      if (remainingWholeShares === ZERO) {
        throw new Error(
          "Maximum stake is already bought — 100% of this GPU's unvested share limit is filled"
        );
      }
      if (wholeShares > remainingWholeShares) {
        const remainingUsd = (
          Number(remainingWholeShares * sharePriceUsdc) / 1e6
        ).toFixed(2);
        const maxUsd = (
          Number((nodeInfo.maxShares / SHARE_UNIT) * sharePriceUsdc) / 1e6
        ).toFixed(2);
        throw new Error(
          `Exceeds unvested share limit ($${maxUsd} max) — only $${remainingUsd} remaining`
        );
      }

      const shareAmount = wholeShares * SHARE_UNIT;
      const grossUsdc = wholeShares * sharePriceUsdc;
      const usdcToken = onChainUsdc || fujiConfig.usdcAddress;

      const [usdcBalance, allowance] = await Promise.all([
        publicClient.readContract({
          address: usdcToken,
          abi: ERC20_ABI,
          functionName: "balanceOf",
          args: [account.address],
        }),
        publicClient.readContract({
          address: usdcToken,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [account.address, fujiConfig.registryAddress],
        }),
      ]);

      if (usdcBalance < grossUsdc) {
        throw new Error("ERC20InsufficientBalance");
      }

      if (allowance < grossUsdc) {
        const approveHash = await walletClient.writeContract({
          address: usdcToken,
          abi: ERC20_ABI,
          functionName: "approve",
          args: [fujiConfig.registryAddress, grossUsdc],
        });
        await publicClient.waitForTransactionReceipt({ hash: approveHash });
      }

      const txHash = await walletClient.writeContract({
        address: fujiConfig.registryAddress,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "buyShares",
        args: [BigInt(body.nodeId), shareAmount],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });

      return NextResponse.json({
        txHash,
        purchasedUsdc: Number(grossUsdc) / 1e6,
      });
    }

    if (body.action === "claimDividends") {
      let lastTxHash: Hex | null = null;
      for (const tokenAddress of body.revenueTokenAddresses) {
        const [pendingUsdc, pendingAvax] = await publicClient.readContract({
          address: tokenAddress,
          abi: NODE_REVENUE_TOKEN_ABI,
          functionName: "pendingDividends",
          args: [account.address],
        });
        if (pendingUsdc === ZERO && pendingAvax === ZERO) continue;

        const hash = await walletClient.writeContract({
          address: tokenAddress,
          abi: NODE_REVENUE_TOKEN_ABI,
          functionName: "claimDividends",
        });
        await publicClient.waitForTransactionReceipt({ hash });
        lastTxHash = hash;
      }

      if (!lastTxHash) {
        throw new Error("NothingToClaim");
      }
      return NextResponse.json({ txHash: lastTxHash });
    }

    if (body.action === "slashNode") {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      const txHash = await walletClient.writeContract({
        address: fujiConfig.registryAddress,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "slashNode",
        args: [BigInt(body.nodeId)],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "clawbackUnvested") {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      const nodeInfo = await publicClient.readContract({
        address: fujiConfig.registryAddress,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "getNode",
        args: [BigInt(body.nodeId)],
      });
      const shareBalance = await publicClient.readContract({
        address: nodeInfo.revenueToken,
        abi: NODE_REVENUE_TOKEN_ABI,
        functionName: "balanceOf",
        args: [account.address],
      });
      if (shareBalance === ZERO) {
        throw new Error("InsufficientShares");
      }
      const txHash = await walletClient.writeContract({
        address: fujiConfig.registryAddress,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "clawbackUnvested",
        args: [BigInt(body.nodeId), shareBalance],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "registerNode") {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }
      let bondWei = parseEther("0.1");
      try {
        bondWei = await publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "minBond",
        });
      } catch {
        // Fallback if minBond read fails
      }

      const maxSharesWei = BigInt(Math.max(1, Math.round(body.maxShares))) * SHARE_UNIT;
      const sharePriceAtomic = parseUnits(
        Math.max(0.001, body.sharePriceUsdc).toFixed(6),
        6
      );
      const targetRevenueAtomic = parseUnits(
        Math.max(0.001, body.targetRevenueUsdc).toFixed(6),
        6
      );
      const hourlyRateAtomic = parseUnits(
        Math.max(0.04, body.hourlyRateUsdc || 0.35).toFixed(6),
        6
      );

      const txHash = await walletClient.writeContract({
        address: fujiConfig.registryAddress,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "registerNode",
        args: [
          body.metadataURI,
          body.tokenName,
          body.tokenSymbol,
          maxSharesWei,
          sharePriceAtomic,
          targetRevenueAtomic,
          hourlyRateAtomic,
        ],
        value: bondWei,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "lockPromptEscrow") {
      if (!fujiConfig.routerAddress) {
        throw new Error("NEXT_PUBLIC_ROUTER_ADDRESS is not configured");
      }

      const routerUsdc = await publicClient
        .readContract({
          address: fujiConfig.routerAddress,
          abi: COMPUTE402_ROUTER_ABI,
          functionName: "usdc",
        })
        .catch(() => fujiConfig.usdcAddress);
      const usdcAddr = routerUsdc || fujiConfig.usdcAddress;
      const amountAtomic = parseUnits(
        Math.max(0.0001, body.amountUsdc ?? 0.002).toFixed(6),
        6
      );

      const [usdcBalance, allowance] = await Promise.all([
        publicClient.readContract({
          address: usdcAddr,
          abi: ERC20_ABI,
          functionName: "balanceOf",
          args: [account.address],
        }),
        publicClient.readContract({
          address: usdcAddr,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [account.address, fujiConfig.routerAddress],
        }),
      ]);

      if (usdcBalance < amountAtomic) {
        throw new Error("ERC20InsufficientBalance");
      }

      if (allowance < amountAtomic) {
        const approveAmount =
          amountAtomic * BigInt(500) > BigInt(1_000_000)
            ? amountAtomic * BigInt(500)
            : BigInt(1_000_000);
        const approveHash = await walletClient.writeContract({
          address: usdcAddr,
          abi: ERC20_ABI,
          functionName: "approve",
          args: [fujiConfig.routerAddress, approveAmount],
        });
        await publicClient.waitForTransactionReceipt({ hash: approveHash });
      }

      const txHash = await walletClient.writeContract({
        address: fujiConfig.routerAddress,
        abi: COMPUTE402_ROUTER_ABI,
        functionName: "lockEscrow",
        args: [body.requestId, BigInt(body.nodeId), amountAtomic],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash, payer: account.address });
    }

    if (body.action === "capturePromptPayment") {
      if (!fujiConfig.routerAddress) {
        throw new Error("NEXT_PUBLIC_ROUTER_ADDRESS is not configured");
      }

      const sig: Hex =
        body.clientAckSig ??
        (await walletClient.signTypedData({
          account,
          domain: {
            name: "Compute402Router",
            version: "1",
            chainId: fujiConfig.chainId,
            verifyingContract: fujiConfig.routerAddress,
          },
          types: {
            DeliveryAck: [
              { name: "requestId", type: "bytes32" },
              { name: "responseHash", type: "bytes32" },
              { name: "nodeId", type: "uint256" },
            ],
          },
          primaryType: "DeliveryAck",
          message: {
            requestId: body.requestId,
            responseHash: body.responseHash,
            nodeId: BigInt(body.nodeId),
          },
        }));

      const txHash = await walletClient.writeContract({
        address: fujiConfig.routerAddress,
        abi: COMPUTE402_ROUTER_ABI,
        functionName: "capturePayment",
        args: [body.requestId, body.responseHash, sig],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash, clientAckSig: sig });
    }

    if (body.action === "refundExpired") {
      if (!fujiConfig.routerAddress) {
        throw new Error("NEXT_PUBLIC_ROUTER_ADDRESS is not configured");
      }

      const [, , , expiresAtSec, status] = await publicClient
        .readContract({
          address: fujiConfig.routerAddress,
          abi: COMPUTE402_ROUTER_ABI,
          functionName: "escrows",
          args: [body.requestId],
        })
        .catch(() => [account.address, ZERO, ZERO, ZERO, 1] as const);

      if (Number(status) !== 1) {
        throw new Error("EscrowNotLocked");
      }

      const latestBlock = await publicClient.getBlock();
      if (latestBlock.timestamp < expiresAtSec) {
        const waitMs = Math.min(
          12_000,
          Number(expiresAtSec - latestBlock.timestamp) * 1000 + 1200
        );
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      const txHash = await walletClient.writeContract({
        address: fujiConfig.routerAddress,
        abi: COMPUTE402_ROUTER_ABI,
        functionName: "refundExpired",
        args: [body.requestId],
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    return NextResponse.json({ error: "Unknown demo tx action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: normalizeWeb3Error(error) },
      { status: 400 }
    );
  }
}
