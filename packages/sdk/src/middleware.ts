import type { Request, Response, NextFunction } from "express";
import { createPublicClient, http } from "viem";
import { avalancheFuji } from "viem/chains";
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
  routerAddress: `0x${string}`;
  usdcAddress: `0x${string}`;
  operatorAddress: `0x${string}`;
  amountUsdc?: string;
  rpcUrl?: string;
  simulationMode?: boolean;
}

export function createCompute402Middleware(config: Compute402MiddlewareConfig) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const txHash = req.header("X-Payment-TxHash");
    const requestIdHeader = req.header("X-Escrow-RequestId");
    if (!txHash && !requestIdHeader) {
      res.setHeader("PAYMENT-REQUIRED", "true");
      return res.status(402).json({
        protocol: "x402-compute402-v1",
        chainId: 43113,
        routerAddress: config.routerAddress,
        usdcAddress: config.usdcAddress,
        nodeId: config.nodeId,
        amountUsdc: config.amountUsdc ?? "2000",
        escrowTtlSeconds: 30,
        payToNode: config.operatorAddress,
        nonce: `${Date.now()}-${Math.random().toString(36).slice(2)}`
      });
    }
    if (!txHash || !requestIdHeader) return res.status(400).json({ error: "Both payment headers are required" });

    if (config.simulationMode) {
      req.compute402Escrow = {
        requestId: BigInt(requestIdHeader),
        payer: (req.header("X-Payer-Address") as `0x${string}` | undefined) ?? "0x0000000000000000000000000000000000000000",
        txHash: txHash as `0x${string}`,
        amountUsdc: BigInt(config.amountUsdc ?? "2000")
      };
      return next();
    }

    try {
      const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(config.rpcUrl) });
      const receipt = await publicClient.getTransactionReceipt({ hash: txHash as `0x${string}` });
      if (receipt.status !== "success") return res.status(402).json({ error: "Escrow transaction failed" });
      req.compute402Escrow = {
        requestId: BigInt(requestIdHeader),
        payer: receipt.from,
        txHash: receipt.transactionHash,
        amountUsdc: BigInt(config.amountUsdc ?? "2000")
      };
      return next();
    } catch {
      return res.status(402).json({ error: "Escrow transaction could not be verified" });
    }
  };
}
