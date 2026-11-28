import { createWalletClient, formatEther, http, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import {
  AVALANCHE_FUJI_RPC_URL,
  FUJI_DEPLOYMENTS,
  compute402RouterAbi,
  createCompute402PublicClient,
  createDemoAgentClient,
  formatShares,
  formatUsdc,
  generateRequestId,
  getSnowtraceAddressUrl,
  getSnowtraceTxUrl,
  hashResponsePayload,
  nodeRegistryAndVaultAbi,
  nodeRevenueTokenAbi,
  signDeliveryAck,
  signReceiveWithAuthorization,
  usdcAbi,
  verifyDeliveryAckSignature,
  verifyReceiveWithAuthorizationSignature,
} from "../src/index";

const MIN_REQUIRED_BOND_WEI = 200_000_000_000_000_000n; // 0.2 AVAX
const RECOMMENDED_AVAX_RUNWAY_WEI = 500_000_000_000_000_000n; // 0.5 AVAX
const RECOMMENDED_USDC_RUNWAY = 500_000n; // $0.50 USDC (6 decimals)
const LIVE_SMOKE_PAYMENT_USDC = 2_000n; // $0.002 USDC

type NodeProcessLike = {
  argv?: string[];
  env?: Record<string, string | undefined>;
  exitCode?: number;
};

const nodeProcess = (globalThis as { process?: NodeProcessLike }).process;

function assertCondition(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function normalizePrivateKey(raw?: string): Hex | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/^['"]|['"]$/g, "");
  if (!trimmed) return undefined;
  const prefixed = trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(prefixed)) {
    return undefined;
  }
  return prefixed as Hex;
}

function parseEnvFile(content: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (key) {
      vars[key] = value;
    }
  }
  return vars;
}

async function resolvePrivateKey(): Promise<{ key?: Hex; source?: string }> {
  const env = nodeProcess?.env ?? {};

  const fromDemoEnv = normalizePrivateKey(env.DEMO_AGENT_PRIVATE_KEY);
  if (fromDemoEnv) {
    return { key: fromDemoEnv, source: "process.env.DEMO_AGENT_PRIVATE_KEY" };
  }

  const fromPkEnv = normalizePrivateKey(env.PRIVATE_KEY);
  if (fromPkEnv) {
    return { key: fromPkEnv, source: "process.env.PRIVATE_KEY" };
  }

  try {
    const fsSpecifier = "node:fs";
    const fs = (await import(fsSpecifier)) as {
      existsSync: (p: URL) => boolean;
      readFileSync: (p: URL, enc: string) => string;
    };
    const contractsEnvUrl = new URL("../../../contracts/.env", import.meta.url);
    if (fs.existsSync(contractsEnvUrl)) {
      const parsed = parseEnvFile(fs.readFileSync(contractsEnvUrl, "utf8"));
      const fromContractsDemo = normalizePrivateKey(parsed.DEMO_AGENT_PRIVATE_KEY);
      if (fromContractsDemo) {
        return { key: fromContractsDemo, source: "contracts/.env (DEMO_AGENT_PRIVATE_KEY)" };
      }
      const fromContractsPk = normalizePrivateKey(parsed.PRIVATE_KEY);
      if (fromContractsPk) {
        return { key: fromContractsPk, source: "contracts/.env (PRIVATE_KEY)" };
      }
    }
  } catch {
    // Ignore optional .env file read failures in restricted environments.
  }

  return {};
}

