import type { SelectHTMLAttributes } from "react";

export type SelectSize = "sm" | "md";

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  size?: SelectSize;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: "h-7 px-2",
  md: "h-8 px-3",
};

export function Select({ size = "md", className = "", children, ...props }: SelectProps) {
  return (
    <select
      className={`cursor-pointer rounded-sm border border-line-strong bg-surface text-sm text-ink focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    >
      {children}
    </select>
  );
}
