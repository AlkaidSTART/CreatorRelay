import { WorkspaceDialog } from "../../../../components/WorkspaceDialog";
import { isTauri } from "@tauri-apps/api/core";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  FolderOpen,
  History,
  Image,
  Plus,
  Tags,
  X,
} from "../../../../components/Icons";
import { PlatformLogo } from "../../../../features/platform/PlatformLogo";
import { PLATFORM_CATEGORIES } from "../../../../data/demoData";
import { formatRelativeTime } from "../../../../utils/format";
import { getPlatformVisual } from "../../../../utils/platformStyle";

import type { useClassicStudio } from "../hooks/useClassicStudio";

type Props = ReturnType<typeof useClassicStudio>["documentDrawer"];

export function DocumentDrawer({
  navigate,
  selectedRevisionId,
  setSelectedRevisionId,
  revisionLabel,
  setRevisionLabel,
  assetPreviewUrl,
  setAssetPreviewUrl,
  assetPreviewMime,
  documentAssets,
  saveState,
  revisions,
  restoreRevision,
  createRevision,
  platformAccounts,
  publishTasks,
  createPublishTaskFromDraft,
  rightPanel,
  setRightPanel,
  showToast,
  selected,
  handleExportBundle,
  handleRevealAsset,
  handleImportAsset,
  handlePreviewAsset,
}: Props) {
  return (
    rightPanel !== "none" && (
      <WorkspaceDialog label="文章信息与版本历史" onDismiss={() => setRightPanel("none")}>
        <div className="flex h-12 items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-1 rounded-xl bg-hover p-0.5">
            <button
              onClick={() => setRightPanel("info")}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                rightPanel === "info"
                  ? "bg-surface text-ink shadow-2xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              文章信息
            </button>
            <button
              onClick={() => setRightPanel("history")}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                rightPanel === "history"
                  ? "bg-surface text-ink shadow-2xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              版本历史
            </button>
          </div>
          <button
            onClick={() => setRightPanel("none")}
            aria-label="关闭侧边抽屉"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-ink-muted hover:bg-hover hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>

        {rightPanel === "info" ? (
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
            {selected ? (
              <>
                {/* Publish Platforms */}
                <section>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">发布平台适配</span>
                    <button
                      onClick={() => navigate("/platforms")}
                      className="cursor-pointer text-[11px] font-medium text-accent hover:text-accent-deep"
                    >
                      管理
                    </button>
                  </div>
                  <div className="space-y-3">
                    {PLATFORM_CATEGORIES.map((category) => {
                      const groupAccounts = platformAccounts.filter(
                        (account) => account.category === category.id,
                      );
                      if (groupAccounts.length === 0) return null;
                      return (
                        <div key={category.id} className="space-y-1.5">
                          <span className="block text-[10.5px] font-medium text-ink-muted">
                            {category.label}
                          </span>
                          {groupAccounts.map((account) => {
                            const visual = getPlatformVisual(account.platformName);
                            const existing = publishTasks.find(
                              (task) =>
                                task.articleTitle === selected.title &&
                                task.platform === account.platformName,
                            );
                            return (
                              <div
                                key={account.id}
                                className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2"
                              >
                                <PlatformLogo platformName={account.platformName} size={20} />
                                <div className="min-w-0 flex-1">
                                  <strong className="block text-xs font-medium text-ink">
                                    {account.platformName}
                                  </strong>
                                  <small className="text-[11px] text-ink-muted">
                                    {existing ? "已加入发布队列" : account.contentFormats}
                                  </small>
                                </div>
                                <button
                                  onClick={() => {
                                    if (existing) {
                                      navigate("/publishing");
                                    } else {
                                      createPublishTaskFromDraft({
                                        articleTitle: selected.title,
                                        platform: account.platformName,
                                        platformMark: visual.mark,
                                        accountAlias: account.alias,
                                      });
                                    }
                                  }}
                                  aria-label={`为${account.platformName}创建平台稿`}
                                  className="grid h-6 w-6 cursor-pointer place-items-center rounded text-ink-secondary hover:bg-accent-soft hover:text-accent-deep"
                                >
                                  {existing ? (
                                    <Check size={13} className="text-ok" />
                                  ) : (
                                    <Plus size={13} />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-2.5 rounded-xl bg-sidebar px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
                    平台稿独立保存，主稿更新不会覆盖你在各平台的定制修改。
                  </p>
                </section>

                {/* Tags */}
                <section className="border-t border-line pt-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">标签</span>
                    <button
                      onClick={() => showToast("标签编辑正在准备中")}
                      aria-label="编辑标签"
                      className="grid h-6 w-6 cursor-pointer place-items-center rounded text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.tags.length > 0 ? (
                      selected.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg border border-accent-border bg-accent-soft px-2 py-1 text-[11px] text-accent-deep"
                        >
                          {tag}
                        </span>
                      ))
                    ) : (
                      <button
                        onClick={() => showToast("标签编辑正在准备中")}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-2.5 py-1 text-[11px] text-ink-secondary hover:border-accent hover:text-accent-deep"
                      >
                        <Tags size={12} />
                        添加标签
                      </button>
                    )}
                  </div>
                </section>

                {/* Assets */}
                <section className="border-t border-line pt-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">素材</span>
                    <button
                      onClick={() => void handleImportAsset()}
                      aria-label="导入素材"
                      className="grid h-6 w-6 cursor-pointer place-items-center rounded text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  {selected && isTauri() ? (
                    <div className="space-y-2">
                      {documentAssets.map((asset) => (
                        <div key={asset.path} className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePreviewAsset(asset.path)}
                            disabled={!asset.available}
                            title={asset.warning ?? asset.path}
                            className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] ${
                              asset.available
                                ? "border-line bg-surface text-ink-secondary hover:border-accent"
                                : "border-amber-300 bg-amber-50 text-amber-900"
                            }`}
                          >
                            <Image size={13} className="shrink-0 text-accent" />
                            <span className="truncate">{asset.path}</span>
                            <span className="ml-auto shrink-0 text-[10px]">
                              {asset.available ? `${Math.ceil(asset.size / 1024)} KB` : "无法定位"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRevealAsset(asset.path)}
                            disabled={!asset.available}
                            aria-label={`在文件管理器中定位 ${asset.path}`}
                            title="在文件管理器中定位"
                            className="grid w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface text-ink-muted hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ArrowUpRight size={11} />
                          </button>
                        </div>
                      ))}
                      {assetPreviewUrl && (
                        <div className="rounded-lg border border-line bg-surface p-2">
                          {assetPreviewMime === "image/svg+xml" ? (
                            <div className="text-[11px] text-ink-secondary">
                              SVG 素材已定位；为降低脚本注入风险，不在 WebView 中内联预览。
                            </div>
                          ) : (
                            <img
                              src={assetPreviewUrl}
                              alt="工作区素材预览"
                              className="max-h-36 w-full rounded object-contain"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (assetPreviewUrl !== "svg-asset-located")
                                URL.revokeObjectURL(assetPreviewUrl);
                              setAssetPreviewUrl("");
                            }}
                            className="mt-2 text-[10px] text-accent"
                          >
                            关闭预览
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleImportAsset()}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface px-3 py-2.5 text-left text-[11.5px] text-ink-secondary transition-colors hover:border-accent hover:text-ink"
                      >
                        <Image size={14} className="shrink-0 text-accent" />
                        <span className="flex-1">添加素材并插入相对引用</span>
                        <ChevronRight size={12} className="shrink-0 text-ink-muted" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => showToast("选择桌面工作区及文章后即可导入素材")}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface px-3 py-2.5 text-left text-[11.5px] text-ink-secondary transition-colors hover:border-accent hover:text-ink"
                    >
                      <Image size={14} className="shrink-0 text-accent" />
                      <span className="flex-1">选择文章后从本地添加素材</span>
                      <ChevronRight size={12} className="shrink-0 text-ink-muted" />
                    </button>
                  )}
                </section>

                {/* Source Version */}
                <section className="border-t border-line pt-4">
                  <span className="mb-2.5 block text-xs font-semibold text-ink">当前版本</span>
                  <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-sm bg-subtle text-ink-secondary">
                      <Clock3 size={13} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <strong className="block text-xs font-medium text-ink">主稿版本 03</strong>
                      <small className="text-xs text-ink-muted">
                        {formatRelativeTime(selected.updatedAt)} · 最新
                      </small>
                    </div>
                    <Check size={13} className="shrink-0 text-ok" />
                  </div>
                </section>
              </>
            ) : (
              <div className="py-12 text-center text-xs text-ink-muted">选择文章后查看详情</div>
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-y-auto p-4">
            <p className="mb-3 text-[11.5px] leading-relaxed text-ink-secondary">
              版本存储在应用数据目录中的独立 Git 仓库，不会在工作区创建 .git；自动保存不会创建版本。
            </p>
            <div className="mb-4 flex gap-2">
              <input
                value={revisionLabel}
                onChange={(event) => setRevisionLabel(event.target.value)}
                aria-label="版本说明"
                placeholder="版本说明（可选）"
                maxLength={120}
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => {
                  void createRevision(revisionLabel.trim() || undefined);
                  setRevisionLabel("");
                }}
                disabled={!selected || saveState === "saving" || saveState === "error"}
                className="shrink-0 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-accent-on disabled:cursor-not-allowed disabled:opacity-50"
              >
                保存版本
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleExportBundle()}
              disabled={!selected}
              className="mb-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-secondary hover:border-accent disabled:opacity-50"
            >
              <FolderOpen size={12} />
              导出文章与引用素材
            </button>
            <div className="space-y-4">
              {revisions.map((revision, index) => (
                <div key={revision.id} className="relative flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full border-2 ${
                        index === 0 ? "border-accent bg-accent" : "border-line-strong bg-surface"
                      }`}
                    />
                    {index < revisions.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
                  </div>
                  <div className="min-w-0 flex-1 pb-2">
                    <div className="flex items-center gap-2">
                      <strong className="text-xs font-medium text-ink">{revision.label}</strong>
                      {index === 0 && (
                        <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-deep">
                          当前
                        </span>
                      )}
                    </div>
                    <small className="mt-0.5 block text-[11px] text-ink-muted">
                      {formatRelativeTime(revision.createdAt)}
                    </small>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                      {revision.preview}
                    </p>
                    {selectedRevisionId === revision.id && revision.diff && (
                      <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-hover p-2 font-mono text-[10px] leading-relaxed text-ink-secondary">
                        {revision.diff}
                      </pre>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRevisionId((current) =>
                          current === revision.id ? "" : revision.id,
                        )
                      }
                      className="mt-2 mr-3 text-[11px] font-medium text-accent hover:text-accent-deep"
                    >
                      {selectedRevisionId === revision.id ? "隐藏差异" : "查看差异"}
                    </button>
                    {index > 0 && (
                      <button
                        onClick={() => void restoreRevision(revision)}
                        className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-deep"
                      >
                        恢复此版本
                        <ArrowRight size={11} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-auto flex items-center gap-2 border-t border-line pt-3 text-[11px] text-ink-muted">
              <History size={12} />
              <span>Git 历史保存在应用数据目录</span>
            </div>
          </div>
        )}
      </WorkspaceDialog>
    )
  );
}
