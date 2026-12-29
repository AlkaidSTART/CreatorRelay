import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-[background-color,color,border-color,box-shadow,transform,filter] duration-150 active:scale-[0.975] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary: "cr-btn-primary hover:brightness-[1.03]",
        default: "cr-btn-primary hover:brightness-[1.03]",
        tonal:
          "bg-secondary text-secondary-foreground hover:bg-hover/90 hover:text-ink",
        secondary:
          "border border-border bg-card text-foreground shadow-elevation-1 hover:bg-surface-soft hover:border-input",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-surface-soft hover:border-input",
        ghost: "text-ink-secondary hover:bg-hover/75 hover:text-ink",
        destructive:
          "bg-destructive text-destructive-foreground shadow-elevation-1 hover:brightness-95",
      },
      size: {
        sm: "h-8 px-3.5 text-[13px]",
        md: "h-9 px-4 text-sm",
        lg: "h-10 px-5 text-sm",
        icon: "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

export interface ShadcnButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const ShadcnButton = React.forwardRef<HTMLButtonElement, ShadcnButtonProps>(
  ({ className, variant, size, asChild = false, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
ShadcnButton.displayName = "ShadcnButton";

export { ShadcnButton, buttonVariants };
