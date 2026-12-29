import type { ButtonHTMLAttributes } from "react";
import { ShadcnButton } from "./ui/button";

export type ButtonVariant = "primary" | "tonal" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "md",
  type = "button",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <ShadcnButton type={type} variant={variant} size={size} className={className} {...props}>
      {children}
    </ShadcnButton>
  );
}
