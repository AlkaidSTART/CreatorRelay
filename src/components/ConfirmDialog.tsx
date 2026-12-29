import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Button } from "./Button";
import { AlertTriangle, Info } from "./Icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

export type ConfirmDialogTone = "default" | "warn" | "danger";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const TONE_BADGE_CLASSES: Record<ConfirmDialogTone, string> = {
  default: "bg-secondary-container text-on-secondary-container",
  warn: "bg-warn-container text-warn",
  danger: "bg-err-container text-err",
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认",
  cancelLabel = "取消",
  tone = "default",
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const Icon = tone === "default" ? Info : AlertTriangle;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <DialogContent className="max-w-md" hideClose>
        <DialogHeader className="flex-row items-start gap-3 space-y-0">
          <span
            className={cn(
              "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full",
              TONE_BADGE_CLASSES[tone],
            )}
          >
            <Icon size={17} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 space-y-1.5">
            <DialogTitle className="text-[16px] leading-snug font-semibold">{title}</DialogTitle>
            <DialogDescription className="text-[13.5px] leading-relaxed text-ink-secondary">
              {description}
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogFooter className="mt-5">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={confirmDisabled}
            className={
              tone === "danger"
                ? "!bg-err !text-white hover:!bg-err/90"
                : undefined
            }
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
