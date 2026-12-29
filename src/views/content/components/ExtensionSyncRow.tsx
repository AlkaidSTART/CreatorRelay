import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../../components/Button";
import { StatusText } from "../../../components/StatusText";
import { ExtensionConfirmBox } from "../../../features/creator-center/ExtensionConfirmBox";
import {
  type PendingExtensionRequest,
  confirmExtensionRequest,
  extensionOutcomeLabel,
  extensionOutcomeTone,
  previewExtensionRequest,
  useExtensionBridge,
} from "../../../features/creator-center/extensionBridgeClient";

export function ExtensionSyncRow({ hasXhsAccount }: { hasXhsAccount: boolean }) {
  const navigate = useNavigate();
  const { status, refresh } = useExtensionBridge(3000);
  const [page, setPage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingExtensionRequest>();

  const ops = status?.operations;
  if (!hasXhsAccount && !ops) return null;

  const targetPage = page || String(ops?.page ?? 1);
  const recentSyncs = ops?.recent.filter((item) => item.operation === "sync").slice(0, 3) ?? [];

  async function handlePreview() {
    if (!ops) return;
    setBusy(true);
    setError("");
    const parsedPage = Number(targetPage);
    try {
      setPending(
        await previewExtensionRequest(
          {
            target: ops.target,
            accountId: ops.accountId,
            operation: "sync",
            page: parsedPage,
          },
          `同步笔记 · ${ops.alias} · 第 ${parsedPage} 页`,
        ),
      );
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
      setPage("");
      setPending(undefined);
      await refresh();
    } catch (cause) {
      setError(String(cause));
      setPending(undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2.5 border-t border-line/60 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-medium text-ink">小红书浏览器扩展同步</span>
          <span className="text-xs text-ink-muted">
            {ops
              ? `已绑定「${ops.alias}」· 仅读取当前可见笔记管理页`
              : !status
                ? "检测扩展连接中..."
                : !status.paired
                  ? "未配对浏览器插件"
                  : !status.online
                    ? "浏览器插件离线"
                    : "需在 5 分钟内验证测试页并在扩展重新识别账号"}
          </span>
        </div>

        {ops ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
              笔记管理页码
              <input
                className="w-16 rounded border border-line bg-surface px-2 py-1 text-xs text-ink"
                type="number"
                min={1}
                max={10000}
                value={page}
                placeholder={String(ops.page)}
                onChange={(event) => setPage(event.target.value)}
              />
            </label>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handlePreview()}
            >
              预览同步第 {targetPage} 页
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => navigate("/platforms")}>
            管理插件连接
          </Button>
        )}
      </div>

      {pending && (
        <ExtensionConfirmBox
          pending={pending}
          busy={busy}
          onConfirm={() => void handleConfirm()}
          onCancel={() => setPending(undefined)}
        />
      )}

      {recentSyncs.length > 0 && (
        <div className="space-y-1 text-xs text-ink-secondary">
          {recentSyncs.map((item) => (
            <div key={item.request} className="flex flex-wrap items-center gap-2">
              <StatusText tone={extensionOutcomeTone(item.outcome)} variant="plain">
                {extensionOutcomeLabel(item.outcome)}
              </StatusText>
              <span>
                同步笔记 · {item.request.slice(0, 8)} · 第 {item.page} 页
                {item.nextPage ? ` · 续传第 ${item.nextPage} 页` : ""}
              </span>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-err">
          {error}
        </p>
      )}
    </div>
  );
}
