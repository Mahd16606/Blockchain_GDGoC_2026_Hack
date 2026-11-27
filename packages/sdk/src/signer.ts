import { keccak256, toBytes, verifyTypedData } from "viem";
import type { Hex, WalletClient } from "viem";
import type { DeliveryAckTypedData } from "./types.js";

export function deliveryAckTypedData(config: DeliveryAckTypedData) {
  return {
    domain: {
      name: "Compute402Router",
      version: "1",
      chainId: config.chainId,
      verifyingContract: config.routerAddress
    },
    types: {
      DeliveryAck: [
        { name: "requestId", type: "uint256" },
        { name: "responseHash", type: "bytes32" }
      ]
    },
    primaryType: "DeliveryAck" as const,
    message: { requestId: config.requestId, responseHash: config.responseHash }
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

export async function verifyDeliveryAck(config: DeliveryAckTypedData, signature: Hex, expectedSigner: `0x${string}`): Promise<boolean> {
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
  return keccak256(toBytes(text));
}
