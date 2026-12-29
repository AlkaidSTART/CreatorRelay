import type { ReactNode } from "react";
import { Badge } from "./ui/badge";

export type StatusTone = "ok" | "warn" | "err" | "muted";

export interface StatusTextProps {
  tone: StatusTone;
  children: ReactNode;
  showDot?: boolean;
  variant?: "pill" | "plain";
  className?: string;
}

const TONE_TEXT: Record<StatusTone, string> = {
  ok: "text-ok",
  warn: "text-warn",
  err: "text-err",
  muted: "text-ink-secondary",
};

const TONE_DOT: Record<StatusTone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  err: "bg-err",
  muted: "bg-ink-faint",
};

export function StatusText({
  tone,
  children,
  showDot = true,
  variant = "pill",
  className = "",
}: StatusTextProps) {
  if (variant === "pill" && showDot) {
    return (
      <Badge variant={tone} className={className}>
        <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[tone]}`} />
        <span>{children}</span>
      </Badge>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${TONE_TEXT[tone]} ${className}`.trim()}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[tone]}`}
        />
      )}
      <span>{children}</span>
    </span>
  );
}
