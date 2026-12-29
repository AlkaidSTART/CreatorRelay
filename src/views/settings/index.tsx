import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "../../components/Button";
import { Check, FolderOpen, RefreshCw } from "../../components/Icons";
import { StaggerGroup, StaggerItem } from "../../components/MotionPrimitives";
import { PageHeader } from "../../components/PageHeader";
import { SNAPPY_SPRING } from "../../lib/motion";
import { useUiStore, useWorkspaceStore } from "../../stores";
import { THEMES } from "../../utils/themes";

type RuntimeDiagnosticsSummary = {
  databasePath: string;
};

export function SettingsPage() {
  const reducedMotion = useReducedMotion();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const chooseWorkspace = useWorkspaceStore((state) => state.chooseWorkspace);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const showToast = useUiStore((state) => state.showToast);
  const setError = useUiStore((state) => state.setError);
  const [rebuilding, setRebuilding] = useState(false);
  const [databasePath, setDatabasePath] = useState<string | null>(null);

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

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader title="常规与外观" description="个性化色彩主题与本地工作区存储设置" />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="max-w-4xl space-y-10">
          {/* Animated Visual Theme Picker Grid */}
          <section className="space-y-4">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">外观主题</h2>
            <div role="radiogroup" aria-label="选择应用主题">
              <StaggerGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {THEMES.map((item) => {
                  const isActive = item.id === theme;
                  return (
                    <StaggerItem key={item.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => {
                          setTheme(item.id);
                          showToast(`已切换为「${item.name}」主题`);
                        }}
                        className="group relative flex h-full w-full cursor-pointer flex-col gap-3 rounded-md p-2 text-left transition-colors hover:bg-hover/35 active:scale-[0.985]"
                      >
                        {isActive && (
                          <motion.span
                            layoutId={reducedMotion ? undefined : "cr-theme-active-ring"}
                            transition={SNAPPY_SPRING}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-md ring-1.5 ring-accent"
                          />
                        )}
                        {/* Live Mini Preview */}
                        <div
                          aria-hidden="true"
                          className="relative flex h-24 w-full overflow-hidden rounded-sm p-2.5 ring-1 ring-line"
                          style={{ backgroundColor: item.swatches[0] }}
                        >
                          <div className="flex w-10 shrink-0 flex-col gap-1.5 pr-2">
                            <span
                              className="h-2.5 w-full rounded-full"
                              style={{ backgroundColor: item.swatches[1] }}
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
                                className="h-1.5 w-10 rounded-full opacity-22"
                                style={{ backgroundColor: item.inkColor }}
                              />
                              <span
                                className="ml-auto h-3 w-7 rounded-full"
                                style={{ backgroundColor: item.buttonColor }}
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <span
                                className="h-6 rounded-xs"
                                style={{ backgroundColor: item.swatches[1] }}
                              />
                              <span
                                className="h-6 rounded-xs opacity-60"
                                style={{ backgroundColor: item.swatches[1] }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-2 px-0.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-ink">{item.name}</span>
                              {item.isDark && (
                                <span className="rounded-full bg-surface-high px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                                  深色
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] font-medium tracking-[0.02em] text-ink-faint">
                              {item.subtitle}
                            </p>
                            <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
                            <div className="mt-2.5 flex items-center gap-1.5" aria-hidden="true">
                              {[
                                item.swatches[0],
                                item.swatches[1],
                                item.swatches[2],
                                item.buttonColor,
                              ].map((color, idx) => (
                                <span
                                  key={`${item.id}-${idx}`}
                                  className="h-3 w-3 rounded-full ring-1 ring-line-strong/80"
                                  style={{ backgroundColor: color }}
                                />
                              ))}
                            </div>
                          </div>
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 grid h-5.5 w-5.5 shrink-0 place-items-center rounded-full transition-colors ${
                              isActive ? "bg-accent text-accent-on" : "border border-input"
                            }`}
                          >
                            {isActive && <Check size={12} strokeWidth={2.5} />}
                          </span>
                        </div>
                      </button>
                    </StaggerItem>
                  );
                })}
              </StaggerGroup>
            </div>
          </section>

          {/* Workspace Info */}
          <section className="space-y-3">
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
        </div>
      </div>
    </main>
  );
}
