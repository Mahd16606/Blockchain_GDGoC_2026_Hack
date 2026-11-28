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
  router: "0xF5b978164b719d8CffDaEbE480359A08b3E0d83B" as Address,
  registry: "0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9" as Address,
  usdc: "0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6" as Address,
  nodeARevenueToken: "0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373" as Address,
  nodeBRevenueToken: "0x8c8d54b14E1D454a2260DD68ce29230fDb948C33" as Address,
  escrowTTLSeconds: 8,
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
 * Exact `NodeRegistryAndVault` subset ABI synced with `@compute402/web3/abis`.
 */
export const NodeRegistryAndVaultAbi = parseAbi([
  "function slashNode(uint256 nodeId)",
  "function getNodeExecutionInfo(uint256 nodeId) view returns (address host, address revenueToken, bool isActive)",
  "function minBond() view returns (uint256)",
  "function treasury() view returns (address)",
  "function vestedAmount(uint256 nodeId) view returns (uint256)",
  "event NodeSlashed(uint256 indexed nodeId, address indexed caller, uint256 slashedAvax, uint256 shareholderPoolAvax, uint256 treasuryAvax)"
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

