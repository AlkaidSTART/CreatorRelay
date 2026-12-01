import type { InputHTMLAttributes } from "react";

export type TextInputSize = "sm" | "md";

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: TextInputSize;
}

const SIZE_CLASSES: Record<TextInputSize, string> = {
  sm: "h-7 px-2",
  md: "h-8 px-3",
};

export function TextInput({ size = "md", className = "", ...props }: TextInputProps) {
  return (
    <input
      className={`rounded-sm border border-line-strong bg-surface text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    />
  );
}
