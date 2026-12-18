import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components/Button";
import { MoreHorizontal, Search } from "../../components/Icons";
import { StatusText } from "../../components/StatusText";
import { AssistantComposer, type ComposerMode } from "./components/AssistantComposer";
import { AssistantInspectorDrawer, type InspectorTab } from "./components/AssistantInspectorDrawer";
import { AssistantMessageStream } from "./components/AssistantMessageStream";
import { AssistantThreadRail } from "./components/AssistantThreadRail";
import { ToolAuthorizationModal } from "./components/ToolAuthorizationModal";
import { useAiStore, useMcpStore, useStudioStore, useUiStore } from "../../stores";
import type { AssistantMessage, ModelContextScope } from "../../types/mcp";

export function AssistantPage() {
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);
  const mcp = useMcpStore();
  const providers = useAiStore((state) => state.providers);
  const initializeAi = useAiStore((state) => state.initialize);
  const packages = useStudioStore((state) => state.packages);
  const initializeStudio = useStudioStore((state) => state.initialize);

  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ComposerMode>("mcp");
  const [threadRailOpen, setThreadRailOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [providerId, setProviderId] = useState("");
  const [contentId, setContentId] = useState("");
  const [scope, setScope] = useState<ModelContextScope>({
    includeTitle: true,
    includeSummary: true,
    includeBody: false,
    includeMediaMetadata: true,
  });
  const [settingsDraft, setSettingsDraft] = useState(mcp.settings);

  useEffect(() => {
    void mcp.initialize();
    void initializeStudio();
    void initializeAi();
  }, [initializeAi, initializeStudio, mcp.initialize]);

  useEffect(() => {
    setSettingsDraft(mcp.settings);
  }, [mcp.settings]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuOpen]);

  useEffect(() => {
    if (!providerId && providers.length > 0) {
      setProviderId(providers.find((provider) => provider.isDefault)?.id ?? providers[0].id);
    }
  }, [providerId, providers]);

  useEffect(() => {
    if (!contentId && packages.length > 0) {
      setContentId(packages[0].id);
    }
  }, [contentId, packages]);

  useEffect(() => {
    if (!mcp.initialized) return;
    if (inspectorTab !== "privacy" && mode !== "model") return;
    void mcp.loadContextPreview(providerId || null, contentId || null, scope);
  }, [contentId, inspectorTab, mcp.initialized, mcp.loadContextPreview, mode, providerId, scope]);

  const activeMessages = mcp.activeThread?.messages ?? [];
  const isHealthy = mcp.status?.state === "healthy";

  function toggleInspector(target: InspectorTab) {
    setInspectorTab((current) => (current === target ? null : target));
    setMenuOpen(false);
  }

  async function sendMcp(promptText?: string) {
    const text = (promptText ?? input).trim();
    if (!text) return;
    if (!promptText) setInput("");
    await mcp.sendPrompt(text);
  }

  function previewMessage(message: AssistantMessage) {
    const tool = message.toolCall;
    if (!tool?.arguments) return;
    void mcp.previewToolCall(tool.toolName, tool.arguments);
  }

  async function generateReply() {
    const promptText = input.trim();
    const result = await mcp.generateReply({
      prompt: promptText || "请基于我选择的上下文给出简洁总结。",
      providerId: providerId || null,
      contentId: contentId || null,
      scope,
      instruction: null,
    });
    if (promptText) setInput("");
    if (result?.assistantMessage.resultStatus === "success") {
      showToast("模型回答已写入对话历史");
    }
  }

  return (
    <main className="flex h-full min-w-0 flex-col bg-surface">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {threadRailOpen && (
          <AssistantThreadRail
            threads={mcp.threads}
            activeThreadId={mcp.activeThread?.thread.id ?? null}
            status={mcp.status}
            toolCount={mcp.tools.length}
            busyAction={mcp.busyAction}
            onCreateThread={() => {
              setThreadRailOpen(false);
              void mcp.createThread();
            }}
            onSelectThread={(threadId) => {
              setThreadRailOpen(false);
              void mcp.selectThread(threadId);
            }}
            onDeleteThread={(threadId) => void mcp.deleteThread(threadId)}
            onCollapse={() => setThreadRailOpen(false)}
            onOpenHostInspector={() => {
              setThreadRailOpen(false);
              setInspectorTab("mcp");
            }}
            onHealthCheck={() => void mcp.healthCheck()}
          />
        )}

        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
          {/* Single-row Toolbar with Consolidated Menu */}
          <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setThreadRailOpen(true)}
                title="打开会话列表"
              >
                <Search size={13} />
                <span className="hidden sm:inline">会话</span>
              </Button>
              <h1 className="truncate text-sm font-medium text-ink">
                {mcp.activeThread?.thread.title ?? "AI 助手"}
              </h1>
              <span className="hidden truncate text-xs text-ink-muted md:inline">
                {mcp.activeThread?.thread.providerName ?? "本地编排器"} /{" "}
                {mcp.activeThread?.thread.model ?? "deterministic-v1"}
              </span>
            </div>

            <div className="relative flex shrink-0 items-center gap-2">
              <StatusText tone={isHealthy ? "ok" : "err"}>
                MCP {isHealthy ? `${mcp.tools.length}` : "未就绪"}
              </StatusText>

              <Button
                variant="secondary"
                size="sm"
                aria-label="工具与配置菜单"
                aria-expanded={menuOpen}
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuOpen((open) => !open);
                }}
              >
                <MoreHorizontal size={14} />
                <span>检查与配置</span>
              </Button>

              {menuOpen && (
                <div
                  onClick={(event) => event.stopPropagation()}
                  className="absolute top-full right-0 z-30 mt-1 w-48 border border-line-strong bg-surface p-1 shadow-overlay"
                >
                  <button
                    type="button"
                    onClick={() => toggleInspector("mcp")}
                    className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                  >
                    <span>MCP Host</span>
                    <span className="text-xs text-ink-muted">{mcp.tools.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleInspector("privacy")}
                    className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                  >
                    <span>发送披露</span>
                    {inspectorTab === "privacy" && (
                      <span className="text-xs text-accent">已打开</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleInspector("audit")}
                    className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                  >
                    <span>调用审计</span>
                    <span className="text-xs text-ink-muted">{mcp.audit.length}</span>
                  </button>
                  <div className="my-1 border-t border-line" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/settings/ai");
                    }}
                    className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                  >
                    模型配置
                  </button>
                </div>
              )}
            </div>
          </header>

          <AssistantMessageStream
            messages={activeMessages}
            loading={mcp.loading}
            busyAction={mcp.busyAction}
            onPreview={previewMessage}
            onQuickSend={(prompt) => {
              setMode("mcp");
              void sendMcp(prompt);
            }}
            onCancelCall={() => void mcp.cancelCall()}
          />

          <AssistantComposer
            input={input}
            onInputChange={setInput}
            mode={mode}
            onModeChange={setMode}
            providers={providers}
            providerId={providerId}
            onProviderChange={setProviderId}
            packages={packages}
            contentId={contentId}
            onContentChange={setContentId}
            scope={scope}
            onScopeChange={setScope}
            contextPreview={mcp.contextPreview}
            settings={mcp.settings}
            onSaveSettings={(next) => void mcp.saveSettings(next)}
            busyAction={mcp.busyAction}
            onSendMcp={() => void sendMcp()}
            onSendModel={() => void generateReply()}
            onCancelCall={() => void mcp.cancelCall()}
            onOpenPrivacyInspector={() => setInspectorTab("privacy")}
            onNavigateSettings={() => navigate("/settings/ai")}
          />
        </section>

        {inspectorTab && (
          <AssistantInspectorDrawer
            tab={inspectorTab}
            onTabChange={setInspectorTab}
            onClose={() => setInspectorTab(null)}
            status={mcp.status}
            tools={mcp.tools}
            security={mcp.security}
            audit={mcp.audit}
            settingsDraft={settingsDraft}
            onSettingsDraftChange={setSettingsDraft}
            onSaveSettings={(next) => void mcp.saveSettings(next)}
            onStartServer={() => void mcp.startServer()}
            onStopServer={() => void mcp.stopServer()}
            onRunHangCheck={() => void mcp.previewToolCall("mcp_test_hang", { milliseconds: 5000 })}
            providers={providers}
            providerId={providerId}
            onProviderChange={setProviderId}
            packages={packages}
            contentId={contentId}
            onContentChange={setContentId}
            scope={scope}
            onScopeChange={setScope}
            contextPreview={mcp.contextPreview}
            onGenerateReply={() => void generateReply()}
            busyAction={mcp.busyAction}
          />
        )}
      </div>

      {mcp.activePreview && (
        <ToolAuthorizationModal
          preview={mcp.activePreview}
          busyAction={mcp.busyAction}
          onClose={mcp.clearPreview}
          onConfirm={() => void mcp.confirmPreview()}
        />
      )}
    </main>
  );
}
