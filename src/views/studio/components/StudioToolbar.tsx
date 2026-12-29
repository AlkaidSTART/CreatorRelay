import { Button } from "../../../components/Button";
import { SegmentedTabs } from "../../../components/MotionPrimitives";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  History,
  MoreHorizontal,
  Search,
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

  setDocListOpen,
  rightTab,
  moreMenuOpen,
  setMoreMenuOpen,
  moreMenuRef,
  toggleRightTab,
  handleSimulateFailure,
}: Props) {
  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-line px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => setDocListOpen(true)}
          title="打开主稿列表 (⌘K)"
          className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full px-2.5 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-hover/70 hover:text-ink"
        >
          <Search size={14} className="text-ink-muted" />
          <span className="hidden sm:inline">主稿</span>
          <span className="tabular-nums text-xs text-ink-muted">{packages.length}</span>
        </button>

        {editor && (
          <>
            <span aria-hidden="true" className="h-3.5 w-px bg-line" />
            <span className="text-xs font-medium text-ink-muted">
              {contentKindLabel(editor.kind)}
            </span>
            <StatusText tone={saveMeta.tone} variant="plain">
              {saveMeta.label}
            </StatusText>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {(editor?.kind === "article" || editor?.kind === "imageArticle") && (
          <SegmentedTabs
            items={[
              { id: "write" as const, label: "编辑" },
              { id: "preview" as const, label: "预览" },
            ]}
            value={viewMode}
            onChange={setViewMode}
            layoutId="studio-view-mode"
            ariaLabel="编辑视图模式"
            size="sm"
          />
        )}

        {editor && (
          <nav
            className="flex items-center gap-0.5 border-r border-line pr-2.5"
            aria-label="文档工具"
          >
            {(
              [
                { id: "drafts" as const, label: "平台稿", icon: Send, count: drafts.length },
                { id: "ai" as const, label: "AI", icon: Sparkles, count: 0 },
                { id: "checks" as const, label: "检查", icon: Check, count: 0 },
              ] as const
            ).map(({ id, label, icon: Icon, count }) => {
              const active = rightTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleRightTab(id)}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "text-ink-secondary hover:bg-hover/70 hover:text-ink"
                  }`}
                >
                  <Icon size={13} className={active ? "text-accent" : "text-ink-muted"} />
                  <span className={id === "drafts" ? "" : "hidden sm:inline"}>{label}</span>
                  {count > 0 && (
                    <span className="text-xs tabular-nums text-ink-muted">{count}</span>
                  )}
                </button>
              );
            })}
          </nav>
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
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-secondary transition-colors hover:bg-hover/70 hover:text-ink"
          >
            <MoreHorizontal size={16} />
          </button>
          {moreMenuOpen && (
            <div className="m3-menu absolute top-full right-0 z-30 mt-1.5 w-56">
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
