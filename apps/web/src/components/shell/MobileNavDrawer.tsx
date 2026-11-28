"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileNavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  networkLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function MobileNavDrawer({
  open,
  onOpenChange,
  title = "SERAC",
  networkLabel = "Avalanche Fuji",
  children,
  footer,
}: MobileNavDrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-[#09090B]/75 backdrop-blur-sm",
            "transition-opacity duration-200",
            "data-[state=open]:opacity-100 data-[state=closed]:opacity-0"
          )}
        />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex w-[min(86vw,320px)] flex-col",
            "border-r border-[#27272A] bg-[#09090B] text-[#FAFAFA] shadow-2xl",
            "focus:outline-none transition-transform duration-200 ease-out",
            "data-[state=open]:translate-x-0 data-[state=closed]:-translate-x-full"
          )}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#27272A] px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E84142]/35 bg-[#E84142]/12 text-[#E84142]">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M1.75 12.75L6.5 3L9.4 8.35L11.2 5.65L14.25 12.75H1.75Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M6.5 3L7.85 12.75"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeOpacity="0.65"
                  />
                </svg>
              </span>
              <div className="min-w-0">
                <DialogPrimitive.Title className="truncate text-sm font-semibold tracking-wide text-[#FAFAFA]">
                  {title}
                </DialogPrimitive.Title>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[#A1A1AA]">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                    aria-hidden="true"
                  />
                  <span className="truncate">{networkLabel}</span>
                </div>
              </div>
            </div>

            <DialogPrimitive.Close
              aria-label="Close navigation menu"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#27272A] bg-[#111114] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#18181B] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>

          {/* Optional Utility Footer */}
          {footer && (
            <div className="border-t border-[#27272A] bg-[#09090B] px-4 py-3.5">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
