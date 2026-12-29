import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Button } from "../../../components/Button";
import { RefreshCw } from "../../../components/Icons";
import { PageHeader } from "../../../components/PageHeader";
import { StatusText } from "../../../components/StatusText";
import { useUiStore } from "../../../stores";

type RuntimeDiagnostics = {
  appVersion: string;
  dataDir: string;
  databasePath: string;
  logPath: string;
  schemaVersion: number;
  targetSchemaVersion: number;
  workspacePath?: string | null;
  logAvailable: boolean;
  databaseIntegrity: string;
  uptimeSeconds: number;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function DiagnosticsPage() {
  const showToast = useUiStore((state) => state.showToast);
  const setError = useUiStore((state) => state.setError);
  const [diagnostics, setDiagnostics] = useState<RuntimeDiagnostics | null>(null);
  const [diagnosticsError, setDiagnosticsError] = useState("");
  const [diagnosticsBusy, setDiagnosticsBusy] = useState("");

  async function refreshDiagnostics() {
    if (!isTauri()) return;
    try {
      setDiagnostics(await invoke<RuntimeDiagnostics>("get_runtime_diagnostics"));
      setDiagnosticsError("");
    } catch (cause) {
      setDiagnosticsError(errorMessage(cause));
    }
  }

  useEffect(() => {
    void refreshDiagnostics();
  }, []);

  async function runProbe(probe: "ipc_payload" | "database_error" | "invalid_path") {
    if (!isTauri()) {
      showToast("诊断探针仅在桌面应用中运行");
      return;
    }
    setDiagnosticsBusy(probe);
    setError("");
    try {
      if (probe === "invalid_path") {
        await invoke("set_workspace_path", {
          path: "/__creatorrelay_missing_m1_ipc_probe__",
        });
        setError("诊断失败：非法路径探针未返回预期错误");
      } else {
        await invoke("run_diagnostic_probe", { probe });
        setError("诊断失败：错误探针未返回预期错误");
      }
    } catch (cause) {
      setError(errorMessage(cause));
      await refreshDiagnostics();
    } finally {
      setDiagnosticsBusy("");
    }
  }

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="运行时诊断"
        description="查看本地核心状态、数据库完整性、日志路径与诊断探针"
        actions={
          <Button variant="secondary" size="sm" onClick={() => void refreshDiagnostics()}>
            <RefreshCw size={13} />
            刷新状态
          </Button>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="max-w-4xl space-y-10">
          <section className="space-y-4">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">运行时状态</h2>

            {diagnostics ? (
              <div className="divide-y divide-line border-t border-b border-line text-sm">
                <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                  <span className="text-xs font-medium text-ink-muted">应用版本与时长</span>
                  <span className="tabular-nums text-ink">
                    {diagnostics.appVersion} · {diagnostics.uptimeSeconds}s
                  </span>
                </div>
                <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                  <span className="text-xs font-medium text-ink-muted">Schema / 完整性</span>
                  <StatusText tone="ok" variant="plain">
                    v{diagnostics.schemaVersion} / v{diagnostics.targetSchemaVersion} ·{" "}
                    {diagnostics.databaseIntegrity}
                  </StatusText>
                </div>
                <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                  <span className="text-xs font-medium text-ink-muted">数据库路径</span>
                  <span className="break-all text-ink-secondary">{diagnostics.databasePath}</span>
                </div>
                <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                  <span className="text-xs font-medium text-ink-muted">脱敏日志</span>
                  <span className="break-all text-ink-secondary">
                    {diagnostics.logPath} ({diagnostics.logAvailable ? "可用" : "未生成"})
                  </span>
                </div>
                <div className="grid grid-cols-1 items-center gap-1 px-1 py-4 sm:grid-cols-[160px_1fr] sm:gap-4">
                  <span className="text-xs font-medium text-ink-muted">数据目录 / 工作区</span>
                  <span className="break-all text-ink-secondary">
                    {diagnostics.dataDir} · {diagnostics.workspacePath ?? "未设置工作区"}
                  </span>
                </div>
              </div>
            ) : diagnosticsError ? (
              <p className="border-y border-line py-4 text-sm text-err">{diagnosticsError}</p>
            ) : (
              <p className="border-y border-line py-4 text-sm text-ink-muted">
                {isTauri() ? "正在读取运行时诊断..." : "浏览器预览不连接本地数据库和日志。"}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(diagnosticsBusy)}
                onClick={() => void runProbe("invalid_path")}
              >
                测试非法参数 IPC
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(diagnosticsBusy)}
                onClick={() => void runProbe("ipc_payload")}
              >
                测试日志脱敏
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(diagnosticsBusy)}
                onClick={() => void runProbe("database_error")}
              >
                测试数据库错误
              </Button>
            </div>
          </section>

          <section className="space-y-2 border-t border-line pt-7">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                外部 MCP 扩展
              </h2>
              <StatusText tone="muted" variant="plain">
                规划中
              </StatusText>
            </div>
            <p className="text-xs text-ink-muted">
              内置 MCP 工具与安全审计可在「AI 助手」页面使用，外部自定义 MCP Server 将在后续开放。
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
