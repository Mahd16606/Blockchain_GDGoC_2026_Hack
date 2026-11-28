import {
  bytesToHex,
  keccak256,
  toBytes,
  verifyTypedData,
  type Address,
  type Hex,
  type WalletClient
} from "viem";
import { FUJI_DEPLOYMENTS } from "./abi.js";
import type { DeliveryAckTypedData } from "./types.js";

/**
 * EIP-712 typed-data structure matching `Compute402Router.DELIVERY_ACK_TYPEHASH`
 * (`DeliveryAck(bytes32 requestId,bytes32 responseHash,uint256 nodeId)`).
 */
export const DELIVERY_ACK_TYPES = {
  DeliveryAck: [
    { name: "requestId", type: "bytes32" },
    { name: "responseHash", type: "bytes32" },
    { name: "nodeId", type: "uint256" }
  ]
} as const;

export function getRouterEip712Domain(
  routerAddress: Address = FUJI_DEPLOYMENTS.router,
  chainId: number = FUJI_DEPLOYMENTS.chainId
) {
  return {
    name: "Compute402Router",
    version: "1",
    chainId,
    verifyingContract: routerAddress
  } as const;
}

export function randomBytes32(): Hex {
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    return bytesToHex(bytes);
  }
  return keccak256(toBytes(`${Date.now()}-${Math.random()}-${performance.now()}`));
}

export function generateRequestId(seed?: string): Hex {
  if (seed) {
    return keccak256(toBytes(`${seed}:${Date.now()}:${Math.random()}`));
  }
  return randomBytes32();
}

export function deliveryAckTypedData(config: DeliveryAckTypedData) {
  return {
    domain: getRouterEip712Domain(config.routerAddress, config.chainId),
    types: DELIVERY_ACK_TYPES,
    primaryType: "DeliveryAck" as const,
    message: {
      requestId: config.requestId,
      responseHash: config.responseHash,
      nodeId: BigInt(config.nodeId)
    }
  };
}

export async function signDeliveryAck(walletClient: WalletClient, config: DeliveryAckTypedData): Promise<Hex> {
  if (!walletClient.account) throw new Error("Wallet client requires an account");
  const typed = deliveryAckTypedData(config);
  return walletClient.signTypedData({
    account: walletClient.account,
    domain: typed.domain,
    types: typed.types,
    primaryType: typed.primaryType,
    message: typed.message
  });
}

export async function verifyDeliveryAck(
  config: DeliveryAckTypedData,
  signature: Hex,
  expectedSigner: Address
): Promise<boolean> {
  const typed = deliveryAckTypedData(config);
  return verifyTypedData({
    address: expectedSigner,
    domain: typed.domain,
    types: typed.types,
    primaryType: typed.primaryType,
    message: typed.message,
    signature
  });
}

export function computePayloadHash(text: string): Hex {
  const normalized = text.trim().length > 0 ? text : "Compute402-empty-payload";
  return keccak256(toBytes(normalized));
}

