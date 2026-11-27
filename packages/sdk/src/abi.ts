import { parseAbi } from "viem";

export const Compute402RouterAbi = parseAbi([
  "function lockEscrow(uint256 nodeId, uint256 amountUsdc, bytes32 promptHash) returns (uint256 requestId)",
  "function lockEscrowWithAuthorization(uint256 nodeId, uint256 amountUsdc, bytes32 promptHash, address payer, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) returns (uint256 requestId)",
  "function capturePayment(uint256 requestId, bytes32 responseHash, bytes clientAckSig)",
  "function proposeCapture(uint256 requestId, bytes32 responseHash)",
  "function finalizeOptimisticCapture(uint256 requestId)",
  "function refundExpired(uint256 requestId)",
  "function slashNode(uint256 nodeId)"
]);

export const NodeRegistryAndVaultAbi = parseAbi([
  "function slashNode(uint256 nodeId)",
  "function getNode(uint256 nodeId) view returns (address operator, uint256 bondAvax, bool isActive)"
]);

export const FujiUsdcAbi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)"
]);
