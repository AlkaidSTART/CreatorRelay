import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { useUiStore, useWorkspaceStore } from "../../stores";
import { THEMES } from "../../utils/themes";

type RuntimeDiagnosticsSummary = {
  databasePath: string;
};

export function SettingsPage() {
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
    <main className="flex h-full min-w-0 flex-col bg-canvas">
      <PageHeader title="常规与外观" />

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-3xl space-y-8">
          {/* Theme Radio List */}
          <section className="space-y-3">
            <h2 className="text-md font-medium text-ink">外观主题</h2>
            <div
              className="divide-y divide-line border-y border-line"
              role="radiogroup"
              aria-label="选择应用主题"
            >
              {THEMES.map((item) => {
                const isActive = item.id === theme;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => {
                      setTheme(item.id);
                      showToast(`已切换为「${item.name}」主题`);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-3 text-left transition-colors hover:bg-hover/40"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`grid h-4 w-4 place-items-center rounded-full border ${
                          isActive ? "border-accent" : "border-line-strong"
                        }`}
                      >
                        {isActive && <span className="h-2 w-2 rounded-full bg-accent" />}
                      </span>
                      <div className="flex items-center gap-1" aria-hidden="true">
                        {item.swatches.map((color) => (
                          <span
                            key={color}
                            className="h-3 w-3 rounded-full border border-black/15"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                      <span className="text-sm font-medium text-ink">{item.name}</span>
                    </div>
                    {item.isDark && <span className="text-xs text-ink-muted">深色</span>}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Workspace Info */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-md font-medium text-ink">工作区与存储</h2>
              <Button variant="secondary" size="sm" onClick={() => void chooseWorkspace()}>
                切换工作区
              </Button>
            </div>

            <div className="divide-y divide-line border-y border-line text-sm">
              <div className="grid grid-cols-[160px_1fr] items-center gap-4 px-3 py-3">
                <span className="text-ink-muted">当前工作区路径</span>
                <span className="truncate text-ink">{workspace?.path ?? "尚未选择工作区"}</span>
              </div>
              <div className="grid grid-cols-[160px_1fr] items-center gap-4 px-3 py-3">
                <span className="text-ink-muted">SQLite 索引库</span>
                <span className="break-all text-ink">
                  {databasePath ?? "由本地核心服务在应用数据目录管理"}
                </span>
              </div>
              <div className="grid grid-cols-[160px_1fr] items-center gap-4 px-3 py-3">
                <span className="text-ink-muted">素材与导出目录</span>
                <span className="break-all text-ink">
                  {workspace?.path ? `${workspace.path}/assets · exports` : "选择工作区后创建"}
                </span>
              </div>
            </div>
          </section>

          {/* Local Index */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-md font-medium text-ink">本地索引</h2>
              <Button variant="secondary" size="sm" onClick={() => void rebuildIndex()}>
                {rebuilding ? "正在重建..." : "重建本地索引"}
              </Button>
            </div>
            <p className="text-xs text-ink-muted">
              索引重建只扫描当前工作区内的 Markdown 文件，不修改文章正文或历史版本。
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
