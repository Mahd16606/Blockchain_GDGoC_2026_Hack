import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84142]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B] disabled:pointer-events-none disabled:opacity-45 disabled:active:scale-100 cursor-pointer select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-[#E84142] text-white border border-[#E84142] hover:bg-[#D63334] hover:border-[#D63334] active:bg-[#C12B2C]",
        secondary:
          "bg-[#18181B] text-[#FAFAFA] border border-[#27272A] hover:bg-[#222226] hover:border-[#3F3F46]",
        ghost:
          "bg-transparent text-[#A1A1AA] border border-transparent hover:bg-[#18181B] hover:text-[#FAFAFA]",
        danger:
          "bg-[#F43F5E]/15 text-[#F43F5E] border border-[#F43F5E]/35 hover:bg-[#F43F5E]/25 hover:border-[#F43F5E]/60",
        outline:
          "bg-transparent text-[#FAFAFA] border border-[#27272A] hover:bg-[#18181B] hover:border-[#3F3F46]",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
        icon: "h-10 w-10 p-0",
      },
      shape: {
        default: "rounded-xl",
        pill: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
      shape: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      shape,
      asChild = false,
      loading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={cn(buttonVariants({ variant, size, shape, className }))}
          aria-disabled={disabled || loading || undefined}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, shape, className }))}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
