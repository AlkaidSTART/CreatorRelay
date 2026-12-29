import type { ReactNode } from "react";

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

const TONE_PILL: Record<StatusTone, string> = {
  ok: "bg-ok-container/85 text-ok",
  warn: "bg-warn-container/90 text-warn",
  err: "bg-err-container/90 text-err",
  muted: "bg-surface-high/85 text-ink-secondary",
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
  const isPill = variant === "pill" && showDot;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${
        isPill
          ? `rounded-full px-2.5 py-0.5 ${TONE_PILL[tone]}`
          : TONE_TEXT[tone]
      } ${className}`.trim()}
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
