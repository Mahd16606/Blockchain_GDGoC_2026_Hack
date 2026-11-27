const DEFAULT_EXPLORER_URL = "https://testnet.snowtrace.io";

export function formatUsdc(amount: number, decimals = 2): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safeAmount);
}

export function formatAvax(amount: number, decimals = 2): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return `${safeAmount.toFixed(decimals)} AVAX`;
}

export function shortenAddress(addr: string): string {
  if (!addr || addr.length <= 12) return addr;
  return `${addr.slice(0, 5)}...${addr.slice(-4)}`;
}

export function shortenHash(hash: string): string {
  if (!hash || hash.length <= 16) return hash;
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

export function getSnowtraceTxUrl(txHash: string): string {
  const base = (
    process.env.NEXT_PUBLIC_EXPLORER_URL || DEFAULT_EXPLORER_URL
  ).replace(/\/+$/, "");
  return `${base}/tx/${txHash}`;
}

export function generateMockTxHash(): string {
  const bytes = new Uint8Array(32);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `0x${hex}`;
}
