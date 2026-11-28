import type { Request, Response, NextFunction } from "express";
import {
  createPublicClient,
  createWalletClient,
  http,
  isHex,
  keccak256,
  toBytes,
  zeroHash,
  type Address,
  type Hex
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import { Compute402RouterAbi, FUJI_DEPLOYMENTS } from "./abi.js";
import { randomBytes32, verifyDeliveryAck } from "./signer.js";
import type { EscrowReceipt } from "./types.js";

declare global {
  namespace Express {
    interface Request {
      compute402Escrow?: EscrowReceipt;
    }
  }
}

export interface Compute402MiddlewareConfig {
  nodeId: number;
  routerAddress: Address;
  usdcAddress: Address;
  operatorAddress: Address;
  amountUsdc?: string;
  escrowTtlSeconds?: number;
  rpcUrl?: string;
  relayerPrivateKey?: Hex;
  simulationMode?: boolean;
}

export interface CaptureCompute402PaymentParams {
  requestId: Hex;
  nodeId: number;
  responseHash: Hex;
  clientAckSig: Hex;
  expectedPayer?: Address;
  routerAddress?: Address;
  rpcUrl?: string;
  relayerPrivateKey?: Hex;
  simulationMode?: boolean;
}

function isBytes32Hex(value: string | undefined): value is Hex {
  return Boolean(value && isHex(value) && value.length === 66 && value !== zeroHash);
}

let cachedTtl: { router: string; value: number; fetchedAt: number } | null = null;

async function resolveRouterTtlSeconds(
  routerAddress: Address,
  rpcUrl: string | undefined,
  simulationMode: boolean | undefined,
  fallbackTtl: number = FUJI_DEPLOYMENTS.escrowTTLSeconds
): Promise<number> {
  if (simulationMode || routerAddress === "0x0000000000000000000000000000000000000000") {
    return fallbackTtl;
  }
  if (cachedTtl && cachedTtl.router === routerAddress && Date.now() - cachedTtl.fetchedAt < 30_000) {
    return cachedTtl.value;
  }
  try {
    const publicClient = createPublicClient({
      chain: avalancheFuji,
      transport: http(rpcUrl ?? FUJI_DEPLOYMENTS.rpcUrl)
    });
    const rawTtl = await publicClient.readContract({
      address: routerAddress,
      abi: Compute402RouterAbi,
      functionName: "escrowTTL"
    });
    const ttl = Number(rawTtl) || fallbackTtl;
    cachedTtl = { router: routerAddress, value: ttl, fetchedAt: Date.now() };
    return ttl;
  } catch {
    return fallbackTtl;
  }
}

/**
 * Verifies a client's EIP-712 `DeliveryAck` and submits `Compute402Router.capturePayment`
 * on Avalanche Fuji when `simulationMode` is `false`.
 */
export async function captureCompute402Payment(params: CaptureCompute402PaymentParams): Promise<Hex> {
  const routerAddress = params.routerAddress ?? FUJI_DEPLOYMENTS.router;
  const rpcUrl = params.rpcUrl ?? FUJI_DEPLOYMENTS.rpcUrl;

  if (!isBytes32Hex(params.requestId)) {
    throw new Error("Invalid bytes32 requestId for capturePayment");
  }
  if (!isBytes32Hex(params.responseHash)) {
    throw new Error("Invalid bytes32 responseHash for capturePayment");
  }

  if (params.expectedPayer) {
    const valid = await verifyDeliveryAck(
      {
        routerAddress,
        chainId: FUJI_DEPLOYMENTS.chainId,
        requestId: params.requestId,
        responseHash: params.responseHash,
        nodeId: BigInt(params.nodeId)
      },
      params.clientAckSig,
      params.expectedPayer
    );
    if (!valid) {
      throw new Error("Invalid EIP-712 DeliveryAck signature");
    }
  }

  if (params.simulationMode) {
    return keccak256(toBytes(`settled:${params.requestId}:${Date.now()}`));
  }

  if (!params.relayerPrivateKey) {
    throw new Error("OPERATOR_PRIVATE_KEY or AGENT_PRIVATE_KEY is required to submit live capturePayment");
  }

  const account = privateKeyToAccount(params.relayerPrivateKey);
  const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(rpcUrl) });
  const walletClient = createWalletClient({ account, chain: avalancheFuji, transport: http(rpcUrl) });

  const txHash = await walletClient.writeContract({
    address: routerAddress,
    abi: Compute402RouterAbi,
    functionName: "capturePayment",
    args: [params.requestId, params.responseHash, params.clientAckSig],
    account,
    chain: avalancheFuji
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  return txHash;
}

export function createCompute402Middleware(config: Compute402MiddlewareConfig) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const txHash = req.header("X-Payment-TxHash");
    const requestIdHeader = req.header("X-Escrow-RequestId");

    const escrowTtlSeconds = await resolveRouterTtlSeconds(
      config.routerAddress,
      config.rpcUrl,
      config.simulationMode,
      config.escrowTtlSeconds ?? FUJI_DEPLOYMENTS.escrowTTLSeconds
    );

    if (!txHash && !requestIdHeader) {
      res.setHeader("PAYMENT-REQUIRED", "true");
      return res.status(402).json({
        protocol: "x402-compute402-v1",
        chainId: FUJI_DEPLOYMENTS.chainId,
        routerAddress: config.routerAddress,
        usdcAddress: config.usdcAddress,
        nodeId: config.nodeId,
        amountUsdc: config.amountUsdc ?? "2000",
        escrowTtlSeconds,
        payToNode: config.operatorAddress,
        nonce: randomBytes32()
      });
    }

    if (!txHash || !requestIdHeader) {
      return res.status(400).json({ error: "Both X-Payment-TxHash and X-Escrow-RequestId headers are required" });
    }
    if (!isBytes32Hex(requestIdHeader)) {
      return res.status(400).json({ error: "X-Escrow-RequestId must be a non-zero 32-byte hex string (bytes32)" });
    }
    if (!isBytes32Hex(txHash)) {
      return res.status(400).json({ error: "X-Payment-TxHash must be a valid 32-byte transaction hash" });
    }

    const expectedAmount = BigInt(config.amountUsdc ?? "2000");

    if (config.simulationMode) {
      req.compute402Escrow = {
        requestId: requestIdHeader,
        nodeId: config.nodeId,
        payer: (req.header("X-Payer-Address") as Address | undefined) ?? "0x0000000000000000000000000000000000000000",
        txHash,
        amountUsdc: expectedAmount,
        expiresAt: Date.now() + escrowTtlSeconds * 1000
      };
      return next();
    }

    try {
      const publicClient = createPublicClient({
        chain: avalancheFuji,
        transport: http(config.rpcUrl ?? FUJI_DEPLOYMENTS.rpcUrl)
      });
      const [receipt, onChainEscrow] = await Promise.all([
        publicClient.getTransactionReceipt({ hash: txHash }),
        publicClient.readContract({
          address: config.routerAddress,
          abi: Compute402RouterAbi,
          functionName: "escrows",
          args: [requestIdHeader]
        })
      ]);

      if (receipt.status !== "success") {
        return res.status(402).json({ error: "Escrow lock transaction reverted on-chain" });
      }

      const [payer, escrowNodeId, amountUsdc, expiresAtSec, status] = onChainEscrow;
      if (Number(status) !== 1) {
        return res.status(402).json({ error: `Escrow ${requestIdHeader} is not in Locked state (status=${status})` });
      }
      if (Number(escrowNodeId) !== config.nodeId) {
        return res.status(402).json({ error: `Escrow nodeId mismatch: expected ${config.nodeId}, got ${escrowNodeId}` });
      }
      if (amountUsdc < expectedAmount) {
        return res.status(402).json({ error: `Insufficient escrowed USDC: expected >= ${expectedAmount}, got ${amountUsdc}` });
      }

      req.compute402Escrow = {
        requestId: requestIdHeader,
        nodeId: Number(escrowNodeId),
        payer,
        txHash: receipt.transactionHash,
        amountUsdc,
        expiresAt: Number(expiresAtSec) * 1000
      };
      return next();
    } catch {
      return res.status(402).json({ error: "Escrow transaction could not be verified on Avalanche Fuji" });
    }
  };
}

