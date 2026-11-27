import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tracking-tight transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        healthy: "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30",
        escrow: "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/30",
        danger: "bg-[#F43F5E]/10 text-[#F43F5E] border-[#F43F5E]/30",
        neutral: "bg-[#18181B] text-[#A1A1AA] border-[#27272A]",
        brand: "bg-[#E84142]/12 text-[#E84142] border-[#E84142]/35",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

const dotColorMap: Record<
  NonNullable<VariantProps<typeof badgeVariants>["variant"]>,
  string
> = {
  healthy: "bg-[#10B981]",
  escrow: "bg-[#F59E0B]",
  danger: "bg-[#F43F5E]",
  neutral: "bg-[#71717A]",
  brand: "bg-[#E84142]",
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

function Badge({
  className,
  variant = "neutral",
  dot = false,
  children,
  ...props
}: BadgeProps) {
  const resolvedVariant = variant ?? "neutral";
  return (
    <span
      className={cn(badgeVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full shrink-0",
            dotColorMap[resolvedVariant]
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
