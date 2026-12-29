import { Button } from "../../components/Button";
import type { PendingExtensionRequest } from "./extensionBridgeClient";

export function ExtensionConfirmBox({
  pending,
  busy,
  onConfirm,
  onCancel,
}: {
  pending: PendingExtensionRequest;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-2.5 rounded-md border border-accent/30 bg-surface-soft/50 p-3 text-xs text-ink-secondary">
      <p className="font-medium text-ink">{pending.description}</p>
      {pending.preview.effects.map((effect) => (
        <p key={effect} className="leading-5">
          {effect}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button variant="primary" size="sm" disabled={busy} onClick={onConfirm}>
          确认本次请求
        </Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
          取消
        </Button>
      </div>
    </div>
  );
}
