import { parseAbi, type Address } from "viem";

/**
 * Authoritative Avalanche Fuji (43113) deployment addresses synced with `@compute402/web3/deployments.fuji.json`.
 */
export const FUJI_DEPLOYMENTS = {
  chainId: 43113,
  network: "avalanche-fuji",
  rpcUrl: "https://api.avax-test.network/ext/bc/C/rpc",
  snowtraceBaseUrl: "https://testnet.snowtrace.io",
  deployer: "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09" as Address,
  treasury: "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09" as Address,
  router: "0x405C796ba5755f6D05A886f37370e8c7F9caFf69" as Address,
  leaseManager: "0x6B30Fa29D34E7BbD9cC2FbFFa96c2eC0a5bFF149" as Address,
  registry: "0xB15D998e454dA5c67613a725D7cfEd0359d46F85" as Address,
  usdc: "0x9e3BB256EC6Fb860C6c30CEE58c38f6850eE95Eb" as Address,
  nodeARevenueToken: "0x9484361b25e1387fB35E2411D43Ea279c117dE99" as Address,
  nodeBRevenueToken: "0x2f0c605F528Cd60624F83Ab2F3750C13D637ab2e" as Address,
  escrowTTLSeconds: 8,
  epochDurationSeconds: 10,
  heartbeatGraceSeconds: 6,
  nodeAHourlyRateUsdc: 250_000,
  nodeBHourlyRateUsdc: 400_000,
} as const;

/**
 * Exact `Compute402Router` ABI synced with `@compute402/web3/abis`.
 */
export const Compute402RouterAbi = parseAbi([
  "function lockEscrow(bytes32 requestId, uint256 nodeId, uint256 amountUsdc)",
  "function lockEscrowWithAuthorization(bytes32 requestId, uint256 nodeId, uint256 amountUsdc, address payer, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
  "function capturePayment(bytes32 requestId, bytes32 responseHash, bytes clientAckSig)",
  "function refundExpired(bytes32 requestId)",
  "function escrows(bytes32 requestId) view returns (address payer, uint256 nodeId, uint256 amountUsdc, uint64 expiresAt, uint8 status)",
  "function escrowTTL() view returns (uint64)",
  "function hashDeliveryAck(bytes32 requestId, bytes32 responseHash, uint256 nodeId) view returns (bytes32)",
  "function treasury() view returns (address)",
  "function usdc() view returns (address)",
  "function registry() view returns (address)",
  "event EscrowLocked(bytes32 indexed requestId, uint256 indexed nodeId, address indexed payer, uint256 amountUsdc, uint64 expiresAt, bool viaEIP3009)",
  "event PaymentCaptured(bytes32 indexed requestId, uint256 indexed nodeId, bytes32 responseHash, uint256 hostUsdc, uint256 shareholderUsdc, uint256 treasuryUsdc)",
  "event EscrowRefunded(bytes32 indexed requestId, uint256 indexed nodeId, address indexed payer, uint256 amountUsdc, address triggeredBy)",
  "error ZeroAddress()",
  "error ZeroAmount()",
  "error InvalidRequestId()",
  "error InvalidTTL()",
  "error NodeNotFound()",
  "error NodeNotActive()",
  "error RequestAlreadyExists()",
  "error EscrowNotLocked()",
  "error EscrowNotExpired()",
  "error EmptyResponseHash()",
  "error InvalidDeliveryAck()"
]);

export const compute402RouterAbi = Compute402RouterAbi;

/**
 * Exact `ComputeLeaseManager` ABI synced with `@compute402/web3/abis`.
 */
export const ComputeLeaseManagerAbi = parseAbi([
  "struct Lease { bytes32 leaseId; uint256 nodeId; address renter; uint256 totalEpochs; uint256 settledEpochs; uint256 pricePerEpoch; uint256 totalLockedUsdc; uint256 startedAt; uint256 lastEpochSettledAt; string workloadType; uint8 status; }",
  "function createLease(bytes32 leaseId, uint256 nodeId, uint256 hoursCount, string workloadType)",
  "function createLeaseWithAuthorization(bytes32 leaseId, uint256 nodeId, uint256 hoursCount, string workloadType, address renter, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
  "function settleEpoch(bytes32 leaseId, bytes32 telemetryHash)",
  "function terminateAndRefund(bytes32 leaseId)",
  "function cancelEarly(bytes32 leaseId)",
  "function getLease(bytes32 leaseId) view returns (Lease)",
  "function epochDuration() view returns (uint256)",
  "function heartbeatGrace() view returns (uint256)",
  "function treasury() view returns (address)",
  "event LeaseCreated(bytes32 indexed leaseId, uint256 indexed nodeId, address indexed renter, uint256 totalEpochs, uint256 totalLockedUsdc, string workloadType)",
  "event EpochSettled(bytes32 indexed leaseId, uint256 indexed nodeId, uint256 epochIndex, uint256 amountUsdc, bytes32 telemetryHash)",
  "event LeaseCompleted(bytes32 indexed leaseId, uint256 indexed nodeId, address indexed renter, uint256 totalEpochs, uint256 totalSettledUsdc)",
  "event LeaseTerminatedAndRefunded(bytes32 indexed leaseId, uint256 indexed nodeId, address indexed renter, uint256 unspentEpochs, uint256 refundUsdc)",
  "event LeaseCancelledEarly(bytes32 indexed leaseId, uint256 indexed nodeId, address indexed renter, uint256 unspentEpochs, uint256 refundUsdc)"
]);

export const computeLeaseManagerAbi = ComputeLeaseManagerAbi;

/**
 * Exact `NodeRegistryAndVault` subset ABI synced with `@compute402/web3/abis`.
 */
export const NodeRegistryAndVaultAbi = parseAbi([
  "function slashNode(uint256 nodeId)",
  "function getNodeExecutionInfo(uint256 nodeId) view returns (address host, address revenueToken, bool isActive)",
  "function getHourlyRate(uint256 nodeId) view returns (uint256)",
  "function setHourlyRate(uint256 nodeId, uint256 rateUsdc)",
  "function minBond() view returns (uint256)",
  "function treasury() view returns (address)",
  "function vestedAmount(uint256 nodeId) view returns (uint256)",
  "event NodeSlashed(uint256 indexed nodeId, address indexed caller, uint256 slashedAvax, uint256 shareholderPoolAvax, uint256 treasuryAvax)",
  "event HourlyRateUpdated(uint256 indexed nodeId, uint256 oldRateUsdc, uint256 newRateUsdc)"
]);

export const nodeRegistryAndVaultAbi = NodeRegistryAndVaultAbi;

/**
 * Exact `MockUSDC` / Circle EIP-3009 v2 subset ABI synced with `@compute402/web3/abis`.
 */
export const FujiUsdcAbi = parseAbi([
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 value) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function transfer(address to, uint256 value) returns (bool)",
  "function transferFrom(address from, address to, uint256 value) returns (bool)",
  "function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)"
]);

export const usdcAbi = FujiUsdcAbi;
