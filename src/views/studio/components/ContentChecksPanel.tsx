import { useEffect, useMemo, useState } from "react";
import { usePlatformStore } from "../../../stores/platformStore";
import { usePluginStore } from "../../../stores/pluginStore";
import { useStudioStore } from "../../../stores/studioStore";
import { evaluateContentChecks, type CheckReport } from "../../../utils/contentChecks";
import { buildDraftTargets } from "../../../utils/contentTargets";
import { Button } from "../../../components/Button";
import { Select } from "../../../components/Select";
import { StatusText } from "../../../components/StatusText";

function ReportView({ report }: { report: CheckReport }) {
  const errors = report.items.filter((item) => item.level === "error");
  const warnings = report.items.filter((item) => item.level === "warning");
  const unchecked = report.items.filter((item) => item.level === "unchecked");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-3 text-center">
        <div>
          <div className="text-[20px] font-semibold tabular-nums text-err">{report.errorCount}</div>
          <div className="mt-0.5 text-xs text-ink-muted">错误</div>
        </div>
        <div>
          <div className="text-[20px] font-semibold tabular-nums text-warn">
            {report.warningCount}
          </div>
          <div className="mt-0.5 text-xs text-ink-muted">警告</div>
        </div>
        <div>
          <div className="text-[20px] font-semibold tabular-nums text-ink-secondary">
            {report.uncheckedCount}
          </div>
          <div className="mt-0.5 text-xs text-ink-muted">未检查</div>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">{report.targetLabel}</span>
          {report.verified && (
            <StatusText tone={report.errorCount === 0 ? "ok" : "err"} variant="plain">
              {report.errorCount === 0 ? "通过" : "失败"}
            </StatusText>
          )}
        </div>
        {!report.verified && (
          <p className="text-xs text-ink-muted">该目标无可用形态规则，暂不判定通过。</p>
        )}
      </div>

      {errors.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-medium text-err">硬性错误</h4>
          <div className="divide-y divide-line border-y border-line">
            {errors.map((item) => (
              <p key={`${item.id}-error`} className="py-2 text-xs text-err">
                {item.label}：{item.message}
              </p>
            ))}
          </div>
        </section>
      )}

      {warnings.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-medium text-warn">警告</h4>
          <div className="divide-y divide-line border-y border-line">
            {warnings.map((item) => (
              <p key={`${item.id}-warning`} className="py-2 text-xs text-warn">
                {item.label}：{item.message}
              </p>
            ))}
          </div>
        </section>
      )}

      {unchecked.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-medium text-ink-muted">未检查</h4>
          <div className="divide-y divide-line border-y border-line">
            {unchecked.map((item) => (
              <p key={`${item.id}-unchecked`} className="py-2 text-xs text-ink-muted">
                {item.label}：{item.message}
              </p>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function ContentChecksPanel() {
  const editor = useStudioStore((state) => state.editor);
  const draftEditor = useStudioStore((state) => state.draftEditor);
  const accounts = usePlatformStore((state) => state.accounts);
  const initializePlatforms = usePlatformStore((state) => state.initialize);
  const plugins = usePluginStore((state) => state.plugins);
  const initializePlugins = usePluginStore((state) => state.initialize);
  const [targetKey, setTargetKey] = useState("");
  const [mode, setMode] = useState<"source" | "draft">("source");

  useEffect(() => {
    void initializePlatforms();
    void initializePlugins();
  }, [initializePlatforms, initializePlugins]);

  const targets = useMemo(
    () => (editor ? buildDraftTargets(editor.kind, accounts, plugins) : []),
    [editor, accounts, plugins],
  );

  useEffect(() => {
    if (!targetKey && targets[0]) {
      setTargetKey(`${targets[0].platformId}:${targets[0].accountId}`);
    }
  }, [targets, targetKey]);

  const target = targets.find((item) => `${item.platformId}:${item.accountId}` === targetKey);

  if (!editor) return null;

  const draftReport =
    draftEditor && editor
      ? evaluateContentChecks(
          {
            kind: editor.kind,
            title: draftEditor.title,
            summary: draftEditor.summary,
            body: draftEditor.body,
            cover: draftEditor.cover,
            media: draftEditor.media,
          },
          draftEditor.platformId,
          draftEditor.platformName,
        )
      : null;

  const sourceReport =
    target && editor
      ? evaluateContentChecks(
          {
            kind: editor.kind,
            title: editor.title,
            summary: editor.summary,
            body: editor.body,
            cover: editor.cover,
            media: editor.media,
          },
          target.platformId,
          target.platformName,
        )
      : null;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-line px-4 py-3">
        <span className="block text-sm font-medium text-ink">平台内容检查</span>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant={mode === "source" ? "primary" : "secondary"}
            className="flex-1"
            onClick={() => setMode("source")}
          >
            主稿
          </Button>
          <Button
            size="sm"
            variant={mode === "draft" ? "primary" : "secondary"}
            className="flex-1"
            disabled={!draftEditor}
            onClick={() => setMode("draft")}
          >
            当前平台稿
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {mode === "source" ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="check-target" className="mb-1 block text-xs text-ink-muted">
                检查目标
              </label>
              <Select
                id="check-target"
                size="sm"
                value={targetKey}
                onChange={(event) => setTargetKey(event.target.value)}
                className="w-full"
              >
                {targets.map((item) => (
                  <option
                    key={`${item.platformId}:${item.accountId}`}
                    value={`${item.platformId}:${item.accountId}`}
                  >
                    {item.platformName} · {item.capability}
                  </option>
                ))}
              </Select>
            </div>
            {sourceReport ? (
              <ReportView report={sourceReport} />
            ) : (
              <p className="text-xs text-ink-muted">没有可用检查目标，请先连接账号。</p>
            )}
          </div>
        ) : draftReport && draftEditor ? (
          <ReportView report={draftReport} />
        ) : (
          <p className="text-xs text-ink-muted">请先在平台稿面板打开一份平台稿。</p>
        )}
      </div>
    </div>
  );
}
