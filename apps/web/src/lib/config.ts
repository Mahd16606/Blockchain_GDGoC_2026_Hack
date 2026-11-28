import { isAddress, type Address } from "viem";

const DEFAULT_FUJI_RPC = "https://api.avax-test.network/ext/bc/C/rpc";
const DEFAULT_EXPLORER = "https://testnet.snowtrace.io";
const DEFAULT_FUJI_USDC =
  "0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6" as Address;
const DEFAULT_FUJI_ROUTER =
  "0xF5b978164b719d8CffDaEbE480359A08b3E0d83B" as Address;
const DEFAULT_FUJI_REGISTRY =
  "0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9" as Address;
const DEFAULT_FUJI_TREASURY =
  "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09" as Address;
const DEFAULT_NODE_A_TOKEN =
  "0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373" as Address;
const DEFAULT_NODE_B_TOKEN =
  "0x8c8d54b14E1D454a2260DD68ce29230fDb948C33" as Address;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function parseAddress(value: string | undefined): Address | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === ZERO_ADDRESS) return null;
  return isAddress(trimmed) ? (trimmed as Address) : null;
}

export const fujiConfig = {
  chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 43113),
  chainIdHex: "0xa869" as const,
  rpcUrl: process.env.NEXT_PUBLIC_FUJI_RPC_URL?.trim() || DEFAULT_FUJI_RPC,
  explorerUrl: (
    process.env.NEXT_PUBLIC_EXPLORER_URL?.trim() || DEFAULT_EXPLORER
  ).replace(/\/+$/, ""),
  nodesApiUrl: (
    process.env.NEXT_PUBLIC_NODES_API_URL?.trim() || "http://localhost:4000"
  ).replace(/\/+$/, ""),
  usdcAddress:
    parseAddress(process.env.NEXT_PUBLIC_USDC_ADDRESS) ?? DEFAULT_FUJI_USDC,
  routerAddress:
    parseAddress(process.env.NEXT_PUBLIC_ROUTER_ADDRESS) ?? DEFAULT_FUJI_ROUTER,
  registryAddress:
    parseAddress(process.env.NEXT_PUBLIC_REGISTRY_ADDRESS) ??
    DEFAULT_FUJI_REGISTRY,
  treasuryAddress:
    parseAddress(process.env.NEXT_PUBLIC_TREASURY_ADDRESS) ??
    DEFAULT_FUJI_TREASURY,
  nodeARevenueToken:
    parseAddress(process.env.NEXT_PUBLIC_NODE_A_TOKEN_ADDRESS) ??
    DEFAULT_NODE_A_TOKEN,
  nodeBRevenueToken:
    parseAddress(process.env.NEXT_PUBLIC_NODE_B_TOKEN_ADDRESS) ??
    DEFAULT_NODE_B_TOKEN,
} as const;

export function getServerNodesApiOrigin(): string {
  return (
    process.env.NODES_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_NODES_API_URL?.trim() ||
    "http://localhost:4000"
  ).replace(/\/+$/, "");
}

export function normalizeWeb3Error(error: unknown): string {
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "Transaction failed on Fuji";

  const lower = raw.toLowerCase();

  if (lower.includes("user rejected") || lower.includes("4001")) {
    return "Transaction rejected in wallet";
  }
  if (lower.includes("slashthresholdnotmet")) {
    return "Requires 3/3 failures before slashing";
  }
  if (lower.includes("nodealreadyslashed")) {
    return "Node bond was already slashed";
  }
  if (lower.includes("nodenotslashed")) {
    return "Slash node before clawing back";
  }
  if (lower.includes("nodenotactive")) {
    return "Target GPU node is offline";
  }
  if (lower.includes("nodenotfound")) {
    return "GPU node not found on-chain";
  }
  if (lower.includes("insufficientbond")) {
    return "Minimum AVAX bond not met";
  }
  if (lower.includes("insufficientshares")) {
    return "No shares held to claw back";
  }
  if (lower.includes("exceedsmaxshares")) {
    return "Exceeds node maximum share supply";
  }
  if (lower.includes("nothingtoclaim")) {
    return "No claimable dividends yet";
  }
  if (lower.includes("escrownotexpired")) {
    return "Wait for 8s escrow TTL";
  }
  if (lower.includes("escrownotlocked")) {
    return "Escrow already settled or refunded";
  }
  if (lower.includes("insufficient funds") || lower.includes("exceeds balance")) {
    return "Insufficient Fuji USDC or AVAX balance";
  }
  if (lower.includes("econnrefused") || lower.includes("fetch failed")) {
    return "GPU node backend unreachable";
  }
  if (lower.includes("demo_agent_private_key")) {
    return "Configure DEMO_AGENT_PRIVATE_KEY or connect wallet";
  }
  if (lower.includes("next_public_registry_address")) {
    return "Set NEXT_PUBLIC_REGISTRY_ADDRESS in .env.local";
  }

  // Strip verbose viem request/details blocks to keep toast copy concise
  const firstLine = raw
    .replace(/^Error:\s*/i, "")
    .split("\n")[0]
    .trim();
  return firstLine.length > 72 ? `${firstLine.slice(0, 69)}...` : firstLine;
}
