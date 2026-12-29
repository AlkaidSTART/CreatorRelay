import { useEffect, useRef, useState } from "react";
import type { AiProvider } from "../../../types/ai";
import type { ContentPackageSummary } from "../../../types/content";
import type { AssistantContextPreview, McpSettings, ModelContextScope } from "../../../types/mcp";
import { Button } from "../../../components/Button";
import { ArrowUp, Check, Settings2, X } from "../../../components/Icons";
import { Select } from "../../../components/Select";

export type ComposerMode = "mcp" | "model";

interface AssistantComposerProps {
  input: string;
  onInputChange: (value: string) => void;
  mode: ComposerMode;
  onModeChange: (mode: ComposerMode) => void;
  providers: AiProvider[];
  providerId: string;
  onProviderChange: (providerId: string) => void;
  packages: ContentPackageSummary[];
  contentId: string;
  onContentChange: (contentId: string) => void;
  scope: ModelContextScope;
  onScopeChange: (scope: ModelContextScope) => void;
  contextPreview: AssistantContextPreview | null;
  settings: McpSettings | null;
  onSaveSettings: (next: McpSettings) => void;
  busyAction: string;
  onSendMcp: () => void;
  onSendModel: () => void;
  onCancelCall: () => void;
  onOpenPrivacyInspector: () => void;
  onNavigateSettings: () => void;
}

const SCOPE_ITEMS: { key: keyof ModelContextScope; label: string }[] = [
  { key: "includeTitle", label: "标题" },
  { key: "includeSummary", label: "摘要与标签" },
  { key: "includeBody", label: "正文" },
  { key: "includeMediaMetadata", label: "素材元数据" },
];

