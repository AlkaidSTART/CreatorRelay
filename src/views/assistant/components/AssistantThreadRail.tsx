import { useMemo, useState } from "react";
import type { AssistantThread, McpHostStatus } from "../../../types/mcp";
import { PanelLeftClose, Plus, RefreshCw, Search, Trash2 } from "../../../components/Icons";
import { StatusText } from "../../../components/StatusText";
import { TextInput } from "../../../components/TextInput";

function relativeTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "刚刚";
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小时前`;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

interface AssistantThreadRailProps {
  threads: AssistantThread[];
  activeThreadId: string | null;
  status: McpHostStatus | null;
  toolCount: number;
  busyAction: string;
  onCreateThread: () => void;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onCollapse: () => void;
  onOpenHostInspector: () => void;
  onHealthCheck: () => void;
}

export function AssistantThreadRail({
  threads,
  activeThreadId,
  status,
  toolCount,
  busyAction,
  onCreateThread,
  onSelectThread,
  onDeleteThread,
  onCollapse,
  onOpenHostInspector,
  onHealthCheck,
}: AssistantThreadRailProps) {
  const [query, setQuery] = useState("");

  const filteredThreads = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return threads;
    return threads.filter(
      (thread) =>
        thread.title.toLowerCase().includes(trimmed) ||
        thread.providerName.toLowerCase().includes(trimmed) ||
        thread.model.toLowerCase().includes(trimmed),
    );
  }, [query, threads]);

  const isHealthy = status?.state === "healthy";

  return (
    <aside
      className="flex h-full w-[224px] shrink-0 flex-col border-r border-line bg-surface-soft"
      aria-label="对话任务列表"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-sm font-medium text-ink">会话</span>
          <span className="text-xs text-ink-muted">{threads.length}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCreateThread}
            disabled={Boolean(busyAction)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-secondary transition-colors hover:bg-hover hover:text-ink disabled:opacity-40"
            title="新建任务会话"
            aria-label="新建任务会话"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
            title="收起会话列表"
            aria-label="收起会话列表"
          >
            <PanelLeftClose size={14} />
          </button>
        </div>
      </div>

      {threads.length > 3 && (
        <div className="border-b border-line px-3 py-2">
          <div className="relative flex items-center">
            <Search size={13} className="pointer-events-none absolute left-2 text-ink-muted" />
            <TextInput
              size="sm"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="筛选会话..."
              className="w-full pl-7"
            />
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {filteredThreads.length > 0 ? (
          <div className="divide-y divide-line">
            {filteredThreads.map((thread) => {
              const isActive = activeThreadId === thread.id;
              return (
                <div
                  key={thread.id}
                  className={`group relative transition-colors ${
                    isActive ? "bg-surface" : "hover:bg-hover/40"
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-0 left-0 w-0.5 bg-accent"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectThread(thread.id)}
                    className="flex w-full cursor-pointer flex-col gap-1 py-3 pr-8 pl-3 text-left outline-none focus-visible:ring-1 focus-visible:ring-accent"
                  >
                    <span
                      className={`line-clamp-1 text-sm ${
                        isActive ? "font-medium text-ink" : "text-ink-secondary"
                      }`}
                    >
                      {thread.title}
                    </span>
                    <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                      <span className="truncate">{thread.providerName}</span>
                      <span className="shrink-0">{relativeTime(thread.updatedAt)}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDeleteThread(thread.id);
                    }}
                    disabled={Boolean(busyAction)}
                    title="删除任务"
                    aria-label={`删除任务：${thread.title}`}
                    className="absolute top-2 right-1 grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted opacity-0 transition-opacity hover:text-err focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 disabled:pointer-events-none disabled:opacity-30"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-3 py-8 text-center text-xs text-ink-muted">
            {query.trim() ? "没有匹配的会话" : "暂无任务会话"}
          </div>
        )}
      </div>

      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-t border-line bg-surface-soft px-3">
        <button
          type="button"
          onClick={onOpenHostInspector}
          className="flex min-w-0 flex-1 cursor-pointer items-center text-left"
          title="查看 MCP Host 状态"
        >
          <StatusText tone={isHealthy ? "ok" : "err"}>
            MCP {isHealthy ? `就绪 · ${toolCount}` : "未就绪"}
          </StatusText>
        </button>
        <button
          type="button"
          onClick={onHealthCheck}
          disabled={Boolean(busyAction)}
          title="执行健康检查"
          aria-label="执行健康检查"
          className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-40"
        >
          <RefreshCw size={12} className={busyAction === "health" ? "animate-spin" : ""} />
        </button>
      </div>
    </aside>
  );
}
