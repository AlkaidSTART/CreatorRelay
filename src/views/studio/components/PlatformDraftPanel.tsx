import { Checkbox } from "@/components/Checkbox";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useOperationsStore } from "@/stores/operationsStore";
import { usePlatformStore } from "@/stores/platformStore";
import { usePluginStore } from "@/stores/pluginStore";
import { useStudioStore } from "@/stores/studioStore";
import { useUiStore } from "@/stores/uiStore";
import { evaluateContentChecks } from "@/utils/contentChecks";
import { buildDraftTargets } from "@/utils/contentTargets";
import { formatRelativeTime } from "@/utils/format";
import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AlertTriangle, ChevronRight } from "@/components/Icons";
import { StatusText } from "@/components/StatusText";
import { TextInput } from "@/components/TextInput";
import { MediaThumb } from "./MediaAsset";

export function PlatformDraftPanel({ onShowChecks }: { onShowChecks: () => void }) {
  const navigate = useNavigate();
  const editor = useStudioStore((state) => state.editor);
  const drafts = useStudioStore((state) => state.drafts);
  const createDrafts = useStudioStore((state) => state.createDrafts);
  const selectDraft = useStudioStore((state) => state.selectDraft);
  const selectedDraftId = useStudioStore((state) => state.selectedDraftId);
  const draftEditor = useStudioStore((state) => state.draftEditor);
  const updateDraftEditor = useStudioStore((state) => state.updateDraftEditor);
  const saveDraft = useStudioStore((state) => state.saveDraft);
  const draftSaveState = useStudioStore((state) => state.draftSaveState);
  const draftError = useStudioStore((state) => state.draftError);
  const acknowledgeDraftSource = useStudioStore((state) => state.acknowledgeDraftSource);
  const regenerateDraft = useStudioStore((state) => state.regenerateDraft);
  const createPublishTasks = useOperationsStore((state) => state.createTasks);
  const accounts = usePlatformStore((state) => state.accounts);
  const initializePlatforms = usePlatformStore((state) => state.initialize);
  const plugins = usePluginStore((state) => state.plugins);
  const initializePlugins = usePluginStore((state) => state.initialize);
  const showToast = useUiStore((state) => state.showToast);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);

  useEffect(() => {
    void initializePlatforms();
    void initializePlugins();
  }, [initializePlatforms, initializePlugins]);

  const targets = useMemo(
    () => (editor ? buildDraftTargets(editor.kind, accounts, plugins) : []),
    [editor, accounts, plugins],
  );
  const selectableTargets = targets.filter((target) => target.selectable);
  const checkedTargets = selectableTargets.filter(
    (target) => selected[`${target.platformId}:${target.accountId}`],
  );

  if (!editor) return null;

  async function handleGenerate() {
    if (checkedTargets.length === 0) return;
    setCreating(true);
    try {
      const created = await createDrafts(
        checkedTargets.map((target) => ({
          platformId: target.platformId,
          platformName: target.platformName,
          accountId: target.accountId,
          accountAlias: target.accountAlias,
          adapterId: target.adapterId,
        })),
      );
      if (created[0]) {
        await selectDraft(created[0].id);
        setDetailOpen(true);
      }
      setSelected({});
    } finally {
      setCreating(false);
    }
  }

  async function openDraft(draftId: string) {
    await selectDraft(draftId);
    setDetailOpen(true);
  }

  async function handleCreatePublishTask() {
    if (!draftEditor) return;
    const saved = await saveDraft();
    if (!saved) return;
    const tasks = await createPublishTasks({
      sourceType: "platformDraft",
      sourceId: draftEditor.id,
      targets: [
        {
          platformId: draftEditor.platformId,
          platformName: draftEditor.platformName,
          accountId: draftEditor.accountId,
          accountAlias: draftEditor.accountAlias,
          adapterId: draftEditor.adapterId ?? null,
        },
      ],
      scheduledAt: null,
    });
    if (tasks.length > 0) {
      showToast(`已为 ${draftEditor.platformName} 创建发布任务`);
      navigate("/publishing");
    }
  }

  if (detailOpen && draftEditor) {
    const check = evaluateContentChecks(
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
    );
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <button
            type="button"
            onClick={() => setDetailOpen(false)}
            className="cursor-pointer text-xs font-medium text-ink-muted hover:text-ink"
          >
            ← 返回列表
          </button>
          <span className="text-[11px] font-medium text-accent-deep">
            {draftSaveState === "saved" ? "步骤 3/3 · 创建发布任务" : "步骤 2/3 · 校对并保存"}
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">{draftEditor.platformName}</span>
              <span className="text-xs text-ink-muted">{draftEditor.accountAlias}</span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              生成于 {formatRelativeTime(draftEditor.generatedAt)}
            </p>
          </div>

          {draftEditor.sourceChanged && (
            <div className="space-y-2 border-y border-line py-3">
              <StatusText tone="warn">源内容已变化，当前保留手动修改</StatusText>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void acknowledgeDraftSource(draftEditor.id)}
                >
                  保留当前平台稿
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (draftEditor.manuallyEdited) {
                      setConfirmRegenerateOpen(true);
                      return;
                    }
                    void regenerateDraft(draftEditor.id);
                  }}
                >
                  重新生成
                </Button>
              </div>
              <ConfirmDialog
                open={confirmRegenerateOpen}
                tone="warn"
                title="重新生成平台稿？"
                description="重新生成会覆盖当前平台稿的手动修改，是否继续？"
                confirmLabel="继续重新生成"
                onCancel={() => setConfirmRegenerateOpen(false)}
                onConfirm={() => {
                  setConfirmRegenerateOpen(false);
                  void regenerateDraft(draftEditor.id);
                }}
              />
            </div>
          )}

          {draftError && <p className="text-xs text-err">{draftError}</p>}

          <div>
            <label htmlFor="draft-title" className="mb-1 block text-xs text-ink-muted">
              平台稿标题
            </label>
            <TextInput
              id="draft-title"
              size="sm"
              value={draftEditor.title}
              onChange={(event) => updateDraftEditor({ title: event.target.value })}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="draft-summary" className="mb-1 block text-xs text-ink-muted">
              摘要 / 短文案
            </label>
            <textarea
              id="draft-summary"
              value={draftEditor.summary}
              onChange={(event) => updateDraftEditor({ summary: event.target.value })}
              className="min-h-20 w-full resize-y rounded-sm border border-line-strong bg-surface p-2 text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor="draft-body" className="mb-1 block text-xs text-ink-muted">
              正文
            </label>
            <textarea
              id="draft-body"
              value={draftEditor.body}
              onChange={(event) => updateDraftEditor({ body: event.target.value })}
              className="min-h-44 w-full resize-y rounded-sm border border-line-strong bg-surface p-2 text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          {draftEditor.media.length > 0 && (
            <div>
              <span className="text-xs text-ink-muted">素材快照 ({draftEditor.media.length})</span>
              <div className="mt-2 grid grid-cols-3 gap-2.5">
                {draftEditor.media.slice(0, 6).map((asset) => (
                  <div key={asset.id}>
                    <MediaThumb
                      source={{ kind: "draft", draftId: draftEditor.id }}
                      asset={asset}
                      className="h-14 w-full rounded-sm object-cover"
                    />
                    <span className="mt-1 block truncate text-xs text-ink-muted">
                      {asset.order}. {asset.originalName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink">平台检查</span>
              <button
                type="button"
                onClick={onShowChecks}
                className="cursor-pointer text-xs text-accent hover:text-accent-hover"
              >
                查看完整规则
              </button>
            </div>
            <div className="mt-2 flex items-center gap-4 text-xs">
              <StatusText tone={check.errorCount > 0 ? "err" : "muted"} showDot={false}>
                {check.errorCount} 错误
              </StatusText>
              <StatusText tone={check.warningCount > 0 ? "warn" : "muted"} showDot={false}>
                {check.warningCount} 警告
              </StatusText>
              <span className="text-ink-muted">{check.uncheckedCount} 未检查</span>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-line p-3">
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => void saveDraft()}
            disabled={draftSaveState === "saving"}
          >
            {draftSaveState === "saving"
              ? "保存中..."
              : draftSaveState === "saved"
                ? "平台稿已保存"
                : "保存平台稿"}
          </Button>
          <Button
            variant="secondary"
            size="md"
            className="w-full"
            onClick={() => void handleCreatePublishTask()}
            disabled={draftSaveState === "saving"}
          >
            创建发布任务
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-secondary-container/35 px-4 py-2 text-[11px] text-ink-muted">
        <span className="font-semibold text-accent-deep">1. 选目标生成</span>
        <span>→</span>
        <span>2. 校对保存</span>
        <span>→</span>
        <span>3. 创建任务</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="text-sm font-medium text-ink">适配目标</span>
        <Button
          variant="primary"
          size="sm"
          onClick={handleGenerate}
          disabled={checkedTargets.length === 0 || creating}
        >
          {creating
            ? "生成中..."
            : checkedTargets.length > 0
              ? `生成 ${checkedTargets.length} 份`
              : "生成平台稿"}
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        {targets.length === 0 ? (
          <div className="space-y-3 py-4">
            <p className="text-xs text-ink-muted">暂无可用目标，请先连接账号或启用测试适配器。</p>
            <Button variant="secondary" size="sm" onClick={() => navigate("/platforms")}>
              前往平台账号
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-line border-y border-line">
            {targets.map((target) => {
              const key = `${target.platformId}:${target.accountId}`;
              const tone =
                target.capability === "supported"
                  ? "ok"
                  : target.capability === "experimental" || target.capability === "restricted"
                    ? "warn"
                    : "muted";
              return (
                <label
                  key={key}
                  className={`flex cursor-pointer items-start gap-2 py-3 ${
                    target.selectable ? "hover:bg-hover/40" : "cursor-not-allowed opacity-60"
                  }`}
                >
                  <Checkbox
                    checked={Boolean(selected[key])}
                    disabled={!target.selectable}
                    onChange={(event) =>
                      setSelected((current) => ({ ...current, [key]: event.target.checked }))
                    }
                    className="mt-1 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-ink">
                        {target.platformName}
                      </span>
                      <StatusText tone={tone} showDot={false}>
                        {target.capability}
                      </StatusText>
                    </div>
                    <div className="truncate text-xs text-ink-muted">
                      {target.source === "adapter" ? "Adapter 探测" : target.accountAlias}
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{target.reason}</p>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-baseline gap-2">
            <h3 className="text-sm font-medium text-ink">已生成平台稿</h3>
            <span className="text-xs text-ink-muted">{drafts.length}</span>
          </div>

          {drafts.length === 0 ? (
            <p className="py-3 text-xs text-ink-muted">暂无已生成平台稿。</p>
          ) : (
            <div className="divide-y divide-line border-y border-line">
              {drafts.map((draft) => (
                <button
                  key={draft.id}
                  type="button"
                  onClick={() => void openDraft(draft.id)}
                  className={`flex w-full cursor-pointer items-center gap-2 px-2 py-3 text-left transition-colors ${
                    selectedDraftId === draft.id ? "bg-accent-soft" : "hover:bg-hover/40"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">
                      {draft.platformName}
                    </div>
                    <div className="mt-1 truncate text-xs text-ink-muted">
                      {draft.title || "未命名"} · {draft.manuallyEdited ? "已手动修改" : "自动生成"}
                    </div>
                  </div>
                  {draft.sourceChanged && (
                    <AlertTriangle size={13} className="shrink-0 text-warn" />
                  )}
                  <ChevronRight size={13} className="shrink-0 text-ink-muted" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-line p-3">
        <Button
          variant="secondary"
          size="md"
          className="w-full"
          onClick={() => navigate("/publishing")}
        >
          前往发布中心
        </Button>
      </div>
    </div>
  );
}