async function runPreFlightChecks() {
  console.log("=== Compute402 Avalanche Fuji Pre-Flight Check ===\n");
  console.log(`Router:   ${FUJI_DEPLOYMENTS.router} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.router)})`);
  console.log(`Registry: ${FUJI_DEPLOYMENTS.registry} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.registry)})`);
  console.log(`USDC:     ${FUJI_DEPLOYMENTS.usdc} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.usdc)})\n`);

  const publicClient = createCompute402PublicClient();

  console.log("[1/3] Reading live Avalanche Fuji contract & node state...");
  const [escrowTTL, node1, node2, node1Supply, node2Supply] = await Promise.all([
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.router,
      abi: compute402RouterAbi,
      functionName: "escrowTTL",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.registry,
      abi: nodeRegistryAndVaultAbi,
      functionName: "nodes",
      args: [FUJI_DEPLOYMENTS.nodeAId],
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.registry,
      abi: nodeRegistryAndVaultAbi,
      functionName: "nodes",
      args: [FUJI_DEPLOYMENTS.nodeBId],
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.nodeARevenueToken,
      abi: nodeRevenueTokenAbi,
      functionName: "totalSupply",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.nodeBRevenueToken,
      abi: nodeRevenueTokenAbi,
      functionName: "totalSupply",
    }),
  ]);

  assertCondition(escrowTTL === 8n, `Expected router.escrowTTL() === 8n, got ${escrowTTL}`);
  assertCondition(node1.isActive === true, "Node 1 (GIKI-RTX4060-Hostel11) must be active");
  assertCondition(
    node1.avaxBond >= MIN_REQUIRED_BOND_WEI,
    `Node 1 avaxBond (${formatEther(node1.avaxBond)} AVAX) is below 0.2 AVAX`
  );
  assertCondition(
    Number(node1.consecutiveFailures) === 0,
    `Node 1 consecutiveFailures must be 0, got ${node1.consecutiveFailures}`
  );
  assertCondition(
    node1Supply > 0n,
    "Node 1 revenue token totalSupply must be > 0 so shareholder dividends accrue"
  );

  assertCondition(node2.isActive === true, "Node 2 (Islamabad-RTX4090-Backup) must be active");
  assertCondition(
    node2.avaxBond >= MIN_REQUIRED_BOND_WEI,
    `Node 2 avaxBond (${formatEther(node2.avaxBond)} AVAX) is below 0.2 AVAX`
  );

  console.log(`  PASS: router.escrowTTL() = ${escrowTTL}s`);
  console.log(
    `  PASS: Node 1 (${FUJI_DEPLOYMENTS.nodeAName}) — active=${node1.isActive}, bond=${formatEther(
      node1.avaxBond
    )} AVAX, fails=${node1.consecutiveFailures}, supply=${formatShares(
      node1Supply
    )} G4060, completed=${node1.completedInferences}, revenue=$${formatUsdc(
      node1.totalProtocolRevenue
    )}`
  );
  console.log(
    `  PASS: Node 2 (${FUJI_DEPLOYMENTS.nodeBName}) — active=${node2.isActive}, bond=${formatEther(
      node2.avaxBond
    )} AVAX, fails=${node2.consecutiveFailures}, supply=${formatShares(
      node2Supply
    )} ISB4090, completed=${node2.completedInferences}, revenue=$${formatUsdc(
      node2.totalProtocolRevenue
    )}`
  );

  console.log("\n[2/3] Checking demo wallet runway on Fuji...");
  const { key, source } = await resolvePrivateKey();
  if (key) {
    const account = privateKeyToAccount(key);
    const [avaxBalance, usdcBalance] = await Promise.all([
      publicClient.getBalance({ address: account.address }),
      publicClient.readContract({
        address: FUJI_DEPLOYMENTS.usdc,
        abi: usdcAbi,
        functionName: "balanceOf",
        args: [account.address],
      }),
    ]);

    console.log(`  Wallet (${source}): ${account.address}`);
    console.log(`  Snowtrace: ${getSnowtraceAddressUrl(account.address)}`);
    console.log(`  AVAX Balance: ${formatEther(avaxBalance)} AVAX`);
    console.log(`  USDC Balance: $${formatUsdc(usdcBalance)} USDC`);

    if (avaxBalance < RECOMMENDED_AVAX_RUNWAY_WEI) {
      console.warn(
        "  WARN: AVAX balance is below 0.5 AVAX (recommended for multiple slash/reset demo rounds)."
      );
    } else {
      console.log("  OK: AVAX runway >= 0.5 AVAX.");
    }

    if (usdcBalance < RECOMMENDED_USDC_RUNWAY) {
      console.warn(
        "  WARN: USDC balance is below $0.50 USDC (recommended for repeated share purchases & inferences)."
      );
    } else {
      console.log("  OK: USDC runway >= $0.50 USDC.");
    }
  } else {
    console.log(
      "  INFO: No PRIVATE_KEY or DEMO_AGENT_PRIVATE_KEY detected (skipping wallet balance runway check)."
    );
  }

  console.log("\n[3/3] Running off-chain EIP-3009 + EIP-712 signing round-trip check...");
  const burnerAccount = privateKeyToAccount(generatePrivateKey());
  const burnerWallet = createWalletClient({
    account: burnerAccount,
    chain: avalancheFuji,
    transport: http(AVALANCHE_FUJI_RPC_URL),
  });

  const requestId = generateRequestId();
  const responseHash = hashResponsePayload("Compute402 pre-flight signing sanity check");
  const auth = await signReceiveWithAuthorization(burnerWallet, {
    value: LIVE_SMOKE_PAYMENT_USDC,
  });
  const authOk = await verifyReceiveWithAuthorizationSignature(auth);
  assertCondition(authOk, "Off-chain EIP-3009 authorization verification failed");

  const ackSig = await signDeliveryAck(burnerWallet, {
    requestId,
    responseHash,
    nodeId: FUJI_DEPLOYMENTS.nodeAId,
  });
  const ackOk = await verifyDeliveryAckSignature({
    address: burnerAccount.address,
    requestId,
    responseHash,
    nodeId: FUJI_DEPLOYMENTS.nodeAId,
    signature: ackSig,
  });
  assertCondition(ackOk, "Off-chain EIP-712 DeliveryAck verification failed");

  console.log("  PASS: Off-chain EIP-3009 ReceiveWithAuthorization + EIP-712 DeliveryAck verified.");
  console.log("\nPRE-FLIGHT READY FOR STAGE DEMO");

  return { key, source };
}

