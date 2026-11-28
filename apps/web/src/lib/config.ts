import { isAddress, type Address } from "viem";

const DEFAULT_FUJI_RPC = "https://api.avax-test.network/ext/bc/C/rpc";
const DEFAULT_EXPLORER = "https://testnet.snowtrace.io";
const DEFAULT_FUJI_USDC =
  "0x9e3BB256EC6Fb860C6c30CEE58c38f6850eE95Eb" as Address;
const DEFAULT_FUJI_ROUTER =
  "0x405C796ba5755f6D05A886f37370e8c7F9caFf69" as Address;
const DEFAULT_FUJI_LEASE_MANAGER =
  "0x6B30Fa29D34E7BbD9cC2FbFFa96c2eC0a5bFF149" as Address;
const DEFAULT_FUJI_REGISTRY =
  "0xB15D998e454dA5c67613a725D7cfEd0359d46F85" as Address;
const DEFAULT_FUJI_TREASURY =
  "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09" as Address;
const DEFAULT_NODE_A_TOKEN =
  "0x9484361b25e1387fB35E2411D43Ea279c117dE99" as Address;
const DEFAULT_NODE_B_TOKEN =
  "0x2f0c605F528Cd60624F83Ab2F3750C13D637ab2e" as Address;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

// Deprecated V1 Fuji addresses (pre-ComputeLeaseManager / pre-getHourlyRate)
// plus Circle Fuji USDC (unlinked to V2 MockUSDC vault). If left in hosting env vars,
// automatically fall back to the authoritative V2 Fuji deployment above.
const DEPRECATED_V1_ADDRESSES = new Set([
  "0x56fe6b5f3646dd3b6880291ad3f897d3bc26ced9", // V1 NodeRegistryAndVault (no getHourlyRate)
  "0xf5b978164b719d8cffdaebe480359a08b3e0d83b", // V1 Compute402Router
  "0x0dc21bc674af456411d98d01e79ed98e7eadfbe6", // V1 MockUSDC
  "0x5b6c947cbd0196dfdc55fdc32e1dbed143d5f373", // V1 Node A RevenueToken
  "0x8c8d54b14e1d454a2260dd68ce29230fdb948c33", // V1 Node B RevenueToken
  "0x5425890298aed601595a70ab815c96711a31bc65", // Circle Fuji USDC (V2 uses MockUSDC 0x9e3B...)
]);

function parseAddress(value: string | undefined): Address | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === ZERO_ADDRESS) return null;
  if (DEPRECATED_V1_ADDRESSES.has(trimmed.toLowerCase())) return null;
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
  leaseManagerAddress:
    parseAddress(process.env.NEXT_PUBLIC_LEASE_MANAGER_ADDRESS) ??
    DEFAULT_FUJI_LEASE_MANAGER,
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

  if (lower.includes("user rejected") || lower.includes("4001") || lower.includes("action_rejected")) {
    return "Transaction rejected in wallet";
  }
  if (lower.includes("timed out") || lower.includes("waitfortransactionreceipt") || lower.includes("timeout")) {
    return "Transaction timed out waiting for confirmation — please retry";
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
  if (lower.includes("hourlyratenotset")) {
    return "Hourly rate not configured for this GPU node";
  }
  if (lower.includes("epochnotready")) {
    return "Wait for 10s Fuji epoch checkpoint";
  }
  if (lower.includes("heartbeatgracenotelapsed")) {
    return "Wait for 16s heartbeat grace window";
  }
  if (lower.includes("leasenotactive")) {
    return "GPU lease is no longer active";
  }
  if (lower.includes("insufficientbond")) {
    return "Minimum AVAX bond not met";
  }
  if (lower.includes("insufficientshares")) {
    return "No shares held to claw back";
  }
  if (lower.includes("maximum stake") || lower.includes("unvested share limit")) {
    return raw.replace(/^Error:\s*/i, "").split("\n")[0].trim();
  }
  if (lower.includes("exceedsmaxshares")) {
    return "Maximum stake is already bought — exceeds this GPU's share protection limit";
  }
  if (lower.includes("erc20insufficientallowance")) {
    return "USDC allowance too low — please retry approval";
  }
  if (lower.includes("erc20insufficientbalance")) {
    return "Insufficient Fuji USDC balance for this purchase";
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

  const firstLine = raw
    .replace(/^Error:\s*/i, "")
    .split("\n")[0]
    .trim();
  return firstLine.length > 72 ? `${firstLine.slice(0, 69)}...` : firstLine;
}
