import { Button } from "../../../components/Button";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  History,
  MoreHorizontal,
  PanelLeftOpen,
  RefreshCw,
  Send,
  Sparkles,
} from "../../../components/Icons";
import { StatusText } from "../../../components/StatusText";
import { CONTENT_KIND_META, contentKindLabel } from "../../../types/content";
import { KIND_ICONS } from "../model";
import type { useContentStudio } from "../hooks/useContentStudio";

type Props = ReturnType<typeof useContentStudio>["studioToolbar"];

export function StudioToolbar({
  saveMeta,
  navigate,
  packages,
  drafts,
  editor,
  saveState,
  loadPackages,
  save,
  derivePackage,
  viewMode,
  setViewMode,
  docListOpen,
  setDocListOpen,
  rightTab,
  moreMenuOpen,
  setMoreMenuOpen,
  moreMenuRef,
  toggleRightTab,
  handleSimulateFailure,
}: Props) {
  return (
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

        {editor && <StatusText tone={saveMeta.tone}>{saveMeta.label}</StatusText>}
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

        {editor && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => void save()}
            disabled={saveState === "saving" || saveState === "saved"}
          >
            保存
          </Button>
        )}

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
                  <div className="px-2 py-1 text-xs font-medium text-ink-muted">派生其他形态</div>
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
  );
}
