import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "./Icons";

export type SelectSize = "sm" | "md";

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  size?: SelectSize;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: "h-8.5 pl-3.5 pr-8 text-[13px]",
  md: "h-10 pl-3.5 pr-9 text-sm",
};

export function Select({ size = "md", className = "", children, ...props }: SelectProps) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <select
        className={`w-full cursor-pointer appearance-none rounded-full border border-line bg-surface font-medium text-ink transition-[background-color,border-color,box-shadow] duration-150 hover:border-line-strong hover:bg-surface-soft focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/18 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASSES[size]} ${className}`.trim()}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute right-3 text-ink-muted"
      />
    </span>
  );
}
