import type { InputHTMLAttributes } from "react";

export type TextInputSize = "sm" | "md";

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: TextInputSize;
}

const SIZE_CLASSES: Record<TextInputSize, string> = {
  sm: "h-8.5 px-3 text-[13px]",
  md: "h-10 px-3.5 text-sm",
};

export function TextInput({ size = "md", className = "", ...props }: TextInputProps) {
  return (
    <input
      className={`rounded-sm border border-line bg-surface-soft text-ink placeholder:text-ink-muted transition-[background-color,border-color,box-shadow] duration-150 hover:border-line-strong focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/18 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    />
  );
}
