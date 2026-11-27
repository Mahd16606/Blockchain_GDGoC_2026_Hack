import { createWalletClient, hashDomain, http, isAddress, zeroAddress } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import {
  AVALANCHE_FUJI_CHAIN_ID,
  AVALANCHE_FUJI_RPC_URL,
  FUJI_DEPLOYMENTS,
  compute402RouterAbi,
  createCompute402PublicClient,
  formatShares,
  formatUsdc,
  generateRequestId,
  getRouterEip712Domain,
  getUsdcEip712Domain,
  hashResponsePayload,
  nodeRegistryAndVaultAbi,
  nodeRevenueTokenAbi,
  parseShares,
  parseUsdc,
  signDeliveryAck,
  signReceiveWithAuthorization,
  usdcAbi,
  verifyDeliveryAckSignature,
  verifyReceiveWithAuthorizationSignature,
} from "../src/index";

const EIP712_DOMAIN_TYPES = {
  EIP712Domain: [
    { name: "name", type: "string" },
    { name: "version", type: "string" },
    { name: "chainId", type: "uint256" },
    { name: "verifyingContract", type: "address" },
  ],
} as const;

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message} (expected=${String(expected)}, actual=${String(actual)})`);
  }
}

function assertNotEqual<T>(actual: T, unexpected: T, message: string): void {
  if (actual === unexpected) {
    throw new Error(`${message} (unexpected value=${String(actual)})`);
  }
}

function assertThrows(fn: () => unknown, message: string): void {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error(message);
  }
}

function assertNonZeroAddress(label: string, value: string): void {
  assertEqual(isAddress(value), true, `${label} must be a valid EVM address`);
  assertNotEqual(
    value.toLowerCase(),
    zeroAddress,
    `${label} must not be the zero address`
  );
}

async function main() {
  console.log("=== @compute402/web3 Verification Suite ===\n");

  // 1. Deployment Config Integrity
  console.log("[1/4] Checking deployment config integrity...");
  assertEqual(FUJI_DEPLOYMENTS.chainId, AVALANCHE_FUJI_CHAIN_ID, "chainId must be 43113");
  assertNonZeroAddress("usdc", FUJI_DEPLOYMENTS.usdc);
  assertNonZeroAddress("registry", FUJI_DEPLOYMENTS.registry);
  assertNonZeroAddress("router", FUJI_DEPLOYMENTS.router);
  assertNonZeroAddress("nodeARevenueToken", FUJI_DEPLOYMENTS.nodeARevenueToken);
  assertNonZeroAddress("nodeBRevenueToken", FUJI_DEPLOYMENTS.nodeBRevenueToken);
  assertEqual(formatUsdc(2_000n), "0.002", "formatUsdc(2000n) mismatch");
  assertEqual(parseUsdc("0.002"), 2_000n, "parseUsdc('0.002') mismatch");
  assertEqual(parseShares(2), 2_000_000_000_000_000_000n, "parseShares(2) mismatch");
  assertEqual(formatShares(2_000_000_000_000_000_000n), "2", "formatShares(2e18) mismatch");
  console.log("  PASS: FUJI_DEPLOYMENTS valid on chainId 43113 with non-zero contract addresses.");

  // Create random local burner wallet (zero gas, offline signing)
  const burnerPrivateKey = generatePrivateKey();
  const burnerAccount = privateKeyToAccount(burnerPrivateKey);
  const walletClient = createWalletClient({
    account: burnerAccount,
    chain: avalancheFuji,
    transport: http(AVALANCHE_FUJI_RPC_URL),
  });

  // 2. EIP-712 DeliveryAck Parity
  console.log("[2/4] Checking EIP-712 DeliveryAck signature parity...");
  const requestId = generateRequestId();
  const responseHash = hashResponsePayload("Avalanche Fuji x402 inference response payload");
  const nodeId = 1n;

  assertThrows(() => hashResponsePayload("   "), "hashResponsePayload must reject empty strings");

  const ackSignature = await signDeliveryAck(walletClient, {
    requestId,
    responseHash,
    nodeId,
  });

  const ackValid = await verifyDeliveryAckSignature({
    address: burnerAccount.address,
    requestId,
    responseHash,
    nodeId,
    signature: ackSignature,
  });
  assertEqual(ackValid, true, "Valid DeliveryAck signature must verify true");

  const tamperedHashValid = await verifyDeliveryAckSignature({
    address: burnerAccount.address,
    requestId,
    responseHash: hashResponsePayload("Tampered inference payload"),
    nodeId,
    signature: ackSignature,
  });
  assertEqual(tamperedHashValid, false, "Tampered responseHash must verify false");

  const wrongNodeValid = await verifyDeliveryAckSignature({
    address: burnerAccount.address,
    requestId,
    responseHash,
    nodeId: 2n,
    signature: ackSignature,
  });
  assertEqual(wrongNodeValid, false, "Wrong nodeId must verify false");
  console.log("  PASS: DeliveryAck signature verifies cleanly and rejects tampered responseHash/nodeId.");

  // 3. EIP-3009 ReceiveWithAuthorization Parity
  console.log("[3/4] Checking Circle EIP-3009 ReceiveWithAuthorization parity...");
  const auth = await signReceiveWithAuthorization(walletClient, {
    value: 2_000n, // $0.002 USDC
  });

  assertEqual(auth.from, burnerAccount.address, "EIP-3009 from must equal signer address");
  assertEqual(auth.to, FUJI_DEPLOYMENTS.router, "EIP-3009 default to must equal router");
  assertEqual(auth.value, 2_000n, "EIP-3009 value must equal 2000n");
  assertEqual(auth.v === 27 || auth.v === 28, true, `Expected v to be 27 or 28, got ${auth.v}`);
  assertEqual(auth.r.length, 66, "Expected 32-byte r hex (length 66)");
  assertEqual(auth.s.length, 66, "Expected 32-byte s hex (length 66)");

  const authValid = await verifyReceiveWithAuthorizationSignature(auth);
  assertEqual(authValid, true, "Valid EIP-3009 ReceiveWithAuthorization must verify true");

  const tamperedAmountValid = await verifyReceiveWithAuthorizationSignature({
    ...auth,
    value: 9_999n,
  });
  assertEqual(tamperedAmountValid, false, "Tampered EIP-3009 value must verify false");

  const tamperedRecipientValid = await verifyReceiveWithAuthorizationSignature({
    ...auth,
    to: FUJI_DEPLOYMENTS.registry,
  });
  assertEqual(tamperedRecipientValid, false, "Tampered EIP-3009 recipient must verify false");
  console.log(
    `  PASS: EIP-3009 ReceiveWithAuthorization split (v=${auth.v}, r=${auth.r.slice(0, 10)}..., s=${auth.s.slice(0, 10)}...) verified & tamper-checked.`
  );

  // 4. Live Avalanche Fuji Read-Only Parity Check
  console.log("[4/4] Running live Avalanche Fuji read-only parity checks...");
  const publicClient = createCompute402PublicClient();

  const [
    onChainEscrowTTL,
    onChainRouterDomainSeparator,
    onChainUsdcDomainSeparator,
    nodeAExecutionInfo,
    nodeATotalSupply,
  ] = await Promise.all([
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.router,
      abi: compute402RouterAbi,
      functionName: "escrowTTL",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.router,
      abi: compute402RouterAbi,
      functionName: "DOMAIN_SEPARATOR",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.usdc,
      abi: usdcAbi,
      functionName: "DOMAIN_SEPARATOR",
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.registry,
      abi: nodeRegistryAndVaultAbi,
      functionName: "getNodeExecutionInfo",
      args: [1n],
    }),
    publicClient.readContract({
      address: FUJI_DEPLOYMENTS.nodeARevenueToken,
      abi: nodeRevenueTokenAbi,
      functionName: "totalSupply",
    }),
  ]);

  const routerDomain = getRouterEip712Domain();
  const usdcDomain = getUsdcEip712Domain();

  const localRouterDomainSeparator = hashDomain({
    domain: {
      ...routerDomain,
      chainId: BigInt(routerDomain.chainId),
    },
    types: EIP712_DOMAIN_TYPES,
  });
  const localUsdcDomainSeparator = hashDomain({
    domain: {
      ...usdcDomain,
      chainId: BigInt(usdcDomain.chainId),
    },
    types: EIP712_DOMAIN_TYPES,
  });

  assertEqual(onChainEscrowTTL, 8n, "router.escrowTTL() must equal 8n");
  assertEqual(
    onChainRouterDomainSeparator.toLowerCase(),
    localRouterDomainSeparator.toLowerCase(),
    "Router DOMAIN_SEPARATOR must match local hashDomain(getRouterEip712Domain())"
  );
  assertEqual(
    onChainUsdcDomainSeparator.toLowerCase(),
    localUsdcDomainSeparator.toLowerCase(),
    "USDC DOMAIN_SEPARATOR must match local hashDomain(getUsdcEip712Domain())"
  );

  const [nodeAHost, nodeARevenueToken, nodeAIsActive] = nodeAExecutionInfo;
  assertEqual(nodeAIsActive, true, "registry.getNodeExecutionInfo(1n).isActive must be true");
  assertEqual(
    nodeARevenueToken.toLowerCase(),
    FUJI_DEPLOYMENTS.nodeARevenueToken.toLowerCase(),
    "Node A revenueToken address mismatch"
  );
  assertEqual(
    nodeATotalSupply,
    2_000_000_000_000_000_000n,
    "nodeARevenueToken.totalSupply() must equal 2_000_000_000_000_000_000n"
  );

  console.log(`  PASS: router.escrowTTL()            = ${onChainEscrowTTL}s`);
  console.log(`  PASS: router.DOMAIN_SEPARATOR()     = ${onChainRouterDomainSeparator} (exact local match)`);
  console.log(`  PASS: usdc.DOMAIN_SEPARATOR()       = ${onChainUsdcDomainSeparator} (exact local match)`);
  console.log(`  PASS: registry.node(1)              = active=${nodeAIsActive}, host=${nodeAHost}`);
  console.log(`  PASS: nodeARevenueToken.totalSupply = ${nodeATotalSupply} (${formatShares(nodeATotalSupply)} shares)`);
  console.log("\nALL @compute402/web3 CHECKS PASSED!");
}

await main();
