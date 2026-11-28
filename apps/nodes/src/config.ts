import "dotenv/config";
import { FUJI_DEPLOYMENTS, type Address, type Hex } from "@compute402/sdk";

function envOrDefault<T extends string>(raw: string | undefined, fallback: T): T {
  const trimmed = raw?.trim();
  return trimmed ? (trimmed as T) : fallback;
}

function normalizeOptionalKey(raw: string | undefined): Hex | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const prefixed = (trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`) as Hex;
  return prefixed.length === 66 ? prefixed : undefined;
}

export const config = {
  port: Number(process.env.PORT || 4000),
  chainId: 43113 as const,
  escrowTtlSeconds: Number(process.env.ESCROW_TTL_SECONDS || FUJI_DEPLOYMENTS.escrowTTLSeconds),
  epochDurationSeconds: Number(process.env.EPOCH_DURATION_SECONDS || FUJI_DEPLOYMENTS.epochDurationSeconds),
  heartbeatGraceSeconds: Number(process.env.HEARTBEAT_GRACE_SECONDS || FUJI_DEPLOYMENTS.heartbeatGraceSeconds),
  rpcUrl: envOrDefault(process.env.FUJI_RPC_URL, FUJI_DEPLOYMENTS.rpcUrl),
  routerAddress: envOrDefault<Address>(process.env.ROUTER_ADDRESS, FUJI_DEPLOYMENTS.router),
  leaseManagerAddress: envOrDefault<Address>(process.env.LEASE_MANAGER_ADDRESS, FUJI_DEPLOYMENTS.leaseManager),
  registryAddress: envOrDefault<Address>(process.env.REGISTRY_ADDRESS, FUJI_DEPLOYMENTS.registry),
  revenueTokenAddress: envOrDefault<Address>(
    process.env.REVENUE_TOKEN_ADDRESS,
    FUJI_DEPLOYMENTS.nodeARevenueToken
  ),
  nodeBRevenueTokenAddress: envOrDefault<Address>(
    process.env.NODE_B_REVENUE_TOKEN_ADDRESS,
    FUJI_DEPLOYMENTS.nodeBRevenueToken
  ),
  usdcAddress: envOrDefault<Address>(process.env.USDC_ADDRESS, FUJI_DEPLOYMENTS.usdc),
  operatorAddress: envOrDefault<Address>(process.env.OPERATOR_ADDRESS, FUJI_DEPLOYMENTS.deployer),
  operatorPrivateKey: normalizeOptionalKey(process.env.OPERATOR_PRIVATE_KEY),
  agentPrivateKey: normalizeOptionalKey(process.env.AGENT_PRIVATE_KEY),
  groqApiKey: process.env.GROQ_API_KEY?.trim() || undefined,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
  ollamaUrl: process.env.OLLAMA_URL?.trim() || undefined,
  frontEndUrl: process.env.FRONTEND_URL?.trim() || undefined,
  simulationMode: (process.env.DEMO_SIMULATION_MODE ?? "true").trim().toLowerCase() === "true"
};
