"use client";

import * as React from "react";
import { Plus, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useCompute402 } from "@/context/Compute402Context";
import { formatAvax } from "@/lib/format";
import { cn } from "@/lib/utils";

const GPU_MODELS = ["RTX 4060", "RTX 4070", "RTX 4090", "NVIDIA A100"] as const;
const REQUIRED_BOND_AVAX = 0.2;

export function RegisterNodeDialog() {
  const { nodes, wallet, loading, registerNode } = useCompute402();

  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("GIKI-RTX4070-Hostel9");
  const [location, setLocation] = React.useState("Topi, PK");
  const [gpuModel, setGpuModel] = React.useState<string>("RTX 4070");
  const [hourlyRateText, setHourlyRateText] = React.useState("0.35");
  const [priceText, setPriceText] = React.useState("0.002");
  const [formError, setFormError] = React.useState<string | null>(null);

  const hasInsufficientAvax = wallet.avaxBalance < 0.05;
  const parsedHourlyRate = Number.parseFloat(hourlyRateText);
  const isHourlyValid = Number.isFinite(parsedHourlyRate) && parsedHourlyRate >= 0.04;
  const parsedPrice = Number.parseFloat(priceText);
  const isPriceValid = Number.isFinite(parsedPrice) && parsedPrice > 0;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setFormError(null);
      const alreadyExists = nodes.some(
        (n) => n.name.toLowerCase() === name.trim().toLowerCase()
      );
      if (alreadyExists) {
        setName(`GIKI-RTX4070-Node${nodes.length + 1}`);
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedLocation = location.trim();

    if (!trimmedName) {
      setFormError("Enter a GPU node name.");
      return;
    }
    if (!trimmedLocation) {
      setFormError("Enter a node location.");
      return;
    }
    if (!isHourlyValid) {
      setFormError("Enter a valid hourly lease rate (>= $0.04/hr).");
      return;
    }
    if (!isPriceValid) {
      setFormError("Enter a valid prompt price greater than $0.");
      return;
    }
    if (hasInsufficientAvax) {
      setFormError("Insufficient AVAX balance");
      return;
    }

    const ok = await registerNode({
      name: trimmedName,
      location: trimmedLocation,
      gpuModel,
      hourlyRateUsdc: parsedHourlyRate,
      pricePerPromptUsdc: parsedPrice,
    });
    if (ok) {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="primary" size="sm" className="h-9 rounded-xl px-3.5">
          <Plus className="h-3.5 w-3.5" />
          <span>Register GPU ({REQUIRED_BOND_AVAX} AVAX)</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-md rounded-2xl border-[#27272A] bg-[#111114] p-6">
        <DialogHeader>
          <DialogTitle>Register GPU &amp; Lock Bond</DialogTitle>
          <DialogDescription>
            Earn 70% from hourly GPU leases + x402 prompts
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Node Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="GIKI-RTX4070-Hostel9"
                className="h-10 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 text-xs text-[#FAFAFA] placeholder:text-[#71717A] transition-colors focus:border-[#3F3F46] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Location
              </span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Topi, PK"
                className="h-10 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 text-xs text-[#FAFAFA] placeholder:text-[#71717A] transition-colors focus:border-[#3F3F46] focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#A1A1AA]">
              GPU Model
            </span>
            <div className="grid grid-cols-2 gap-2">
              {GPU_MODELS.map((model) => {
                const selected = gpuModel === model;
                return (
                  <button
                    key={model}
                    type="button"
                    onClick={() => setGpuModel(model)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-medium transition-all duration-150 cursor-pointer",
                      selected
                        ? "border-[#E84142]/70 bg-[#E84142]/12 text-[#FAFAFA]"
                        : "border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]"
                    )}
                  >
                    {model}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dual-Yield Rates: Hourly Lease ($/hr) + x402 Prompt ($/prompt) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#10B981]">
                Hourly Lease Rate ($/hr)
              </span>
              <div className="flex h-10 items-center rounded-xl border border-[#10B981]/35 bg-[#09090B] px-3 transition-colors focus-within:border-[#10B981]">
                <span className="font-mono text-xs text-[#A1A1AA]">$</span>
                <input
                  type="number"
                  step="0.05"
                  min="0.04"
                  value={hourlyRateText}
                  onChange={(e) => setHourlyRateText(e.target.value)}
                  className="flex-1 bg-transparent px-1.5 font-mono text-xs text-[#FAFAFA] tabular focus:outline-none"
                />
                <span className="font-mono text-[10px] text-[#A1A1AA]">/hr</span>
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">
                x402 Prompt Price
              </span>
              <div className="flex h-10 items-center rounded-xl border border-[#27272A] bg-[#09090B] px-3 transition-colors focus-within:border-[#3F3F46]">
                <span className="font-mono text-xs text-[#A1A1AA]">$</span>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value)}
                  className="flex-1 bg-transparent px-1.5 font-mono text-xs text-[#FAFAFA] tabular focus:outline-none"
                />
                <span className="font-mono text-[10px] text-[#A1A1AA]">USDC</span>
              </div>
            </label>
          </div>

          <div className="space-y-2 rounded-xl border border-[#27272A] bg-[#09090B] p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">Fuji Demo Bond</span>
              <span className="font-mono font-semibold text-[#FAFAFA] tabular">
                0.20 AVAX (Min on-chain)
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">Available Balance</span>
              <span
                className={cn(
                  "font-mono font-medium tabular",
                  hasInsufficientAvax ? "text-[#F43F5E]" : "text-[#10B981]"
                )}
              >
                {formatAvax(wallet.avaxBalance, 3)}
              </span>
            </div>

            {hasInsufficientAvax && (
              <div className="flex items-center gap-1.5 pt-0.5 text-[11px] font-medium text-[#F43F5E]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>Insufficient AVAX balance</span>
              </div>
            )}

            <p className="border-t border-[#27272A] pt-2 text-[11px] text-[#A1A1AA]">
              Slashed 50% automatically after 3 missed lease or prompt heartbeats
            </p>
          </div>

          {formError && !hasInsufficientAvax && (
            <p className="text-xs font-medium text-[#F43F5E]">{formError}</p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading.registerNode}
            disabled={
              hasInsufficientAvax ||
              !name.trim() ||
              !location.trim() ||
              !isHourlyValid ||
              !isPriceValid
            }
            className="h-11 w-full rounded-xl font-medium"
          >
            {loading.registerNode
              ? "Locking on Fuji..."
              : "Lock Bond & List Dual-Yield GPU"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