async function runLiveSmokeTest(privateKey: Hex, source: string) {
  console.log("\n=== Running LIVE Avalanche Fuji Act 1 Happy Path (--live) ===\n");
  const agent = createDemoAgentClient(privateKey);
  console.log(`Demo Agent (${source}): ${agent.address}`);

  const beforeNode = await agent.getNodeInfo(FUJI_DEPLOYMENTS.nodeAId);
  const [beforePendingUsdc, beforePendingAvax] = await agent.publicClient.readContract({
    address: FUJI_DEPLOYMENTS.nodeARevenueToken,
    abi: nodeRevenueTokenAbi,
    functionName: "pendingDividends",
    args: [agent.address],
  });

  const requestId = generateRequestId();
  const payload = "Compute402 Fuji Live Smoke Test OK";
  const responseHash = hashResponsePayload(payload);

  console.log(`Request ID:    ${requestId}`);
  console.log(`Response Hash: ${responseHash}`);

  console.log("\n1. Signing gasless EIP-3009 ReceiveWithAuthorization ($0.002 USDC)...");
  const auth = await agent.signGaslessEscrowAuth(LIVE_SMOKE_PAYMENT_USDC);

  console.log("2. Submitting lockEscrowWithAuthorization on Node 1...");
  const lockTx = await agent.lockEscrowWithAuthorization(
    requestId,
    FUJI_DEPLOYMENTS.nodeAId,
    auth
  );
  console.log(`   Locked Tx: ${lockTx.hash}`);
  console.log(`   Snowtrace: ${getSnowtraceTxUrl(lockTx.hash)}`);

  console.log("3. Signing EIP-712 DeliveryAck...");
  const ackSig = await agent.signDeliveryAck(
    requestId,
    responseHash,
    FUJI_DEPLOYMENTS.nodeAId
  );

  console.log("4. Submitting capturePayment on Compute402Router...");
  const captureTx = await agent.capturePayment(requestId, responseHash, ackSig);
  console.log(`   Captured Tx: ${captureTx.hash}`);
  console.log(`   Snowtrace:   ${getSnowtraceTxUrl(captureTx.hash)}`);

  const afterNode = await agent.getNodeInfo(FUJI_DEPLOYMENTS.nodeAId);
  const [afterPendingUsdc, afterPendingAvax] = await agent.publicClient.readContract({
    address: FUJI_DEPLOYMENTS.nodeARevenueToken,
    abi: nodeRevenueTokenAbi,
    functionName: "pendingDividends",
    args: [agent.address],
  });

  assertCondition(
    afterNode.completedInferences === beforeNode.completedInferences + 1n,
    "Expected Node 1 completedInferences to increment by 1"
  );
  assertCondition(
    afterNode.totalProtocolRevenue === beforeNode.totalProtocolRevenue + LIVE_SMOKE_PAYMENT_USDC,
    "Expected Node 1 totalProtocolRevenue to increase by 2000 raw USDC ($0.002)"
  );

  console.log("\n=== Live Fuji Post-Capture State (Node 1) ===");
  console.log(
    `completedInferences:  ${beforeNode.completedInferences} -> ${afterNode.completedInferences}`
  );
  console.log(
    `totalProtocolRevenue: $${formatUsdc(beforeNode.totalProtocolRevenue)} -> $${formatUsdc(
      afterNode.totalProtocolRevenue
    )} USDC`
  );
  console.log(
    `pendingDividends (USDC): $${formatUsdc(beforePendingUsdc)} -> $${formatUsdc(
      afterPendingUsdc
    )} USDC`
  );
  console.log(
    `pendingDividends (AVAX): ${formatEther(beforePendingAvax)} -> ${formatEther(
      afterPendingAvax
    )} AVAX`
  );
  console.log("\nLIVE FUJI ACT 1 SMOKE TEST PASSED!");
}

async function main() {
  const args = nodeProcess?.argv ?? [];
  const isLiveMode = args.includes("--live");

  const { key, source } = await runPreFlightChecks();

  if (isLiveMode) {
    if (!key || !source) {
      console.error(
        "\nERROR: --live mode requires PRIVATE_KEY or DEMO_AGENT_PRIVATE_KEY in environment (or contracts/.env)."
      );
      if (nodeProcess) {
        nodeProcess.exitCode = 1;
      }
      return;
    }
    await runLiveSmokeTest(key, source);
  }
}

await main();
