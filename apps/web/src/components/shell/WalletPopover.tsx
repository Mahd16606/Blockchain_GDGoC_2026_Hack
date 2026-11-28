"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  Copy,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useCompute402 } from "@/context/Compute402Context";
import { formatAvax, formatUsdc, shortenAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

export function WalletPopover() {
  const {
    wallet,
    loading,
    isMockMode,
    toggleDemoSession,
    toggleConnectWallet,
    resetDemo,
  } = useCompute402();

  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const isActive = wallet.isDemoSession || wallet.isConnected;
  const statusDotClass = wallet.isDemoSession
    ? "bg-[#10B981]"
    : wallet.isConnected
      ? "bg-[#10B981]"
      : "bg-[#F59E0B]";

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopied(true);
      toast.success("Address copied", {
        description: shortenAddress(wallet.address),
      });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.info("Wallet address", { description: wallet.address });
    }
  };

  const handleReset = async () => {
    await resetDemo();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#27272A] bg-[#111114] px-3 py-1.5 text-xs transition-all duration-150 hover:border-[#3F3F46] hover:bg-[#18181B] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 cursor-pointer sm:gap-2.5 sm:px-3.5"
          aria-label="Open wallet details"
        >
          <span
            className={cn("h-2 w-2 rounded-full shrink-0", statusDotClass)}
            aria-hidden="true"
          />
          <span className="font-semibold text-[#FAFAFA] tabular">
            {formatUsdc(wallet.usdcBalance, 2)}
          </span>
          <span className="hidden sm:inline text-[#27272A]" aria-hidden="true">
            |
          </span>
          <span className="hidden sm:inline font-mono text-[11px] text-[#A1A1AA] tabular">
            {isActive ? shortenAddress(wallet.address) : "Disconnected"}
          </span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-[#71717A] transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={10} className="w-80 p-4 space-y-4">
        {/* Header Row: Network Pill + Copy Address */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#27272A] bg-[#18181B] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA]">
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#10B981]"
              aria-hidden="true"
            />
            <span>Avalanche Fuji</span>
          </div>

          <button
            type="button"
            onClick={handleCopyAddress}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA] cursor-pointer"
            title="Copy full address"
          >
            <span className="tabular">{shortenAddress(wallet.address)}</span>
            {copied ? (
              <Check className="h-3 w-3 text-[#10B981]" />
            ) : (
              <Copy className="h-3 w-3 text-[#71717A]" />
            )}
          </button>
        </div>

        {/* Balance Card */}
        <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3.5 space-y-3">
          <div>
            <span className="text-[11px] font-medium text-[#A1A1AA]">
              Available Balance
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tracking-tight text-[#FAFAFA] tabular">
                {formatUsdc(wallet.usdcBalance, 2)}
              </span>
              <span className="text-xs font-medium text-[#A1A1AA]">USDC</span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#27272A] pt-2.5 text-xs">
            <span className="font-mono text-[#A1A1AA] tabular">
              {formatAvax(wallet.avaxBalance, 2)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#10B981] tabular">
              +{formatUsdc(wallet.claimableDividendsUsdc, 4)} claimable
            </span>
          </div>
        </div>

        {/* Demo Agent Session Toggle */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#09090B]/60 px-3.5 py-2.5">
          <div>
            <p className="text-xs font-medium text-[#FAFAFA]">
              Demo Agent Session
            </p>
            <p className="text-[11px] text-[#A1A1AA]">
              Instant 1-click signing
            </p>
          </div>
          <Switch
            checked={wallet.isDemoSession}
            onCheckedChange={toggleDemoSession}
            aria-label="Toggle Demo Agent Session"
          />
        </div>

        {/* Wallet Connect Action */}
        <Button
          variant={
            !wallet.isDemoSession && !wallet.isConnected
              ? "primary"
              : "secondary"
          }
          size="md"
          className="w-full"
          disabled={wallet.isDemoSession}
          onClick={() => void toggleConnectWallet()}
        >
          <Wallet className="h-4 w-4" />
          {wallet.isDemoSession
            ? "Wallet Connected"
            : wallet.isConnected
              ? "Wallet Connected"
              : "Connect MetaMask / Core"}
        </Button>

        {/* Footer Reset + Subtle Mode Indicator */}
        <div className="space-y-2 border-t border-[#27272A] pt-3">
          <button
            type="button"
            disabled={loading.reset}
            onClick={handleReset}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-[#A1A1AA] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA] disabled:opacity-45 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo State</span>
          </button>

          <div className="flex items-center justify-center gap-1.5 font-mono text-[10px]">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isMockMode ? "bg-[#F59E0B]" : "bg-[#10B981]"
              )}
              aria-hidden="true"
            />
            <span className={isMockMode ? "text-[#F59E0B]" : "text-[#10B981]"}>
              {isMockMode ? "Mode: Mock Simulator" : "Mode: Live Fuji"}
            </span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
