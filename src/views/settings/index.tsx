import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Button } from "@/components/Button";
import { Check, FolderOpen, Moon, Palette, RefreshCw, Sun } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";
import { useOperationsStore, usePlatformStore, useStudioStore, useUiStore, useWorkspaceStore } from "@/stores";
import { DISMISSED_EXTENSION_NOTICES_KEY } from "@/views/publishing/hooks/usePublishing";
import { ACCENT_THEMES, BACKGROUND_THEMES, getAccentTheme, splitThemeId } from "@/utils/themes";

type RuntimeDiagnosticsSummary = {
  databasePath: string;
};

export function SettingsPage() {
  const workspace = useWorkspaceStore((state) => state.workspace);
  const chooseWorkspace = useWorkspaceStore((state) => state.chooseWorkspace);
  const theme = useUiStore((state) => state.theme);
  const setBackgroundTheme = useUiStore((state) => state.setBackgroundTheme);
  const setAccentTheme = useUiStore((state) => state.setAccentTheme);
  const sopGuideSkipped = useUiStore((state) => state.sopGuideSkipped);
  const skipSopGuide = useUiStore((state) => state.skipSopGuide);
  const restoreSopGuide = useUiStore((state) => state.restoreSopGuide);
  const showToast = useUiStore((state) => state.showToast);
  const setError = useUiStore((state) => state.setError);
  const [rebuilding, setRebuilding] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [databasePath, setDatabasePath] = useState<string | null>(null);

  const { background, accent } = splitThemeId(theme);
  const isDark = background === "dark";
  const activeAccent = getAccentTheme(accent);

  useEffect(() => {
    if (!isTauri()) return;
    void invoke<RuntimeDiagnosticsSummary>("get_runtime_diagnostics")
      .then((info) => setDatabasePath(info.databasePath))
      .catch(() => {});
  }, []);

  async function rebuildIndex() {
    if (!isTauri()) {
      showToast("请在桌面端重建工作区索引");
      return;
    }
    setRebuilding(true);
    try {
      const count = await invoke<number>("rebuild_workspace_index");
      await useWorkspaceStore.getState().loadDocuments(useWorkspaceStore.getState().query);
      showToast(`索引重建完成，发现 ${count} 篇文章`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRebuilding(false);
    }
  }

  async function clearLocalCache() {
    setClearingCache(true);
    try {
      try {
        globalThis.localStorage?.removeItem(DISMISSED_EXTENSION_NOTICES_KEY);
      } catch {
        // Ignore storage access errors.
      }
      if (!isTauri()) {
        try {
          globalThis.localStorage?.removeItem("creatorrelay.demo.documents");
          for (const key of Object.keys(globalThis.localStorage ?? {})) {
            if (key.startsWith("creatorrelay.demo.content.")) {
              globalThis.localStorage.removeItem(key);
            }
          }
        } catch {
          // Ignore storage access errors.
        }
        useStudioStore.getState().clearLocalDemoStorage();
        showToast("已清空浏览器演示缓存（主稿、平台稿与已忽略提醒）");
        return;
      }
      await Promise.all([
        useStudioStore.getState().resetForWorkspace(),
        useOperationsStore.getState().initialize(true),
        usePlatformStore.getState().initialize(true),
      ]);
      showToast("已重新加载当前工作区状态并重置已忽略提醒");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setClearingCache(false);
    }
  }

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="常规与外观"
        description="分别设置背景主题与颜色图标主题，以及本地工作区存储"
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="max-w-4xl space-y-10">
          {/* Background Theme Picker */}
          <section className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">背景主题</h2>
              <p className="text-xs text-ink-muted">控制界面底色、文字对比度与品牌图标明暗风格</p>
            </div>
            <div role="radiogroup" aria-label="选择背景主题">
              <div className="grid gap-5 sm:grid-cols-2">
                {BACKGROUND_THEMES.map((item) => {
                  const isActive = item.id === background;
                  const previewSoft = item.isDark ? activeAccent.darkSoft : activeAccent.lightSoft;
                  const previewButton = item.isDark
                    ? activeAccent.darkButton
                    : activeAccent.lightButton;
                  const Icon = item.isDark ? Moon : Sun;
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => {
                          if (isActive) return;
                          setBackgroundTheme(item.id);
                          showToast(`背景主题已切换为「${item.name}」`);
                        }}
                        className="group relative flex h-full w-full cursor-pointer flex-col gap-3 rounded-md p-2 text-left transition-colors hover:bg-hover/35 active:scale-[0.985]"
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 rounded-md ring-[1.5px] ring-accent transition-opacity duration-150 ${
                            isActive ? "opacity-100" : "opacity-0"
                          }`}
                        />
                        {/* Live Mini Preview */}
                        <div
                          aria-hidden="true"
                          className="relative flex h-24 w-full overflow-hidden rounded-sm p-2.5 ring-1 ring-line"
                          style={{ backgroundColor: item.sidebarColor }}
                        >
                          <div className="flex w-12 shrink-0 flex-col gap-1.5 pr-2">
                            <span
                              className="h-2.5 w-full rounded-full"
                              style={{ backgroundColor: previewSoft }}
                            />
                            <span
                              className="h-1.5 w-3/4 rounded-full opacity-45"
                              style={{ backgroundColor: item.inkColor }}
                            />
                            <span
                              className="h-1.5 w-4/5 rounded-full opacity-25"
                              style={{ backgroundColor: item.inkColor }}
                            />
                          </div>
                          <div
                            className={`flex flex-1 flex-col justify-between rounded-sm p-2 shadow-sm ${
                              item.isDark ? "ring-1 ring-white/10" : "ring-1 ring-black/4"
                            }`}
                            style={{ backgroundColor: item.surfaceColor }}
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-1.5 w-12 rounded-full opacity-22"
                                style={{ backgroundColor: item.inkColor }}
                              />
                              <span
                                className="ml-auto h-3 w-8 rounded-full"
                                style={{ backgroundColor: previewButton }}
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <span
                                className="h-6 rounded-xs"
                                style={{ backgroundColor: previewSoft }}
                              />
                              <span
                                className="h-6 rounded-xs opacity-60"
                                style={{ backgroundColor: previewSoft }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 px-0.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Icon
                                size={14}
                                className={isActive ? "text-accent" : "text-ink-muted"}
                              />
                              <span className="text-sm font-semibold text-ink">{item.name}</span>
                              <span className="text-[11px] font-medium text-ink-faint">
                                {item.subtitle}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
                          </div>
                          <span
                            aria-hidden="true"
                            className={`grid h-5.5 w-5.5 shrink-0 place-items-center rounded-full transition-colors ${
                              isActive ? "bg-accent text-accent-on" : "border border-input"
                            }`}
                          >
                            {isActive && <Check size={12} strokeWidth={2.5} />}
                          </span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Color & Icon Theme Picker */}
          <section className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                颜色图标主题
              </h2>
              <p className="text-xs text-ink-muted">
                控制激活图标、选中胶囊、主按钮与图表主线的点缀色彩
              </p>
            </div>
            <div role="radiogroup" aria-label="选择颜色图标主题">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {ACCENT_THEMES.map((item) => {
                  const isActive = item.id === accent;
                  const swatch = isDark ? item.darkAccent : item.lightAccent;
                  const soft = isDark ? item.darkSoft : item.lightSoft;
                  const onAccent = isDark ? item.darkOnAccent : item.lightOnAccent;
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => {
                          if (isActive) return;
                          setAccentTheme(item.id);
                          showToast(`颜色图标已切换为「${item.name}」`);
                        }}
                        className={`group relative flex h-full w-full cursor-pointer flex-col gap-3 rounded-md border bg-surface/60 p-3.5 text-left transition-colors hover:bg-hover/40 active:scale-[0.985] ${
                          isActive ? "border-transparent" : "border-border"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 rounded-md ring-[1.5px] ring-accent transition-opacity duration-150 ${
                            isActive ? "opacity-100" : "opacity-0"
                          }`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="grid h-8 w-8 place-items-center rounded-sm"
                              style={{ backgroundColor: soft, color: swatch }}
                            >
                              <Palette size={15} strokeWidth={1.9} />
                            </span>
                            <span
                              aria-hidden="true"
                              className="grid h-5 w-5 place-items-center rounded-full ring-1 ring-line-strong/80"
                              style={{ backgroundColor: swatch, color: onAccent }}
                            >
                              {isActive && <Check size={11} strokeWidth={3} />}
                            </span>
                          </div>
                          <span
                            aria-hidden="true"
                            className={`h-2.5 w-8 rounded-full`}
                            style={{ backgroundColor: isDark ? item.darkButton : item.lightButton }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-ink">{item.name}</span>
                            <span className="text-[11px] font-medium text-ink-faint">
                              {item.subtitle}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Workspace Info */}
          <section className="space-y-3 border-t border-line pt-7">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                工作区与存储
              </h2>
              <Button variant="secondary" size="sm" onClick={() => void chooseWorkspace()}>
                <FolderOpen size={13} />
                切换工作区
              </Button>
            </div>

            <div className="divide-y divide-line border-t border-b border-line text-sm">
              <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                <span className="text-xs font-medium text-ink-muted">当前工作区路径</span>
                <span className="truncate font-medium text-ink">
                  {workspace?.path ?? "尚未选择工作区"}
                </span>
              </div>
              <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                <span className="text-xs font-medium text-ink-muted">SQLite 索引库</span>
                <span className="break-all text-ink-secondary">
                  {databasePath ?? "由本地核心服务在应用数据目录管理"}
                </span>
              </div>
              <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                <span className="text-xs font-medium text-ink-muted">素材与导出目录</span>
                <span className="break-all text-ink-secondary">
                  {workspace?.path ? `${workspace.path}/assets · exports` : "选择工作区后创建"}
                </span>
              </div>
            </div>
          </section>

          {/* Local Index */}
          <section className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-7">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">本地索引</h2>
              <p className="text-xs text-ink-muted">
                索引重建只扫描当前工作区内的 Markdown 文件，不修改文章正文或历史版本。
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void rebuildIndex()}>
              <RefreshCw size={13} className={rebuilding ? "animate-spin" : ""} />
              {rebuilding ? "正在重建..." : "重建本地索引"}
            </Button>
          </section>

          {/* SOP Guide & Cache */}
          <section className="space-y-4 border-t border-line pt-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                  创作发布流程引导
                </h2>
                <p className="text-xs text-ink-muted">
                  当前状态：{sopGuideSkipped ? "已永久跳过" : "显示中"}。可在任意流程页点击「跳过」永久隐藏，或在此恢复。
                </p>
              </div>
              {sopGuideSkipped ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    restoreSopGuide();
                    showToast("已恢复创作发布流程引导");
                  }}
                >
                  恢复流程引导
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    skipSopGuide();
                    showToast("已永久跳过创作发布流程引导");
                  }}
                >
                  永久跳过引导
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">缓存与状态刷新</h3>
                <p className="text-xs text-ink-muted">
                  {isTauri()
                    ? "重新从当前工作区加载主稿、账号、任务和作品状态，并重置已忽略的扩展提醒（不删除磁盘文件）。"
                    : "清空浏览器 localStorage 中的演示主稿、平台稿与已忽略提醒缓存。"}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={clearingCache}
                onClick={() => void clearLocalCache()}
              >
                <RefreshCw size={13} className={clearingCache ? "animate-spin" : ""} />
                {clearingCache ? "处理中..." : isTauri() ? "重新加载当前工作区" : "清空本地演示缓存"}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
