import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type Address,
  type EIP1193Provider,
  type WalletClient,
} from "viem";
import { avalancheFuji } from "viem/chains";
import { fujiConfig } from "@/lib/config";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

export const publicClient = createPublicClient({
  chain: avalancheFuji,
  transport: http(fujiConfig.rpcUrl),
});

export function getInjectedProvider(): EIP1193Provider | null {
  if (typeof window === "undefined") return null;
  return window.ethereum ?? null;
}

export async function ensureFujiNetwork(
  provider: EIP1193Provider
): Promise<void> {
  const currentChainId = (await provider.request({
    method: "eth_chainId",
  })) as string;

  if (currentChainId?.toLowerCase() === fujiConfig.chainIdHex) {
    return;
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: fujiConfig.chainIdHex }],
    });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? Number((error as { code?: number }).code)
        : 0;

    if (code === 4902) {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: fujiConfig.chainIdHex,
            chainName: "Avalanche Fuji C-Chain",
            nativeCurrency: {
              name: "Avalanche",
              symbol: "AVAX",
              decimals: 18,
            },
            rpcUrls: [fujiConfig.rpcUrl],
            blockExplorerUrls: [fujiConfig.explorerUrl],
          },
        ],
      });
      return;
    }

    throw error;
  }
}

export async function connectFujiWallet(): Promise<Address> {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Error("Install MetaMask or Core Wallet");
  }

  const accounts = (await provider.request({
    method: "eth_requestAccounts",
  })) as Address[];

  const address = accounts?.[0];
  if (!address) {
    throw new Error("No wallet account selected");
  }

  await ensureFujiNetwork(provider);
  return address;
}

export async function getBrowserWalletClient(
  account: Address
): Promise<WalletClient> {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Error("Install MetaMask or Core Wallet");
  }
  await ensureFujiNetwork(provider);

  return createWalletClient({
    account,
    chain: avalancheFuji,
    transport: custom(provider),
  });
}
