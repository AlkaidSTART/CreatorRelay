import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AssistantMessage, McpToolCallView, ToolPermission } from "../../../types/mcp";
import { Button } from "../../../components/Button";
import { ArrowRight, ChevronRight, LoaderCircle, Play, X } from "../../../components/Icons";
import { StatusText, type StatusTone } from "../../../components/StatusText";
import { EMPHASIZED_EASE } from "../../../lib/motion";

export const STARTER_TASKS = [
  {
    title: "检查账号登录状态",
    description: "读取已绑定平台的脱敏会话状态与可用性",
    prompt: "查询所有已绑定账号的登录状态",
  },
  {
    title: "检索本地内容草稿",
    description: "列出工作区中的四类内容包与最近编辑进度",
    prompt: "检索本地内容草稿",
  },
  {
    title: "查看 7 天指标趋势",
    description: "汇总各平台近期曝光与互动趋势",
    prompt: "查询最近 7 天指标趋势",
  },
  {
    title: "运行 MCP 回显自检",
    description: "验证本地独立 stdio MCP Server 连通性与回显",
    prompt: "运行 MCP 回显自检",
  },
] as const;

export const PERMISSION_META: Record<ToolPermission, { label: string; tone: StatusTone }> = {
  read: { label: "只读", tone: "muted" },
  write: { label: "写入", tone: "warn" },
  externalAction: { label: "外部操作", tone: "err" },
};

export const STATUS_META: Record<string, { label: string; tone: StatusTone }> = {
  proposed: { label: "待确认", tone: "warn" },
  success: { label: "已完成", tone: "ok" },
  partial: { label: "部分完成", tone: "warn" },
  failed: { label: "失败", tone: "err" },
  cancelled: { label: "已取消", tone: "muted" },
  timedOut: { label: "已超时", tone: "err" },
  no_tool: { label: "无工具调用", tone: "muted" },
  no_provider: { label: "未配置模型", tone: "warn" },
};

function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function ToolCallCard({
  tool,
  message,
  onPreview,
}: {
  tool: McpToolCallView;
  message: AssistantMessage;
  onPreview: (message: AssistantMessage) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const reducedMotion = useReducedMotion();
  const canExecute = tool.status === "proposed" && tool.arguments && tool.permission !== undefined;
  const toolStatus = tool.status ? STATUS_META[tool.status] : null;
  const perm = PERMISSION_META[tool.permission];

  return (
    <div className="overflow-hidden rounded-sm border border-line bg-surface-soft/60 transition-colors hover:border-line-strong">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-hover/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
      >
        <div className="flex min-w-0 items-center gap-2">
          <ChevronRight
            size={13}
            className={`shrink-0 text-ink-muted transition-transform duration-150 ${
              expanded ? "rotate-90 text-ink" : ""
            }`}
          />
          <span className="truncate font-mono text-xs font-semibold text-ink">{tool.toolName}</span>
          {perm && (
            <StatusText tone={perm.tone} showDot={false} variant="plain" className="shrink-0">
              {perm.label}
            </StatusText>
          )}
        </div>
        {tool.status && (
          <StatusText tone={toolStatus?.tone ?? "muted"} variant="plain" className="shrink-0">
            {toolStatus?.label ?? tool.status}
          </StatusText>
        )}
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: EMPHASIZED_EASE }}
            className="overflow-hidden"
          >
            <div className="space-y-1.5 border-t border-line/70 px-3.5 py-2.5 text-xs">
              <div className="flex gap-3">
                <span className="w-16 shrink-0 text-ink-muted">执行目标</span>
                <span className="min-w-0 flex-1 text-ink">{tool.targetSummary}</span>
              </div>
              <div className="flex gap-3">
                <span className="w-16 shrink-0 text-ink-muted">参数摘要</span>
                <span className="min-w-0 flex-1 break-words font-mono text-ink-secondary">
                  {tool.parameterSummary || "无参数"}
                </span>
              </div>
              {tool.errorMessage && (
                <p className="pt-1 text-xs text-err">
                  {tool.errorCode ? `${tool.errorCode}：` : ""}
                  {tool.errorMessage}
                </p>
              )}
            </div>

            {canExecute && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-3.5 py-2.5">
                <span className="text-xs text-ink-muted">预览副作用并授权后执行</span>
                <Button variant="primary" size="sm" onClick={() => onPreview(message)}>
                  <Play size={12} />
                  预览并授权执行
                </Button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MessageTurn({
  message,
  onPreview,
}: {
  message: AssistantMessage;
  onPreview: (message: AssistantMessage) => void;
}) {
  const isUser = message.role === "user";
  const tool = message.toolCall;

  if (isUser) {
    return (
      <article className="group flex flex-col items-end gap-1">
        <div className="max-w-[85%] rounded-panel rounded-tr-xs bg-secondary-container px-4.5 py-3 text-sm text-on-secondary-container">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
        <span className="text-xs text-ink-faint opacity-0 transition-opacity group-hover:opacity-100">
          {formatTimestamp(message.createdAt)}
        </span>
      </article>
    );
  }

  return (
    <article className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <span className="font-medium text-ink">CreatorRelay</span>
        <span>
          {message.providerName ?? "本地编排器"} · {message.model ?? "deterministic-v1"}
        </span>
        <span className="ml-auto text-ink-faint">{formatTimestamp(message.createdAt)}</span>
      </div>

      <div className="space-y-3">
        <div className="space-y-2 text-sm leading-relaxed text-ink">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ children }) => <p className="my-0 whitespace-pre-wrap">{children}</p>,
              ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-6">{children}</ul>,
              ol: ({ children }) => (
                <ol className="my-2 list-decimal space-y-1 pl-6">{children}</ol>
              ),
              code: ({ className, children }) => {
                const isBlock = Boolean(className);
                if (isBlock) {
                  return (
                    <code className="block overflow-x-auto border border-line bg-subtle p-3 font-mono text-xs text-ink">
                      {children}
                    </code>
                  );
                }
                return (
                  <code className="rounded-sm border border-line bg-subtle px-1 font-mono text-xs text-ink">
                    {children}
                  </code>
                );
              },
              pre: ({ children }) => <pre className="my-2">{children}</pre>,
              a: ({ href, children }) => (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent underline underline-offset-2 hover:text-accent-hover"
                >
                  {children}
                </a>
              ),
            }}
          >
            {message.content}
          </ReactMarkdown>
        </div>

        {tool && <ToolCallCard tool={tool} message={message} onPreview={onPreview} />}

        {message.errorMessage && !tool?.errorMessage && (
          <p className="text-xs text-err">{message.errorMessage}</p>
        )}
      </div>
    </article>
  );
}

