import { useEffect } from "react";
import type { McpAuthorizationPreview } from "../../../types/mcp";
import { Button } from "../../../components/Button";
import { X } from "../../../components/Icons";
import { StatusText } from "../../../components/StatusText";
import { PERMISSION_META } from "./AssistantMessageStream";

function pretty(value: unknown) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

interface ToolAuthorizationModalProps {
  preview: McpAuthorizationPreview;
  busyAction: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ToolAuthorizationModal({
  preview,
  busyAction,
  onClose,
  onConfirm,
}: ToolAuthorizationModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const perm = PERMISSION_META[preview.permission];

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tool-auth-title"
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden border border-line-strong bg-surface p-6 shadow-overlay"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h2 id="tool-auth-title" className="truncate text-md font-medium text-ink">
              {preview.title}
            </h2>
            <StatusText tone={perm.tone}>{perm.label}</StatusText>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
            aria-label="关闭预览"
          >
            <X size={15} />
          </button>
        </div>

        <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto">
          <div className="divide-y divide-line border-y border-line text-xs">
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">工具名称</span>
              <span className="font-mono text-ink">{preview.toolName}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">执行目标</span>
              <span className="text-ink">{preview.targetSummary}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">内容形态</span>
              <span className="text-ink">{preview.contentKind ?? "不适用"}</span>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <span className="shrink-0 text-ink-muted">脱敏参数</span>
              <span className="break-words font-mono text-ink-secondary">
                {preview.parameterSummary || "无参数"}
              </span>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-ink-secondary">预期副作用</span>
            <ul className="mt-2 space-y-1 text-xs text-ink-secondary">
              {preview.effects.map((effect) => (
                <li key={effect}>· {effect}</li>
              ))}
            </ul>
          </div>

          <details open>
            <summary className="cursor-pointer text-xs font-medium text-ink">
              最终目标与内容预览
            </summary>
            <pre className="mt-2 max-h-56 overflow-auto border border-line bg-canvas p-3 font-mono text-xs whitespace-pre-wrap text-ink-secondary">
              {pretty(preview.details)}
            </pre>
          </details>

          {preview.fieldErrors.length > 0 && (
            <div className="space-y-1 text-xs text-err">
              <p className="font-medium">载荷校验未通过，执行按钮已禁用：</p>
              {preview.fieldErrors.map((error) => (
                <p key={`${error.path}-${error.message}`}>
                  · {error.path || "root"}：{error.message}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <span className="text-xs text-ink-muted">
            {preview.requiresConfirmation
              ? "确认令牌 10 分钟内有效且仅可使用一次。"
              : "本次操作不需要二次确认，但会记录审计。"}
          </span>
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" size="md" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={onConfirm}
              disabled={preview.fieldErrors.length > 0 || Boolean(busyAction)}
            >
              确认并执行
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
