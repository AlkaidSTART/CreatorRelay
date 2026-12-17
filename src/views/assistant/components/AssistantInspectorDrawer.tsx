import { useMemo } from "react";
import type { AiProvider } from "../../../types/ai";
import type { ContentPackageSummary } from "../../../types/content";
import type {
  AssistantContextPreview,
  McpAuditRecord,
  McpHostStatus,
  McpSecurityEvidence,
  McpSettings,
  McpToolDefinition,
  ModelContextScope,
} from "../../../types/mcp";
import { Button } from "../../../components/Button";
import { X } from "../../../components/Icons";
import { Select } from "../../../components/Select";
import { StatusText } from "../../../components/StatusText";
import { PERMISSION_META, STATUS_META } from "./AssistantMessageStream";

export type InspectorTab = "mcp" | "privacy" | "audit";

function timeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

interface AssistantInspectorDrawerProps {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onClose: () => void;
  status: McpHostStatus | null;
  tools: McpToolDefinition[];
  security: McpSecurityEvidence | null;
  audit: McpAuditRecord[];
  settingsDraft: McpSettings | null;
  onSettingsDraftChange: (next: McpSettings) => void;
  onSaveSettings: (next: McpSettings) => void;
  onStartServer: () => void;
  onStopServer: () => void;
  onRunHangCheck: () => void;
  providers: AiProvider[];
  providerId: string;
  onProviderChange: (id: string) => void;
  packages: ContentPackageSummary[];
  contentId: string;
  onContentChange: (id: string) => void;
  scope: ModelContextScope;
  onScopeChange: (next: ModelContextScope) => void;
  contextPreview: AssistantContextPreview | null;
  onGenerateReply: () => void;
  busyAction: string;
}