interface AssistantMessageStreamProps {
  messages: AssistantMessage[];
  loading: boolean;
  busyAction: string;
  onPreview: (message: AssistantMessage) => void;
  onQuickSend: (prompt: string) => void;
  onCancelCall: () => void;
}

export function AssistantMessageStream({
  messages,
  loading,
  busyAction,
  onPreview,
  onQuickSend,
  onCancelCall,
}: AssistantMessageStreamProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busyAction]);

  const busyLabel =
    busyAction === "prompt"
      ? "正在规划本地工具调用..."
      : busyAction === "generate"
        ? "正在等待模型返回回答..."
        : busyAction === "execute"
          ? "正在执行 MCP 工具..."
          : busyAction === "preview"
            ? "正在生成授权预览..."
            : "";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
      <div className="mx-auto flex w-full max-w-[740px] flex-col">
        {loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-24 text-xs text-ink-muted">
            <LoaderCircle size={16} className="animate-spin text-accent" />
            <span>正在连接本地 MCP Host...</span>
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="my-auto py-12">
            <h2 className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-ink">
              今天想推进什么创作任务？
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              通过本地受控工具查询账号、内容与指标，或切换至 BYOK 模型生成建议。
            </p>

            <div className="mt-8 divide-y divide-line border-y border-line">
              {STARTER_TASKS.map((task) => (
                <button
                  key={task.title}
                  type="button"
                  onClick={() => onQuickSend(task.prompt)}
                  disabled={Boolean(busyAction)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-4 px-2 py-4 text-left transition-colors hover:bg-hover/40 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink">{task.title}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">{task.description}</div>
                  </div>
                  <ArrowRight
                    size={14}
                    className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.length > 0 && (
          <div className="space-y-6">
            {messages.map((message) => (
              <MessageTurn key={message.id} message={message} onPreview={onPreview} />
            ))}
          </div>
        )}

        {busyLabel && (
          <div className="mt-4 flex items-center gap-2 text-xs text-ink-secondary">
            <LoaderCircle size={13} className="animate-spin text-accent" />
            <span>{busyLabel}</span>
            {busyAction === "execute" && (
              <Button
                variant="secondary"
                size="sm"
                className="ml-2 text-err"
                onClick={onCancelCall}
              >
                <X size={12} />
                取消调用
              </Button>
            )}
          </div>
        )}

        <div ref={bottomRef} className="h-2" />
      </div>
    </div>
  );
}
