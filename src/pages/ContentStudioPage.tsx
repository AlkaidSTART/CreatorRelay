import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../components/Button";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  History,
  Image,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Video,
  X,
} from "../components/Icons";
import { StatusText, type StatusTone } from "../components/StatusText";
import { StudioWorkspaceOnboarding } from "../components/StudioWorkspaceEmpty";
import { TextInput } from "../components/TextInput";
import { AiAssistantPanel } from "../components/studio/AiAssistantPanel";
import { ContentChecksPanel } from "../components/studio/ContentChecksPanel";
import { ContentEditor } from "../components/studio/ContentEditor";
import { PlatformDraftPanel } from "../components/studio/PlatformDraftPanel";
import { useStudioStore } from "../stores/studioStore";
import { useUiStore } from "../stores/uiStore";
import { useWorkspaceStore } from "../stores/workspaceStore";
import { CONTENT_KIND_META, contentKindLabel, type ContentKind } from "../types/content";
import { formatRelativeTime } from "../utils/format";

type RightTab = "drafts" | "ai" | "checks" | null;

const KIND_ICONS: Record<ContentKind, typeof Video> = {
  video: Video,
  imageText: Image,
  imageArticle: BookOpen,
  article: FileText,
};

export function ContentStudioPage() {
  const navigate = useNavigate();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const chooseWorkspace = useWorkspaceStore((state) => state.chooseWorkspace);
  const packages = useStudioStore((state) => state.packages);
  const drafts = useStudioStore((state) => state.drafts);
  const filter = useStudioStore((state) => state.filter);
  const setFilter = useStudioStore((state) => state.setFilter);
  const query = useStudioStore((state) => state.query);
  const setQuery = useStudioStore((state) => state.setQuery);
  const selectedId = useStudioStore((state) => state.selectedId);
  const editor = useStudioStore((state) => state.editor);
  const loading = useStudioStore((state) => state.loading);
  const saveState = useStudioStore((state) => state.saveState);
  const saveError = useStudioStore((state) => state.saveError);
  const initialize = useStudioStore((state) => state.initialize);
  const loadPackages = useStudioStore((state) => state.loadPackages);
  const selectPackage = useStudioStore((state) => state.selectPackage);
  const save = useStudioStore((state) => state.save);
  const derivePackage = useStudioStore((state) => state.derivePackage);
  const setIsCreating = useUiStore((state) => state.setIsCreating);
  const setNewKind = useUiStore((state) => state.setNewKind);
  const viewMode = useUiStore((state) => state.viewMode);
  const setViewMode = useUiStore((state) => state.setViewMode);
  const docListOpen = useUiStore((state) => state.docListOpen);
  const setDocListOpen = useUiStore((state) => state.setDocListOpen);

  const [rightTab, setRightTab] = useState<RightTab>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function syncResponsivePanels() {
      if (window.innerWidth < 1180) {
        useUiStore.getState().setDocListOpen(false);
      }
    }
    syncResponsivePanels();
    window.addEventListener("resize", syncResponsivePanels);
    return () => window.removeEventListener("resize", syncResponsivePanels);
  }, []);

  useEffect(() => {
    if (!workspace) return;
    void initialize();
  }, [workspace?.path, initialize]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!useUiStore.getState().docListOpen) {
          useUiStore.getState().setDocListOpen(true);
        }
        window.setTimeout(() => {
          document.querySelector<HTMLInputElement>("[data-studio-search]")?.focus();
        }, 0);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [save]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    }
    window.addEventListener("mousedown", handleOutsideClick);
    return () => window.removeEventListener("mousedown", handleOutsideClick);
  }, [moreMenuOpen]);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return packages.filter((item) => {
      if (filter !== "ALL" && item.kind !== filter) return false;
      if (!term) return true;
      return `${item.title} ${item.summary} ${item.tags.join(" ")}`
        .toLocaleLowerCase()
        .includes(term);
    });
  }, [packages, filter, query]);

  const saveMeta: { label: string; tone: StatusTone } =
    saveState === "saving"
      ? { label: "保存中...", tone: "warn" }
      : saveState === "unsaved"
        ? { label: "未保存", tone: "warn" }
        : saveState === "error"
          ? { label: "保存失败", tone: "err" }
          : { label: "已保存", tone: "ok" };

  function openCreation(kind: ContentKind) {
    setNewKind(kind);
    setIsCreating(true);
  }

  function toggleRightTab(tab: Exclude<RightTab, null>) {
    setRightTab((current) => (current === tab ? null : tab));
  }

  async function handleSimulateFailure() {
    useStudioStore.setState({ simulateNextSaveFailure: true });
    useStudioStore.getState().updateEditor({});
    await save();
  }

  if (!workspace) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas p-8">
        <StudioWorkspaceOnboarding onChooseWorkspace={() => void chooseWorkspace()} />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas">
      {saveState === "error" && (
        <div className="fixed top-4 left-1/2 z-40 flex max-w-[640px] -translate-x-1/2 items-center gap-3 border border-line-strong bg-surface px-4 py-3 text-xs text-err shadow-overlay">
          <AlertTriangle size={14} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-medium">保存失败：</span>
            <span className="break-words">{saveError}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void save()}>
            重试保存
          </Button>
        </div>
      )}

      {/* Left Pane: Package List */}
      {docListOpen && (
        <aside className="flex w-[224px] shrink-0 flex-col border-r border-line bg-surface-soft">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-sm font-medium text-ink">主稿</span>
              <span className="text-xs text-ink-muted">{packages.length}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsCreating(true)}
                className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                aria-label="新建内容"
                title="新建内容主稿 (⌘N)"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                onClick={() => setDocListOpen(false)}
                className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                aria-label="收起主稿列表"
                title="收起主稿列表"
              >
                <PanelLeftClose size={14} />
              </button>
            </div>
          </div>

          <div className="space-y-2 border-b border-line px-3 py-2">
            <div className="relative flex items-center">
              <Search size={13} className="pointer-events-none absolute left-2 text-ink-muted" />
              <TextInput
                size="sm"
                data-studio-search
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索主稿 (⌘K)"
                className="w-full pr-7 pl-7"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="清空搜索"
                  className="absolute right-1 grid h-5 w-5 cursor-pointer place-items-center rounded-sm text-ink-muted hover:text-ink"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
              {[
                { id: "ALL" as const, label: "全部" },
                ...CONTENT_KIND_META.map((item) => ({ id: item.kind, label: item.label })),
              ].map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`shrink-0 cursor-pointer rounded-sm px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-hover text-ink"
                        : "text-ink-muted hover:bg-hover/60 hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Package List */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-ink-muted">
                <RefreshCw size={14} className="animate-spin" />
                <span>正在载入...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-3 text-center">
                <p className="text-xs text-ink-muted">
                  {packages.length === 0 ? "还没有内容主稿" : "没有匹配的主稿"}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-1">
                  {CONTENT_KIND_META.map((item) => (
                    <Button
                      key={item.kind}
                      variant="ghost"
                      size="sm"
                      onClick={() => openCreation(item.kind)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {filtered.map((item) => {
                  const isSelected = selectedId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void selectPackage(item.id)}
                      className={`group relative flex w-full cursor-pointer flex-col gap-1 px-3 py-3 text-left transition-colors ${
                        isSelected ? "bg-surface" : "hover:bg-hover/40"
                      }`}
                    >
                      {isSelected && (
                        <span className="pointer-events-none absolute top-0 bottom-0 left-0 w-0.5 bg-accent" />
                      )}
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`min-w-0 flex-1 truncate text-sm ${
                            isSelected ? "font-medium text-ink" : "text-ink-secondary"
                          }`}
                        >
                          {item.title || "未命名主稿"}
                        </span>
                        <span className="shrink-0 text-xs text-ink-muted">
                          {formatRelativeTime(item.updatedAt)}
                        </span>
                      </div>
                      <div className="text-xs text-ink-muted">
                        {contentKindLabel(item.kind)}
                        {item.mediaCount > 0 ? ` · ${item.mediaCount} 媒体` : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Center Stage: Unified Document Editor */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
        {/* Toolbar */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4">
          <div className="flex min-w-0 items-center gap-3">
            {!docListOpen && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDocListOpen(true)}
                title="展开主稿列表 (⌘K)"
              >
                <PanelLeftOpen size={13} />
                <span className="hidden sm:inline">主稿 ({packages.length})</span>
              </Button>
            )}

            {editor && (
              <span className="text-xs font-medium text-ink-secondary">
                {contentKindLabel(editor.kind)}
              </span>
            )}

            <StatusText tone={saveMeta.tone}>{saveMeta.label}</StatusText>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {(editor?.kind === "article" || editor?.kind === "imageArticle") && (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant={viewMode === "write" ? "primary" : "ghost"}
                  onClick={() => setViewMode("write")}
                >
                  编辑
                </Button>
                <Button
                  size="sm"
                  variant={viewMode === "preview" ? "primary" : "ghost"}
                  onClick={() => setViewMode("preview")}
                >
                  预览
                </Button>
              </div>
            )}

            {editor && (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant={rightTab === "drafts" ? "primary" : "secondary"}
                  onClick={() => toggleRightTab("drafts")}
                >
                  <Send size={13} />
                  <span>平台稿</span>
                  {drafts.length > 0 && <span>{drafts.length}</span>}
                </Button>
                <Button
                  size="sm"
                  variant={rightTab === "ai" ? "primary" : "secondary"}
                  onClick={() => toggleRightTab("ai")}
                >
                  <Sparkles size={13} />
                  <span className="hidden sm:inline">AI</span>
                </Button>
                <Button
                  size="sm"
                  variant={rightTab === "checks" ? "primary" : "secondary"}
                  onClick={() => toggleRightTab("checks")}
                >
                  <Check size={13} />
                  <span className="hidden sm:inline">检查</span>
                </Button>
              </div>
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={() => void save()}
              disabled={saveState === "saving" || saveState === "saved"}
            >
              保存
            </Button>

            {/* Overflow Menu */}
            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((open) => !open)}
                aria-label="更多操作"
                title="更多操作"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm border border-line bg-surface text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
              >
                <MoreHorizontal size={14} />
              </button>
              {moreMenuOpen && (
                <div className="absolute top-full right-0 z-30 mt-1 w-52 border border-line-strong bg-surface p-1 shadow-overlay">
                  {editor && (
                    <>
                      <div className="px-2 py-1 text-xs font-medium text-ink-muted">
                        派生其他形态
                      </div>
                      {CONTENT_KIND_META.filter((item) => item.kind !== editor.kind).map((item) => {
                        const Icon = KIND_ICONS[item.kind];
                        return (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              void derivePackage(item.kind);
                            }}
                            className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-xs text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                          >
                            <Icon size={12} className="text-ink-muted" />
                            <span>派生为 {item.label}</span>
                          </button>
                        );
                      })}
                      <div className="my-1 border-t border-line" />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      navigate("/publishing");
                    }}
                    className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left text-xs text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Send size={12} className="text-ink-muted" />
                      前往发布中心
                    </span>
                    <ArrowRight size={11} className="text-ink-faint" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      void loadPackages();
                    }}
                    className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-xs text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                  >
                    <RefreshCw size={12} className="text-ink-muted" />
                    <span>刷新主稿列表</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      navigate("/studio/classic");
                    }}
                    className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left text-xs text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                  >
                    <span className="inline-flex items-center gap-2">
                      <History size={12} className="text-ink-muted" />
                      经典 Markdown 工作区
                    </span>
                    <ChevronRight size={11} className="text-ink-faint" />
                  </button>
                  {editor && (
                    <>
                      <div className="my-1 border-t border-line" />
                      <div className="px-2 py-1 text-xs text-ink-muted">
                        版本 {editor.contentVersion.slice(0, 8)} · {editor.media.length} 媒体
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          void handleSimulateFailure();
                        }}
                        className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-xs text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                        title="下一次保存将显示失败状态且保留编辑内容"
                      >
                        <AlertTriangle size={12} />
                        <span>保存故障演练</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Document Area or Empty State (4 text buttons in 1 row) */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {editor ? (
            <ContentEditor preview={viewMode === "preview"} />
          ) : (
            <div className="grid h-full place-items-center bg-canvas p-6">
              <div className="space-y-4 text-center">
                <p className="text-sm text-ink-secondary">选择内容形态开始创建主稿</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {CONTENT_KIND_META.map((item) => (
                    <Button
                      key={item.kind}
                      variant="secondary"
                      size="md"
                      onClick={() => openCreation(item.kind)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Right On-Demand Inspector Drawer */}
      {rightTab && (
        <aside className="flex w-[320px] shrink-0 flex-col border-l border-line bg-surface-soft xl:w-[348px]">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-3">
            <span className="text-sm font-medium text-ink">
              {rightTab === "drafts"
                ? "平台适配稿"
                : rightTab === "ai"
                  ? "AI 创作辅助"
                  : "发布前内容检查"}
            </span>
            <button
              type="button"
              onClick={() => setRightTab(null)}
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
              aria-label="关闭右侧面板"
              title="收起工作栏"
            >
              <X size={14} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {rightTab === "drafts" && (
              <PlatformDraftPanel onShowChecks={() => setRightTab("checks")} />
            )}
            {rightTab === "ai" && <AiAssistantPanel />}
            {rightTab === "checks" && <ContentChecksPanel />}
          </div>
        </aside>
      )}
    </div>
  );
}