export function AssistantInspectorDrawer({
  tab,
  onTabChange,
  onClose,
  status,
  tools,
  security,
  audit,
  settingsDraft,
  onSettingsDraftChange,
  onSaveSettings,
  onStartServer,
  onStopServer,
  onRunHangCheck,
  providers,
  providerId,
  onProviderChange,
  packages,
  contentId,
  onContentChange,
  scope,
  onScopeChange,
  contextPreview,
  onGenerateReply,
  busyAction,
}: AssistantInspectorDrawerProps) {
  const groupedTools = useMemo(
    () => ({
      read: tools.filter((tool) => tool.permission === "read"),
      write: tools.filter((tool) => tool.permission === "write"),
      externalAction: tools.filter((tool) => tool.permission === "externalAction"),
    }),
    [tools],
  );

  return (
    <aside
      className="flex h-full w-[336px] shrink-0 flex-col border-l border-line bg-surface-soft"
      aria-label="运行环境与审计面板"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-3">
        <div className="flex h-full items-center gap-3">
          {(
            [
              ["mcp", "MCP Host"],
              ["privacy", "发送披露"],
              ["audit", `审计 (${audit.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              className={`relative flex h-full cursor-pointer items-center text-xs font-medium transition-colors ${
                tab === id ? "text-ink" : "text-ink-muted hover:text-ink-secondary"
              }`}
            >
              {label}
              {tab === id && <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-accent" />}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
          title="收起检查面板"
          aria-label="收起检查面板"
        >
          <X size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "mcp" && (
          <div className="divide-y divide-line">
            <section className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <StatusText tone={status?.state === "healthy" ? "ok" : "err"}>
                  {status?.state === "healthy" ? "MCP Host 运行正常" : "MCP Host 未就绪"}
                </StatusText>
                <span className="text-xs text-ink-muted">PID {status?.pid ?? "—"}</span>
              </div>
              <dl className="grid grid-cols-2 gap-y-2 text-xs text-ink-secondary">
                <dt className="text-ink-muted">Server</dt>
                <dd className="truncate text-right font-medium text-ink">
                  {status?.serverName ?? "—"}
                </dd>
                <dt className="text-ink-muted">协议版本</dt>
                <dd className="text-right">{status?.protocolVersion ?? "—"}</dd>
                <dt className="text-ink-muted">重启次数</dt>
                <dd className="text-right tabular-nums">{status?.restartCount ?? 0} 次</dd>
                <dt className="text-ink-muted">已发现工具</dt>
                <dd className="text-right tabular-nums">{tools.length} 个</dd>
              </dl>
              {status?.lastError && <p className="text-xs text-err">{status.lastError}</p>}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onStartServer}
                  disabled={Boolean(busyAction)}
                >
                  启动 / 重启
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="text-err"
                  onClick={onStopServer}
                  disabled={Boolean(busyAction)}
                >
                  停止 Server
                </Button>
              </div>
            </section>

            <section className="space-y-3 p-4">
              <h3 className="text-sm font-medium text-ink">权限策略</h3>
              {settingsDraft && (
                <div className="space-y-3 text-xs text-ink-secondary">
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    允许只读工具
                    <input
                      type="checkbox"
                      checked={settingsDraft.readEnabled}
                      onChange={(event) =>
                        onSettingsDraftChange({
                          ...settingsDraft,
                          readEnabled: event.target.checked,
                        })
                      }
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    异常自动重启
                    <input
                      type="checkbox"
                      checked={settingsDraft.autoRestart}
                      onChange={(event) =>
                        onSettingsDraftChange({
                          ...settingsDraft,
                          autoRestart: event.target.checked,
                        })
                      }
                    />
                  </label>
                  <div>
                    <label
                      htmlFor="drawer-write-policy"
                      className="mb-1 block text-xs text-ink-muted"
                    >
                      写操作授权
                    </label>
                    <Select
                      id="drawer-write-policy"
                      size="sm"
                      value={settingsDraft.writePolicy}
                      onChange={(event) =>
                        onSettingsDraftChange({
                          ...settingsDraft,
                          writePolicy: event.target.value as "confirm" | "allow",
                        })
                      }
                      className="w-full"
                    >
                      <option value="confirm">每次确认</option>
                      <option value="allow">允许已授权写入</option>
                    </Select>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onClick={() => onSaveSettings(settingsDraft)}
                    disabled={Boolean(busyAction)}
                  >
                    保存策略
                  </Button>
                </div>
              )}
            </section>

            {security && (
              <section className="space-y-2 p-4">
                <h3 className="text-sm font-medium text-ink">安全隔离边界</h3>
                <p className="text-xs text-ink-muted">{security.transport}</p>
                <div className="flex flex-wrap gap-3 text-xs">
                  {security.processIsolated && <StatusText tone="ok">进程隔离</StatusText>}
                  {!security.credentialReferencePassed && (
                    <StatusText tone="ok">无凭据透传</StatusText>
                  )}
                  {security.businessToolsForwardToCore && (
                    <StatusText tone="ok">Core 转发校验</StatusText>
                  )}
                </div>
              </section>
            )}

            <section className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-ink">已发现工具</h3>
                <span className="text-xs text-ink-muted">{tools.length}</span>
              </div>
              {tools.length > 0 ? (
                <div className="divide-y divide-line border-y border-line">
                  {(["read", "write", "externalAction"] as const).map((permission) =>
                    groupedTools[permission].map((tool) => (
                      <div key={tool.name} className="py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate font-mono text-xs font-medium text-ink">
                            {tool.name}
                          </span>
                          <StatusText tone={PERMISSION_META[permission].tone} showDot={false}>
                            {PERMISSION_META[permission].label}
                          </StatusText>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                          {tool.description}
                        </p>
                      </div>
                    )),
                  )}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">启动 MCP Server 后显示工具目录。</p>
              )}

              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={onRunHangCheck}
                disabled={Boolean(busyAction)}
              >
                运行超时 / 取消自检
              </Button>
            </section>
          </div>
        )}

        {tab === "privacy" && (
          <div className="divide-y divide-line">
            <section className="space-y-3 p-4">
              <h3 className="text-sm font-medium text-ink">发送前披露</h3>
              <div>
                <label htmlFor="privacy-provider" className="mb-1 block text-xs text-ink-muted">
                  模型服务商
                </label>
                <Select
                  id="privacy-provider"
                  size="sm"
                  value={providerId}
                  onChange={(event) => onProviderChange(event.target.value)}
                  className="w-full"
                >
                  <option value="">本地编排器</option>
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name} · {provider.model}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label htmlFor="privacy-content" className="mb-1 block text-xs text-ink-muted">
                  内容来源
                </label>
                <Select
                  id="privacy-content"
                  size="sm"
                  value={contentId}
                  onChange={(event) => onContentChange(event.target.value)}
                  className="w-full"
                >
                  <option value="">不发送内容包</option>
                  {packages.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} · {item.kind}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ["标题", "includeTitle"],
                    ["摘要与标签", "includeSummary"],
                    ["正文", "includeBody"],
                    ["素材元数据", "includeMediaMetadata"],
                  ] as const
                ).map(([label, key]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 border border-line bg-surface px-2 py-1 text-ink-secondary"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(scope[key])}
                      onChange={(event) => onScopeChange({ ...scope, [key]: event.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </section>

            <section className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-ink">实际发送上下文</h3>
                {contextPreview && (
                  <span className="text-xs text-ink-muted">{contextPreview.characterCount} 字</span>
                )}
              </div>

              {contextPreview ? (
                <>
                  <p className="text-xs text-ink-muted">
                    {contextPreview.providerName} · {contextPreview.model}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    包含：{contextPreview.includedFields.join("、") || "无"} · 排除：
                    {contextPreview.excludedFields.join("、") || "无"}
                  </p>
                  <pre className="max-h-56 overflow-auto border border-line bg-surface p-3 font-mono text-xs whitespace-pre-wrap text-ink-secondary">
                    {contextPreview.context || "未选择内容包，仅发送用户请求。"}
                  </pre>
                </>
              ) : (
                <p className="text-xs text-ink-muted">选择内容与范围后显示实际发送载荷。</p>
              )}

              <Button
                variant="primary"
                size="md"
                className="w-full"
                onClick={onGenerateReply}
                disabled={Boolean(busyAction)}
              >
                确认并发送到模型
              </Button>
            </section>
          </div>
        )}

        {tab === "audit" && (
          <div>
            <div className="border-b border-line p-4">
              <h3 className="text-sm font-medium text-ink">调用审计日志</h3>
            </div>
            {audit.length > 0 ? (
              <div className="divide-y divide-line">
                {audit.map((record) => {
                  const statusBadge = STATUS_META[record.status];
                  return (
                    <div key={record.id} className="space-y-1 px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-mono text-xs font-medium text-ink">
                          {record.toolName}
                        </span>
                        <StatusText tone={statusBadge?.tone ?? "muted"} showDot={false}>
                          {statusBadge?.label ?? record.status}
                        </StatusText>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {timeLabel(record.startedAt)} · {record.targetSummary}
                      </p>
                      <p className="line-clamp-3 break-words font-mono text-xs text-ink-secondary">
                        {record.parameterSummary || "无参数摘要"}
                      </p>
                      {record.errorMessage && (
                        <p className="text-xs text-err">{record.errorMessage}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="p-6 text-center text-xs text-ink-muted">暂无工具调用记录。</p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
