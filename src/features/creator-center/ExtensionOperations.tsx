import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import type { McpAuthorizationPreview, McpCallResult } from "../../types/mcp";

export interface Operations {
  accountId: string;
  alias: string;
  target: string;
  page: number;
  tasks: { id: string; version: string; noteId: string | null; title: string }[];
  recent: {
    request: string;
    operation: string;
    taskId: string;
    outcome: string;
    page: number;
    nextPage: number | null;
  }[];
}
const outcomes: Record<string, string> = {
  waiting: "待扩展确认，尚未收到结果",
  unknown: "结果未知，请人工核对",
  synced: "作品已同步",
  filled: "已填写，未核实提交",
  edited: "已编辑，未核实提交",
  submitted: "平台已提交，未核实公开",
  review: "审核中",
  public: "平台显示已公开，请核对后手动完成",
  rejected: "回传已隔离，请核对任务和账号",
};
const operations = {
  sync: "同步笔记",
  fill: "填入标题和正文",
  draft: "检查填写",
  reconcile: "按作品 ID 核对",
};
type Op = keyof typeof operations;
export function ExtensionOperations({ data, refresh }: { data: Operations; refresh: () => void }) {
  const [taskId, setTaskId] = useState("");
  const [note, setNote] = useState("");
  const [page, setPage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{
    preview: McpAuthorizationPreview;
    args: Record<string, unknown>;
    description: string;
  }>();
  const task = data.tasks.find((t) => t.id === taskId);
  const noteId = task?.noteId || note.trim();
  async function preview(operation: Op) {
    setBusy(true);
    setError("");
    const args = {
      target: data.target,
      accountId: data.accountId,
      operation,
      ...(operation === "sync"
        ? { page: Number(page || data.page) }
        : { taskId, version: task?.version, ...(operation === "reconcile" ? { noteId } : {}) }),
    };
    try {
      const preview = await invoke<McpAuthorizationPreview>("mcp_preview_tool_call", {
        request: { toolName: "creator_extension_request", arguments: args, threadId: null },
      });
      if (preview.fieldErrors.length)
        throw Error(preview.fieldErrors.map((f) => f.message).join("。"));
      if (!preview.authorizationToken) throw Error("未获取本次操作的确认令牌");
      setPending({
        preview,
        args,
        description:
          operations[operation] +
          (operation === "sync"
            ? " · 第 " + (page || data.page) + " 页"
            : " · 任务 " +
              taskId +
              " · " +
              task?.title +
              " · 版本 " +
              task?.version.slice(0, 10) +
              (operation === "reconcile" ? " · 作品 " + noteId : "")),
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      const { preview, args } = pending;
      const result = await invoke<McpCallResult>("mcp_call_tool", {
        request: {
          callId: preview.callId,
          toolName: preview.toolName,
          arguments: args,
          threadId: null,
          authorizationToken: preview.authorizationToken,
          timeoutMs: 30000,
        },
      });
      if (result.status !== "success") throw Error(result.error?.message || result.status);
      setPage("");
      refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setPending(undefined);
      setBusy(false);
    }
  }
  return (
    <section className="space-y-2 rounded-md border border-line p-3 text-xs text-ink-secondary">
      <h3 className="font-medium text-ink">小红书 · {data.alias} · 浏览器人工辅助</h3>
      {pending ? (
        <div className="space-y-2 break-all">
          <p>{pending.description}</p>
          {pending.preview.effects.map((e) => (
            <p key={e}>{e}</p>
          ))}
          <Button size="sm" disabled={busy} onClick={() => void confirm()}>
            确认本次请求
          </Button>
          <Button size="sm" disabled={busy} onClick={() => setPending(undefined)}>
            取消
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label>
              笔记管理页码{" "}
              <input
                className="w-16 rounded border border-line bg-surface px-2 py-1"
                type="number"
                min={1}
                max={10000}
                value={page}
                placeholder={String(data.page)}
                onChange={(e) => setPage(e.target.value)}
              />
            </label>
            <Button size="sm" disabled={busy} onClick={() => void preview("sync")}>
              预览同步第 {page || data.page} 页
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              size="sm"
              aria-label="待人工发布任务"
              className="max-w-full min-w-48"
              value={taskId}
              onChange={(e) => {
                setTaskId(e.target.value);
                setNote("");
              }}
            >
              <option value="">选择待人工发布任务</option>
              {data.tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} · {t.version.slice(0, 8)}
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              disabled={!task || busy || !!task?.noteId}
              onClick={() => void preview("fill")}
            >
              一键填稿
            </Button>
            <input
              className="rounded border border-line bg-surface px-2"
              aria-label="小红书作品 ID"
              placeholder="平台作品 ID（24 位）"
              value={noteId}
              disabled={!!task?.noteId}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              size="sm"
              disabled={!task || busy || !/^[a-f0-9]{24}$/.test(noteId)}
              onClick={() => void preview("reconcile")}
            >
              核对发布状态
            </Button>
          </div>
          <p>
            填稿前请先在平台页上传素材，等标题和正文输入框出现后再请求填稿。确认后会写入当前任务的标题和正文，不上传素材、不提交；最终提交由本人完成。
          </p>
        </>
      )}
      {data.recent.slice(0, 4).map((r) => (
        <p key={r.request}>
          {operations[r.operation as Op]} · {r.request.slice(0, 8)} ·{" "}
          {outcomes[r.outcome] || r.outcome}
          {r.nextPage ? " · 续传第 " + r.nextPage + " 页" : ""}
        </p>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
