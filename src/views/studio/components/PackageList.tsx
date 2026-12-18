import { WorkspaceDialog } from "../../../components/WorkspaceDialog";
import { Button } from "../../../components/Button";
import { Plus, RefreshCw, Search, X } from "../../../components/Icons";
import { TextInput } from "../../../components/TextInput";
import { CONTENT_KIND_META, contentKindLabel } from "../../../types/content";
import { formatRelativeTime } from "../../../utils/format";
import type { useContentStudio } from "../hooks/useContentStudio";

type Props = ReturnType<typeof useContentStudio>["packageList"];

export function PackageList({
  packages,
  filter,
  setFilter,
  query,
  setQuery,
  selectedId,
  loading,
  selectPackage,
  setIsCreating,
  docListOpen,
  setDocListOpen,
  filtered,
  openCreation,
}: Props) {
  return (
    docListOpen && (
      <WorkspaceDialog label="主稿列表" onDismiss={() => setDocListOpen(false)}>
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-sm font-medium text-ink">主稿</span>
            <span className="text-xs text-ink-muted">{packages.length}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setDocListOpen(false);
                setIsCreating(true);
              }}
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
              aria-label="关闭主稿列表"
              title="关闭主稿列表"
            >
              <X size={14} />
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
                    active ? "bg-hover text-ink" : "text-ink-muted hover:bg-hover/60 hover:text-ink"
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
                    onClick={() => {
                      setDocListOpen(false);
                      openCreation(item.kind);
                    }}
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
                    onClick={() => {
                      setDocListOpen(false);
                      void selectPackage(item.id);
                    }}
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
      </WorkspaceDialog>
    )
  );
}
