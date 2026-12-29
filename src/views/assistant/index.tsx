import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { MoreHorizontal, Search } from "../../components/Icons";
import { StatusText } from "../../components/StatusText";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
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
    <main className="flex h-full min-w-0 flex-col bg-transparent">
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

        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-transparent">
          {/* Single-row Toolbar with Consolidated Menu */}
          <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-line bg-transparent px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setThreadRailOpen(true)}
                title="打开会话列表"
                className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full px-2.5 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-hover/70 hover:text-ink"
              >
                <Search size={14} className="text-ink-muted" />
                <span className="hidden sm:inline">会话</span>
              </button>
              <span aria-hidden="true" className="h-3.5 w-px bg-line" />
              <h1 className="truncate text-sm font-semibold text-ink">
                {mcp.activeThread?.thread.title ?? "AI 助手"}
              </h1>
              <span className="hidden truncate text-xs text-ink-muted md:inline">
                {mcp.activeThread?.thread.providerName ?? "本地编排器"} /{" "}
                {mcp.activeThread?.thread.model ?? "deterministic-v1"}
              </span>
            </div>

            <div className="relative flex shrink-0 items-center gap-3">
              <StatusText tone={isHealthy ? "ok" : "err"} variant="plain">
                MCP {isHealthy ? `${mcp.tools.length}` : "未就绪"}
              </StatusText>

              <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="工具与配置菜单"
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-hover/70 hover:text-ink data-[state=open]:bg-hover/70 data-[state=open]:text-ink"
                  >
                    <MoreHorizontal size={15} />
                    <span>检查与配置</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem
                    onSelect={() => toggleInspector("mcp")}
                    className="justify-between"
                  >
                    <span>MCP Host</span>
                    <span className="text-xs text-ink-muted">{mcp.tools.length}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => toggleInspector("privacy")}
                    className="justify-between"
                  >
                    <span>发送披露</span>
                    {inspectorTab === "privacy" && (
                      <span className="text-xs font-medium text-accent">已打开</span>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => toggleInspector("audit")}
                    className="justify-between"
                  >
                    <span>调用审计</span>
                    <span className="text-xs text-ink-muted">{mcp.audit.length}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => navigate("/settings/ai")}>
                    模型配置
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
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
