import { formatUnits, parseUnits, type Address, type Hex } from "viem";
import rawDeployments from "../deployments.fuji.json" with { type: "json" };
import type { Compute402DeploymentConfig } from "./types";

export const AVALANCHE_FUJI_CHAIN_ID = 43113 as const;
export const AVALANCHE_FUJI_RPC_URL = "https://api.avax-test.network/ext/bc/C/rpc";
export const SNOWTRACE_BASE_URL = "https://testnet.snowtrace.io";

export const USDC_DECIMALS = 6 as const;
export const SHARE_DECIMALS = 18 as const;
export const AVAX_DECIMALS = 18 as const;

/**
 * Live Avalanche Fuji deployment configuration loaded from `deployments.fuji.json`.
 */
export const FUJI_DEPLOYMENTS: Compute402DeploymentConfig = {
  chainId: rawDeployments.chainId,
  network: rawDeployments.network,
  deployer: rawDeployments.deployer as Address,
  treasury: rawDeployments.treasury as Address,
  usdc: rawDeployments.usdc as Address,
  registry: rawDeployments.registry as Address,
  router: rawDeployments.router as Address,
  leaseManager: rawDeployments.leaseManager as Address,
  nodeAId: BigInt(rawDeployments.nodeAId),
  nodeAName: rawDeployments.nodeAName,
  nodeARevenueToken: rawDeployments.nodeARevenueToken as Address,
  nodeAHourlyRateUsdc: BigInt(rawDeployments.nodeAHourlyRateUsdc ?? 250_000),
  nodeBId: BigInt(rawDeployments.nodeBId),
  nodeBName: rawDeployments.nodeBName,
  nodeBRevenueToken: rawDeployments.nodeBRevenueToken as Address,
  nodeBHourlyRateUsdc: BigInt(rawDeployments.nodeBHourlyRateUsdc ?? 400_000),
  escrowTTL: BigInt(rawDeployments.escrowTTL),
  epochDuration: BigInt(rawDeployments.epochDuration ?? 10),
  heartbeatGrace: BigInt(rawDeployments.heartbeatGrace ?? 6),
  minBondWei: BigInt(rawDeployments.minBondWei),
  useTestUsdc: rawDeployments.useTestUsdc,
};

/**
 * Builds a Snowtrace testnet URL for a transaction hash.
 */
export function getSnowtraceTxUrl(txHash: Hex): string {
  return `${SNOWTRACE_BASE_URL}/tx/${txHash}`;
}

/**
 * Builds a Snowtrace testnet URL for an address or contract.
 */
export function getSnowtraceAddressUrl(address: Address): string {
  return `${SNOWTRACE_BASE_URL}/address/${address}`;
}

/**
 * Formats a raw 6-decimal USDC `bigint` into a decimal string (e.g. `2000n -> "0.002"`).
 */
export function formatUsdc(raw: bigint): string {
  return formatUnits(raw, USDC_DECIMALS);
}

/**
 * Parses a decimal USDC string into raw 6-decimal base units (e.g. `"0.002" -> 2000n`).
 */
export function parseUsdc(amount: string): bigint {
  return parseUnits(amount, USDC_DECIMALS);
}

/**
 * Formats a raw 18-decimal `NodeRevenueToken` share amount into a decimal string.
 */
export function formatShares(raw: bigint): string {
  return formatUnits(raw, SHARE_DECIMALS);
}

/**
 * Parses whole or decimal share counts into raw 18-decimal token units (e.g. `2 -> 2000000000000000000n`).
 */
export function parseShares(wholeShares: number | string | bigint): bigint {
  return parseUnits(String(wholeShares), SHARE_DECIMALS);
}
