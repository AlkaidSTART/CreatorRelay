import { useEffect, useState } from "react";
import { Button } from "../../../components/Button";
import { StatusText } from "../../../components/StatusText";
import { TextInput } from "../../../components/TextInput";
import { ExtensionConfirmBox } from "../../../features/creator-center/ExtensionConfirmBox";
import {
  EXTENSION_NOTE_ID_RE,
  EXTENSION_OPERATIONS,
  type ExtensionBridgeStatus,
  type PendingExtensionRequest,
  confirmExtensionRequest,
  extensionOperationLabel,
  extensionOutcomeLabel,
  extensionOutcomeTone,
  previewExtensionRequest,
} from "../../../features/creator-center/extensionBridgeClient";
import type { PublishTask } from "../../../types/operations";

interface ExtensionTaskModalProps {
  task: PublishTask | null;
  status?: ExtensionBridgeStatus;
  onClose: () => void;
  onRefresh: () => void;
  onOpenPlatforms: () => void;
}

export function ExtensionTaskModal({
  task,
  status,
  onClose,
  onRefresh,
  onOpenPlatforms,
}: ExtensionTaskModalProps) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingExtensionRequest>();

  useEffect(() => {
    setNote(task?.externalId ?? "");
    setError("");
    setPending(undefined);
    setBusy(false);
  }, [task?.id, task?.externalId]);

  if (!task) return null;

  const ops = status?.operations;
  const accountMatched = Boolean(ops && ops.accountId === task.accountId);
  const extTask = accountMatched ? ops?.tasks.find((item) => item.id === task.id) : undefined;
  const noteId = extTask?.noteId || task.externalId || note.trim();
  const canFill = Boolean(extTask && !extTask.noteId);
  const canReconcile = Boolean(extTask && EXTENSION_NOTE_ID_RE.test(noteId));
  const recentForTask = accountMatched
    ? (ops?.recent.filter((item) => item.taskId === task.id).slice(0, 4) ?? [])
    : [];

  async function handlePreview(operation: "fill" | "reconcile") {
    if (!ops || !extTask) return;
    setBusy(true);
    setError("");
    const args = {
      target: ops.target,
      accountId: ops.accountId,
      operation,
      taskId: extTask.id,
      version: extTask.version,
      ...(operation === "reconcile" ? { noteId } : {}),
    };
    const description =
      EXTENSION_OPERATIONS[operation] +
      " · 任务 " +
      extTask.id +
      " · " +
      extTask.title +
      " · 版本 " +
      extTask.version.slice(0, 10) +
      (operation === "reconcile" ? " · 作品 " + noteId : "");
    try {
      setPending(await previewExtensionRequest(args, description));
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      await confirmExtensionRequest(pending);
      setPending(undefined);
      onRefresh();
    } catch (cause) {
      setError(String(cause));
      setPending(undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/32 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="m3-dialog w-full max-w-lg space-y-4 p-6">
        <div>
          <h2 className="text-md font-medium text-ink">浏览器扩展填稿与核对</h2>
          <p className="mt-1 text-xs text-ink-muted">
            {task.title} · {task.platformName} · {task.accountAlias}
            {extTask ? ` · 版本 ${extTask.version.slice(0, 8)}` : ""}
          </p>
        </div>

        {!accountMatched ? (
          <div className="space-y-3 rounded-md border border-line bg-surface-soft/40 p-4 text-xs text-ink-secondary">
            <p className="leading-5">
              {!status
                ? "正在检测浏览器扩展状态（需在桌面端使用）..."
                : !status.paired
                  ? "浏览器插件尚未配对，无法发起填稿或核对。"
                  : !status.online
                    ? "浏览器插件当前离线，请打开浏览器扩展后重试。"
                    : ops && ops.accountId !== task.accountId
                      ? `当前扩展绑定的是「${ops.alias}」，与本任务账号「${task.accountAlias}」不一致，请在平台账号页切换绑定。`
                      : "请在 5 分钟内验证测试页并在扩展中重新识别、确认当前小红书账号。"}
            </p>
            <Button variant="secondary" size="sm" onClick={onOpenPlatforms}>
              前往平台账号管理插件
            </Button>
          </div>
        ) : !extTask ? (
          <p className="rounded-md border border-line bg-surface-soft/40 p-4 text-xs text-ink-secondary">
            当前任务不在待人工执行的扩展队列中，请刷新任务列表后重试。
          </p>
        ) : pending ? (
          <ExtensionConfirmBox
            pending={pending}
            busy={busy}
            onConfirm={() => void handleConfirm()}
            onCancel={() => setPending(undefined)}
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-2 rounded-md border border-line p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-ink">一键填稿</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    先在平台页上传素材，等标题和正文输入框出现后再请求填稿；不上传素材、不自动提交。
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!canFill || busy}
                  onClick={() => void handlePreview("fill")}
                >
                  一键填稿
                </Button>
              </div>
              {extTask.noteId && (
                <p className="text-xs text-ink-muted">
                  该任务已关联作品 ID（{extTask.noteId}），无需重复填稿。
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-md border border-line p-3.5">
              <p className="text-sm font-medium text-ink">核对发布状态</p>
              <div className="flex flex-wrap items-center gap-2">
                <TextInput
                  size="sm"
                  aria-label="小红书作品 ID"
                  placeholder="平台作品 ID（24 位十六进制）"
                  value={noteId}
                  disabled={Boolean(extTask.noteId || task.externalId)}
                  onChange={(event) => setNote(event.target.value)}
                  className="min-w-0 flex-1"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canReconcile || busy}
                  onClick={() => void handlePreview("reconcile")}
                >
                  核对发布状态
                </Button>
              </div>
            </div>
          </div>
        )}

        {recentForTask.length > 0 && (
          <div className="space-y-1.5 border-t border-line pt-3">
            <p className="text-xs font-medium text-ink-muted">本任务近期回传</p>
            {recentForTask.map((item) => (
              <div
                key={item.request}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary"
              >
                <span>
                  {extensionOperationLabel(item.operation)} · {item.request.slice(0, 8)}
                </span>
                <StatusText tone={extensionOutcomeTone(item.outcome)} variant="plain">
                  {extensionOutcomeLabel(item.outcome)}
                </StatusText>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-err">
            {error}
          </p>
        )}

        <div className="flex justify-end pt-1">
          <Button variant="secondary" size="sm" onClick={onClose}>
            关闭
          </Button>
        </div>
      </div>
    </div>
  );
}