export function AssistantComposer({
  input,
  onInputChange,
  mode,
  onModeChange,
  providers,
  providerId,
  onProviderChange,
  packages,
  contentId,
  onContentChange,
  scope,
  onScopeChange,
  contextPreview,
  settings,
  onSaveSettings,
  busyAction,
  onSendMcp,
  onSendModel,
  onCancelCall,
  onOpenPrivacyInspector,
  onNavigateSettings,
}: AssistantComposerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuSection, setMenuSection] = useState<"model" | "context" | "policy">("model");
  const [policyDraft, setPolicyDraft] = useState<McpSettings | null>(settings);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setPolicyDraft(settings);
  }, [settings]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      window.addEventListener("mousedown", handleClickOutside);
      return () => window.removeEventListener("mousedown", handleClickOutside);
    }
    return undefined;
  }, [menuOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  const selectedProvider = providers.find((item) => item.id === providerId) ?? null;
  const selectedPackage = packages.find((item) => item.id === contentId) ?? null;
  const enabledScopeLabels = SCOPE_ITEMS.filter((item) => scope[item.key]).map(
    (item) => item.label,
  );

  function handleSubmit() {
    if (busyAction) return;
    if (mode === "mcp") {
      if (!input.trim()) return;
      onSendMcp();
    } else {
      onSendModel();
    }
  }

  return (
    <div className="shrink-0 bg-canvas px-6 pt-2 pb-5">
      <div ref={containerRef} className="relative mx-auto w-full max-w-[760px]">
        {/* Consolidated Composer Settings Popover */}
        {menuOpen && (
          <div className="m3-menu absolute bottom-full left-0 z-30 mb-2.5 w-84 p-3.5">
            <div className="mb-3 flex gap-1 border-b border-line pb-2">
              {(
                [
                  ["model", "引擎与模型"],
                  ["context", "上下文"],
                  ["policy", "授权策略"],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  size="sm"
                  variant={menuSection === id ? "primary" : "ghost"}
                  onClick={() => setMenuSection(id)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {menuSection === "model" && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onModeChange("mcp");
                    onProviderChange("");
                    setMenuOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition-colors ${
                    mode === "mcp"
                      ? "bg-accent-soft text-accent-deep"
                      : "text-ink-secondary hover:bg-hover"
                  }`}
                >
                  <span>本地编排器 (MCP)</span>
                  {mode === "mcp" && <Check size={13} />}
                </button>
                {providers.length > 0 && (
                  <div className="max-h-40 space-y-1 overflow-y-auto border-t border-line pt-2">
                    {providers.map((provider) => {
                      const active = mode === "model" && providerId === provider.id;
                      return (
                        <button
                          key={provider.id}
                          type="button"
                          onClick={() => {
                            onProviderChange(provider.id);
                            onModeChange("model");
                            setMenuOpen(false);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-2 text-left text-xs transition-colors ${
                            active
                              ? "bg-accent-soft text-accent-deep"
                              : "text-ink-secondary hover:bg-hover"
                          }`}
                        >
                          <span className="truncate">
                            {provider.name} · {provider.model}
                          </span>
                          {active && <Check size={13} />}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="border-t border-line pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigateSettings();
                    }}
                  >
                    管理模型与 API Key
                  </Button>
                </div>
              </div>
            )}

            {menuSection === "context" && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink">附加内容包</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenPrivacyInspector();
                    }}
                    className="cursor-pointer text-xs text-accent hover:text-accent-hover"
                  >
                    披露预览
                  </button>
                </div>
                <Select
                  size="sm"
                  value={contentId}
                  onChange={(event) => onContentChange(event.target.value)}
                  className="w-full"
                >
                  <option value="">不附加内容包</option>
                  {packages.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} · {item.kind}
                    </option>
                  ))}
                </Select>
                <div className="grid grid-cols-2 gap-2">
                  {SCOPE_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center gap-2 border border-line px-2 py-1 text-xs text-ink-secondary"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(scope[item.key])}
                        onChange={(event) =>
                          onScopeChange({ ...scope, [item.key]: event.target.checked })
                        }
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {menuSection === "policy" && policyDraft && (
              <div className="space-y-3 text-xs text-ink-secondary">
                <label className="flex cursor-pointer items-center justify-between">
                  <span>允许只读工具</span>
                  <input
                    type="checkbox"
                    checked={policyDraft.readEnabled}
                    onChange={(event) =>
                      setPolicyDraft({ ...policyDraft, readEnabled: event.target.checked })
                    }
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>异常自动重启 MCP Host</span>
                  <input
                    type="checkbox"
                    checked={policyDraft.autoRestart}
                    onChange={(event) =>
                      setPolicyDraft({ ...policyDraft, autoRestart: event.target.checked })
                    }
                  />
                </label>
                <div>
                  <span className="mb-1 block text-xs text-ink-muted">本地写操作授权</span>
                  <Select
                    size="sm"
                    value={policyDraft.writePolicy}
                    onChange={(event) =>
                      setPolicyDraft({
                        ...policyDraft,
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
                  disabled={Boolean(busyAction)}
                  onClick={() => {
                    onSaveSettings(policyDraft);
                    setMenuOpen(false);
                  }}
                >
                  保存策略
                </Button>
              </div>
            )}
          </div>
        )}

        {/* M3 Prompt Composer Box */}
        <div className="overflow-hidden rounded-lg border border-line/70 bg-surface-soft shadow-elevation-1 transition-[background-color,border-color,box-shadow] focus-within:border-accent/60 focus-within:bg-surface focus-within:shadow-elevation-2 focus-within:ring-2 focus-within:ring-accent/15">
          {mode === "model" && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line/60 bg-surface-high/60 px-4 py-2 text-xs text-ink-secondary">
              <span className="font-medium text-ink">模型模式</span>
              <span>·</span>
              <span className="max-w-[200px] truncate">
                {selectedPackage ? selectedPackage.title : "未附加内容包"}
              </span>
              {enabledScopeLabels.length > 0 && selectedPackage && (
                <span className="text-ink-muted">({enabledScopeLabels.join(" / ")})</span>
              )}
              {contextPreview && (
                <span className="text-ink-muted">{contextPreview.characterCount} 字</span>
              )}
              <button
                type="button"
                onClick={onOpenPrivacyInspector}
                className="ml-auto cursor-pointer text-xs text-accent hover:text-accent-hover"
              >
                披露详情
              </button>
            </div>
          )}

          <div className="px-3 py-2">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => onInputChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              rows={2}
              placeholder={
                mode === "mcp"
                  ? "输入本地任务，例如：查询账号状态、检索草稿，或运行 MCP 自检..."
                  : "输入想向模型咨询的问题，将按披露范围发送..."
              }
              className="max-h-42 min-h-[44px] w-full resize-none bg-transparent text-sm text-ink placeholder:text-ink-faint outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/50 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="m3-segmented" role="tablist" aria-label="执行模式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "mcp"}
                  onClick={() => onModeChange("mcp")}
                  className={`h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-all ${
                    mode === "mcp"
                      ? "bg-surface text-ink shadow-elevation-1"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  MCP
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "model"}
                  onClick={() => onModeChange("model")}
                  className={`h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-all ${
                    mode === "model"
                      ? "bg-surface text-ink shadow-elevation-1"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  模型
                </button>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setMenuOpen((open) => !open)}
                title="模型、上下文与授权策略"
              >
                <Settings2 size={13} />
                <span className="max-w-[160px] truncate">
                  {mode === "mcp"
                    ? "本地编排器"
                    : selectedProvider
                      ? selectedProvider.model
                      : "配置"}
                </span>
              </Button>
            </div>

            <div>
              {busyAction === "execute" ? (
                <Button variant="secondary" size="sm" className="text-err" onClick={onCancelCall}>
                  <X size={13} />
                  停止
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSubmit}
                  disabled={Boolean(busyAction) || (mode === "mcp" && !input.trim())}
                  aria-label={mode === "mcp" ? "发送任务" : "确认并发送到模型"}
                >
                  {mode === "model" && <span>发送</span>}
                  <ArrowUp size={14} />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
