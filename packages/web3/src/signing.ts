import {
  bytesToHex,
  keccak256,
  parseSignature,
  toBytes,
  verifyTypedData,
  type Account,
  type Address,
  type Chain,
  type Hex,
  type Transport,
  type WalletClient,
} from "viem";
import { AVALANCHE_FUJI_CHAIN_ID, FUJI_DEPLOYMENTS } from "./addresses";
import type { SignedEIP3009Authorization } from "./types";

/**
 * EIP-712 typed-data structure matching `Compute402Router.DELIVERY_ACK_TYPEHASH`.
 */
export const DELIVERY_ACK_TYPES = {
  DeliveryAck: [
    { name: "requestId", type: "bytes32" },
    { name: "responseHash", type: "bytes32" },
    { name: "nodeId", type: "uint256" },
  ],
} as const;

/**
 * EIP-712 typed-data structure matching Circle USDC / `MockUSDC.RECEIVE_WITH_AUTHORIZATION_TYPEHASH`.
 */
export const RECEIVE_WITH_AUTHORIZATION_TYPES = {
  ReceiveWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

/**
 * Returns the exact EIP-712 domain used by `Compute402Router` (`name: "Compute402Router", version: "1"`).
 */
export function getRouterEip712Domain(
  routerAddress: Address = FUJI_DEPLOYMENTS.router,
  chainId: number = AVALANCHE_FUJI_CHAIN_ID
) {
  return {
    name: "Compute402Router",
    version: "1",
    chainId,
    verifyingContract: routerAddress,
  } as const;
}

/**
 * Returns the exact EIP-712 domain used by Circle Fuji USDC & `MockUSDC` (`name: "USD Coin", version: "2"`).
 */
export function getUsdcEip712Domain(
  usdcAddress: Address = FUJI_DEPLOYMENTS.usdc,
  chainId: number = AVALANCHE_FUJI_CHAIN_ID
) {
  return {
    name: "USD Coin",
    version: "2",
    chainId,
    verifyingContract: usdcAddress,
  } as const;
}

/**
 * Generates a cryptographically secure random 32-byte hex value (`bytes32`).
 * Uses Web Crypto (`globalThis.crypto.getRandomValues`) so it works identically in Browser & Node 20+.
 */
export function randomBytes32(): Hex {
  if (typeof globalThis.crypto?.getRandomValues !== "function") {
    throw new Error("Web Crypto API (globalThis.crypto.getRandomValues) is unavailable in this runtime");
  }
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Generates a unique `bytes32` request identifier for an x402 escrow session.
 */
export function generateRequestId(): Hex {
  return randomBytes32();
}

/**
 * Generates a unique `bytes32` EIP-3009 authorization nonce.
 */
export function generateAuthNonce(): Hex {
  return randomBytes32();
}

/**
 * Hashes an inference response payload into a non-zero `bytes32` commitment for `DeliveryAck`.
 * Throws if `responseText` is empty or whitespace-only.
 */
export function hashResponsePayload(responseText: string): Hex {
  if (responseText.trim().length === 0) {
    throw new Error("Cannot hash empty inference response payload");
  }
  return keccak256(toBytes(responseText));
}

export interface SignDeliveryAckParams {
  account?: Account | Address;
  requestId: Hex;
  responseHash: Hex;
  nodeId: bigint;
  routerAddress?: Address;
  chainId?: number;
}

/**
 * Signs an EIP-712 `DeliveryAck` authorizing `Compute402Router.capturePayment`.
 */
export async function signDeliveryAck<
  TTransport extends Transport = Transport,
  TChain extends Chain | undefined = Chain | undefined,
  TAccount extends Account | undefined = Account | undefined,
>(
  walletClient: WalletClient<TTransport, TChain, TAccount>,
  params: SignDeliveryAckParams
): Promise<Hex> {
  const account = params.account ?? walletClient.account;
  if (!account) {
    throw new Error("signDeliveryAck requires an account on params or walletClient");
  }

  return walletClient.signTypedData({
    account,
    domain: getRouterEip712Domain(params.routerAddress, params.chainId),
    types: DELIVERY_ACK_TYPES,
    primaryType: "DeliveryAck",
    message: {
      requestId: params.requestId,
      responseHash: params.responseHash,
      nodeId: params.nodeId,
    },
  });
}

export interface SignReceiveWithAuthorizationParams {
  account?: Account | Address;
  from?: Address;
  to?: Address;
  value: bigint;
  validAfter?: bigint;
  validBefore?: bigint;
  nonce?: Hex;
  usdcAddress?: Address;
  chainId?: number;
}

/**
 * Signs a gasless Circle EIP-3009 `ReceiveWithAuthorization` typed-data message
 * and splits the ECDSA signature into `(v, r, s)` with `v ∈ {27, 28}`.
 */
export async function signReceiveWithAuthorization<
  TTransport extends Transport = Transport,
  TChain extends Chain | undefined = Chain | undefined,
  TAccount extends Account | undefined = Account | undefined,
>(
  walletClient: WalletClient<TTransport, TChain, TAccount>,
  params: SignReceiveWithAuthorizationParams
): Promise<SignedEIP3009Authorization> {
  const account = params.account ?? walletClient.account;
  if (!account) {
    throw new Error("signReceiveWithAuthorization requires an account on params or walletClient");
  }

  const resolvedAddress: Address = typeof account === "string" ? account : account.address;
  const from: Address = params.from ?? resolvedAddress;
  const to: Address = params.to ?? FUJI_DEPLOYMENTS.router;
  const validAfter: bigint = params.validAfter ?? 0n;
  const validBefore: bigint = params.validBefore ?? BigInt(Math.floor(Date.now() / 1000) + 300);
  const nonce: Hex = params.nonce ?? generateAuthNonce();

  const signature = await walletClient.signTypedData({
    account,
    domain: getUsdcEip712Domain(params.usdcAddress, params.chainId),
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: "ReceiveWithAuthorization",
    message: {
      from,
      to,
      value: params.value,
      validAfter,
      validBefore,
      nonce,
    },
  });

  const parsed = parseSignature(signature);
  let v = parsed.v !== undefined ? Number(parsed.v) : parsed.yParity + 27;
  if (v === 0 || v === 1) {
    v += 27;
  }
  if (v !== 27 && v !== 28) {
    throw new Error(`Unexpected ECDSA recovery value v=${v}; expected 27 or 28`);
  }

  return {
    from,
    to,
    value: params.value,
    validAfter,
    validBefore,
    nonce,
    signature,
    v,
    r: parsed.r,
    s: parsed.s,
  };
}

export interface VerifyDeliveryAckParams {
  address: Address;
  requestId: Hex;
  responseHash: Hex;
  nodeId: bigint;
  signature: Hex;
  routerAddress?: Address;
  chainId?: number;
}

/**
 * Off-chain EIP-712 verification for a client-signed `DeliveryAck`.
 * Useful for GPU hosts / relayers to validate ack signatures before spending gas on Fuji.
 */
export async function verifyDeliveryAckSignature(
  params: VerifyDeliveryAckParams
): Promise<boolean> {
  return verifyTypedData({
    address: params.address,
    domain: getRouterEip712Domain(params.routerAddress, params.chainId),
    types: DELIVERY_ACK_TYPES,
    primaryType: "DeliveryAck",
    message: {
      requestId: params.requestId,
      responseHash: params.responseHash,
      nodeId: params.nodeId,
    },
    signature: params.signature,
  });
}

export interface VerifyReceiveWithAuthorizationParams {
  from: Address;
  to: Address;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  nonce: Hex;
  signature: Hex;
  usdcAddress?: Address;
  chainId?: number;
}

/**
 * Off-chain EIP-712 verification for a client-signed EIP-3009 `ReceiveWithAuthorization`.
 * Useful for GPU hosts / relayers to validate gasless payment authorizations before calling the router.
 */
export async function verifyReceiveWithAuthorizationSignature(
  params: VerifyReceiveWithAuthorizationParams
): Promise<boolean> {
  return verifyTypedData({
    address: params.from,
    domain: getUsdcEip712Domain(params.usdcAddress, params.chainId),
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: "ReceiveWithAuthorization",
    message: {
      from: params.from,
      to: params.to,
      value: params.value,
      validAfter: params.validAfter,
      validBefore: params.validBefore,
      nonce: params.nonce,
    },
    signature: params.signature,
  });
}
