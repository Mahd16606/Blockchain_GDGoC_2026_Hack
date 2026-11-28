import { createWalletClient, formatEther, http, keccak256, toBytes, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import {
  AVALANCHE_FUJI_RPC_URL,
  FUJI_DEPLOYMENTS,
  compute402RouterAbi,
  computeLeaseManagerAbi,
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

const MIN_REQUIRED_BOND_WEI = FUJI_DEPLOYMENTS.minBondWei;
const RECOMMENDED_AVAX_RUNWAY_WEI = 50_000_000_000_000_000n; // 0.05 AVAX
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
  console.log(`LeaseMgr: ${FUJI_DEPLOYMENTS.leaseManager} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.leaseManager)})`);
  console.log(`Router:   ${FUJI_DEPLOYMENTS.router} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.router)})`);
  console.log(`Registry: ${FUJI_DEPLOYMENTS.registry} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.registry)})`);
  console.log(`USDC:     ${FUJI_DEPLOYMENTS.usdc} (${getSnowtraceAddressUrl(FUJI_DEPLOYMENTS.usdc)})\n`);

  const publicClient = createCompute402PublicClient();

  console.log("[1/3] Reading live Avalanche Fuji contract & node state...");
  const [escrowTTL, epochDuration, heartbeatGrace, node1, node2, node1Rate, node2Rate, node1Supply, node2Supply] = await Promise.all([
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.router,
      abi: compute402RouterAbi,
      functionName: "escrowTTL",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.leaseManager,
      abi: computeLeaseManagerAbi,
      functionName: "epochDuration",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.leaseManager,
      abi: computeLeaseManagerAbi,
      functionName: "heartbeatGrace",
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
      address: FUJI_DEPLOYMENTS.registry,
      abi: nodeRegistryAndVaultAbi,
      functionName: "getHourlyRate",
      args: [FUJI_DEPLOYMENTS.nodeAId],
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.registry,
      abi: nodeRegistryAndVaultAbi,
      functionName: "getHourlyRate",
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
  assertCondition(epochDuration === 10n, `Expected leaseManager.epochDuration() === 10n, got ${epochDuration}`);
  assertCondition(heartbeatGrace === 6n, `Expected leaseManager.heartbeatGrace() === 6n, got ${heartbeatGrace}`);
  assertCondition(node1Rate === 250_000n, `Expected Node 1 hourlyRate === 250000, got ${node1Rate}`);
  assertCondition(node2Rate === 400_000n, `Expected Node 2 hourlyRate === 400000, got ${node2Rate}`);
  assertCondition(node1.isActive === true, "Node 1 (GIKI-RTX4060-Hostel11) must be active");
  assertCondition(
    node1.avaxBond >= MIN_REQUIRED_BOND_WEI,
    `Node 1 avaxBond (${formatEther(node1.avaxBond)} AVAX) is below minBond (${formatEther(MIN_REQUIRED_BOND_WEI)} AVAX)`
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
    `Node 2 avaxBond (${formatEther(node2.avaxBond)} AVAX) is below minBond (${formatEther(MIN_REQUIRED_BOND_WEI)} AVAX)`
  );

  console.log(`  PASS: router.escrowTTL() = ${escrowTTL}s | leaseManager.epochDuration() = ${epochDuration}s | grace = ${heartbeatGrace}s`);
  console.log(
    `  PASS: Node 1 (${FUJI_DEPLOYMENTS.nodeAName}) — active=${node1.isActive}, rate=$${formatUsdc(node1Rate)}/hr, bond=${formatEther(
      node1.avaxBond
    )} AVAX, fails=${node1.consecutiveFailures}, supply=${formatShares(
      node1Supply
    )} G4060, completed=${node1.completedInferences}, revenue=$${formatUsdc(
      node1.totalProtocolRevenue
    )}`
  );
  console.log(
    `  PASS: Node 2 (${FUJI_DEPLOYMENTS.nodeBName}) — active=${node2.isActive}, rate=$${formatUsdc(node2Rate)}/hr, bond=${formatEther(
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
  console.log("\n=== Running LIVE Avalanche Fuji Hourly GPU Lease Smoke Test (ComputeLeaseManager) ===\n");
  const leaseId = keccak256(toBytes(`smoke-lease-${Date.now()}`));
  console.log(`Lease ID: ${leaseId}`);

  console.log("1. Creating 1-hour PyTorch LoRA lease on Node 1 ($0.25 USDC escrowed)...");
  const createLeaseTx = await agent.createLease(
    leaseId,
    FUJI_DEPLOYMENTS.nodeAId,
    1n,
    "PyTorch LoRA Fine-Tune"
  );
  console.log(`   LeaseCreated Tx: ${createLeaseTx.hash}`);
  console.log(`   Snowtrace:       ${getSnowtraceTxUrl(createLeaseTx.hash)}`);

  console.log("2. Waiting for Avalanche Fuji block timestamp to pass 10s epoch checkpoint...");
  const createdLease = await agent.getLease(leaseId);
  const targetTimestamp = createdLease.lastEpochSettledAt + 10n;
  while (true) {
    const latestBlock = await agent.publicClient.getBlock();
    if (latestBlock.timestamp >= targetTimestamp) break;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }

  const telemetryHash = keccak256(toBytes(`cuda-telemetry-epoch-1-${Date.now()}`));
  console.log("3. Settling Epoch 1 on ComputeLeaseManager (70/25/5 USDC split + 25% vesting unlock)...");
  const settleTx = await agent.settleEpoch(leaseId, telemetryHash);
  console.log(`   EpochSettled Tx: ${settleTx.hash}`);
  console.log(`   Snowtrace:       ${getSnowtraceTxUrl(settleTx.hash)}`);

  console.log("4. Voluntarily cancelling remaining 3 unstarted epochs via cancelEarly (zero host penalty)...");
  const cancelTx = await agent.cancelEarly(leaseId);
  console.log(`   CancelEarly Tx:  ${cancelTx.hash}`);
  console.log(`   Snowtrace:       ${getSnowtraceTxUrl(cancelTx.hash)}`);

  const postLeaseNode = await agent.getNodeInfo(FUJI_DEPLOYMENTS.nodeAId);
  const [postLeaseUsdc] = await agent.publicClient.readContract({
    address: FUJI_DEPLOYMENTS.nodeARevenueToken,
    abi: nodeRevenueTokenAbi,
    functionName: "pendingDividends",
    args: [agent.address],
  });

  assertCondition(
    postLeaseNode.totalProtocolRevenue === afterNode.totalProtocolRevenue + 62_500n,
    "Expected Node 1 totalProtocolRevenue to increase by 62500 raw USDC ($0.0625 epoch)"
  );
  assertCondition(
    postLeaseNode.consecutiveFailures === 0,
    "Expected cancelEarly to leave consecutiveFailures === 0"
  );

  console.log(
    `\nPost-Lease Node 1 Revenue: $${formatUsdc(postLeaseNode.totalProtocolRevenue)} USDC | Pending Dividends: $${formatUsdc(postLeaseUsdc)} USDC`
  );
  console.log("\nLIVE FUJI DUAL-YIELD SMOKE TEST PASSED (x402 Router + Hourly LeaseManager)!");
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
