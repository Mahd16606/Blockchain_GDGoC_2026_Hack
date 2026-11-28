import { NextResponse } from "next/server";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEther,
  parseUnits,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import {
  COMPUTE402_ROUTER_ABI,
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
    }
  | { action: "refundExpired"; requestId: Hex };

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as DemoTxPayload;
    const { account, publicClient, walletClient } = getServerClients();

    if (body.action === "buyShares") {
      if (!fujiConfig.registryAddress) {
        throw new Error("NEXT_PUBLIC_REGISTRY_ADDRESS is not configured");
      }

      const nodeInfo = await publicClient.readContract({
        address: fujiConfig.registryAddress,
        abi: NODE_REGISTRY_AND_VAULT_ABI,
        functionName: "getNode",
        args: [BigInt(body.nodeId)],
      });

      const sharePriceUsdc = nodeInfo.sharePriceUsdc;
      const desiredUsdc = parseUnits(body.amountUsdc.toFixed(6), 6);
      const wholeShares =
        sharePriceUsdc > ZERO
          ? desiredUsdc / sharePriceUsdc > ZERO
            ? desiredUsdc / sharePriceUsdc
            : ONE
          : ONE;
      const shareAmount = wholeShares * SHARE_UNIT;
      const grossUsdc = wholeShares * sharePriceUsdc;

      const allowance = await publicClient.readContract({
        address: fujiConfig.usdcAddress,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [account.address, fujiConfig.registryAddress],
      });

      if (allowance < grossUsdc) {
        const approveHash = await walletClient.writeContract({
          address: fujiConfig.usdcAddress,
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

      return NextResponse.json({ txHash });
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
      let bondWei = parseEther("1.0");
      try {
        bondWei = await publicClient.readContract({
          address: fujiConfig.registryAddress,
          abi: NODE_REGISTRY_AND_VAULT_ABI,
          functionName: "minBond",
        });
      } catch {
        // Fallback to 1.0 AVAX if minBond read fails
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
        ],
        value: bondWei,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return NextResponse.json({ txHash });
    }

    if (body.action === "refundExpired") {
      if (!fujiConfig.routerAddress) {
        throw new Error("NEXT_PUBLIC_ROUTER_ADDRESS is not configured");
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
