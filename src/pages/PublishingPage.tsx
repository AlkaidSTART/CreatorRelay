import { useEffect, useMemo, useState } from "react";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { useNavigate } from "react-router";
import { Button } from "../components/Button";
import { MoreHorizontal, Play, Plus, X } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { PlatformLogo } from "../components/PlatformLogo";
import { StatusText, type StatusTone } from "../components/StatusText";
import { TextInput } from "../components/TextInput";
import { useOperationsStore, useUiStore } from "../stores";
import type { PublishTask, PublishTaskStatus, ResolveUncertainInput } from "../types/operations";
import {
  PUBLISH_STATUS_META,
  contentKindText,
  platformHomeUrl,
  taskActionSummary,
} from "../utils/operations";

const filterOptions: Array<{ id: "ALL" | PublishTaskStatus; label: string }> = [
  { id: "ALL", label: "全部任务" },
  { id: "CREATED", label: "待确认" },
  { id: "NEEDS_MANUAL_ACTION", label: "人工处理" },
  { id: "SCHEDULED", label: "定时队列" },
  { id: "SUCCESS", label: "已发布" },
  { id: "FAILED", label: "失败" },
];

const STATUS_TONE: Record<PublishTaskStatus, StatusTone> = {
  CREATED: "muted",
  VALIDATING: "warn",
  PENDING: "muted",
  SCHEDULED: "warn",
  PUBLISHING: "warn",
  SUCCESS: "ok",
  FAILED: "err",
  CANCELLED: "muted",
  NEEDS_MANUAL_ACTION: "warn",
};

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function isUncertain(task: PublishTask) {
  return task.errorCode === "RESULT_UNCERTAIN" || task.errorCode === "RESULT_MISMATCH";
}

export function PublishingPage() {
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);
  const tasks = useOperationsStore((state) => state.tasks);
  const preview = useOperationsStore((state) => state.preview);
  const initialize = useOperationsStore((state) => state.initialize);
  const loadTasks = useOperationsStore((state) => state.loadTasks);
  const prepareTask = useOperationsStore((state) => state.prepareTask);
  const confirmTask = useOperationsStore((state) => state.confirmTask);
  const cancelTask = useOperationsStore((state) => state.cancelTask);
  const retryTask = useOperationsStore((state) => state.retryTask);
  const updateTaskSchedule = useOperationsStore((state) => state.updateTaskSchedule);
  const runDueTasks = useOperationsStore((state) => state.runDueTasks);
  const exportManualPackage = useOperationsStore((state) => state.exportManualPackage);
  const completeManualTask = useOperationsStore((state) => state.completeManualTask);
  const resolveUncertainTask = useOperationsStore((state) => state.resolveUncertainTask);
  const resumeAccountTasks = useOperationsStore((state) => state.resumeAccountTasks);
  const clearPreview = useOperationsStore((state) => state.clearPreview);
  const [filter, setFilter] = useState<"ALL" | PublishTaskStatus>("ALL");
  const [manualTask, setManualTask] = useState<PublishTask | null>(null);
  const [resolveTask, setResolveTask] = useState<PublishTask | null>(null);
  const [scheduleTask, setScheduleTask] = useState<PublishTask | null>(null);
  const [scheduleValue, setScheduleValue] = useState("");
  const [externalId, setExternalId] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [working, setWorking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    void initialize();
    void loadTasks();
  }, [initialize, loadTasks]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  const visibleTasks = useMemo(
    () => (filter === "ALL" ? tasks : tasks.filter((task) => task.status === filter)),
    [filter, tasks],
  );

  async function handlePreview(task: PublishTask) {
    setWorking(true);
    try {
      const result = await prepareTask(task.id);
      if (result && !result.validation.ok) {
        showToast("发布前检查未通过，请先处理预览中的问题");
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleConfirm() {
    if (!preview?.confirmationToken) return;
    setConfirming(true);
    try {
      const task = await confirmTask(preview.taskId, preview.confirmationToken);
      if (task) {
        showToast(
          task.status === "SUCCESS"
            ? "发布成功，外部作品已归档"
            : task.status === "SCHEDULED"
              ? "已进入定时发布队列"
              : "已确认最终内容包，可继续人工发布",
        );
      }
    } finally {
      setConfirming(false);
    }
  }

  async function handleExport(task: PublishTask) {
    const result = await exportManualPackage(task.id);
    if (!result) return;
    try {
      await openPath(result.directory);
    } catch {
      // The path remains available in the toast if the opener is unavailable.
    }
    showToast(`人工发布包已导出：${result.directory}`);
  }

  async function handleOpenPlatform(task: PublishTask) {
    try {
      await openUrl(platformHomeUrl(task.platformId));
    } catch (error) {
      showToast(`无法打开平台：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function handleOpenResult(task: PublishTask) {
    if (!task.externalUrl) {
      showToast(task.externalId ? `外部作品 ID：${task.externalId}` : "平台未返回外部链接");
      return;
    }
    try {
      await openUrl(task.externalUrl);
    } catch (error) {
      showToast(`无法打开作品：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function handleManualComplete(event: React.FormEvent) {
    event.preventDefault();
    if (!manualTask) return;
    const task = await completeManualTask(manualTask.id, {
      externalId: externalId.trim() || null,
      externalUrl: externalUrl.trim() || null,
    });
    if (task) {
      showToast("人工发布结果已归档");
      setManualTask(null);
      setExternalId("");
      setExternalUrl("");
    }
  }

  async function handleResolve(input: ResolveUncertainInput) {
    if (!resolveTask) return;
    const task = await resolveUncertainTask(resolveTask.id, input);
    if (task) {
      showToast("已记录人工核对结果");
      setResolveTask(null);
      setExternalId("");
      setExternalUrl("");
    }
  }

  return (
    <main className="flex h-full min-w-0 flex-col bg-canvas">
      <PageHeader
        title="发布中心"
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={async () => {
                const executed = await runDueTasks();
                showToast(
                  executed.length
                    ? `已执行 ${executed.length} 个到期任务`
                    : "当前没有到期的定时任务",
                );
              }}
            >
              <Play size={14} />
              运行到期任务
            </Button>
            <Button variant="primary" size="md" onClick={() => navigate("/studio")}>
              <Plus size={14} />
              从平台稿发起
            </Button>
          </>
        }
      />

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="任务状态筛选">
          {filterOptions.map((option) => {
            const count =
              option.id === "ALL"
                ? tasks.length
                : tasks.filter((task) => task.status === option.id).length;
            const selected = filter === option.id;
            return (
              <Button
                key={option.id}
                role="tab"
                aria-selected={selected}
                size="sm"
                variant={selected ? "primary" : "secondary"}
                onClick={() => setFilter(option.id)}
              >
                <span>{option.label}</span>
                <span className={selected ? "opacity-80" : "text-ink-muted"}>{count}</span>
              </Button>
            );
          })}
        </div>

        <section>
          <div className="divide-y divide-line border-y border-line">
            {visibleTasks.map((task) => {
              const meta = PUBLISH_STATUS_META[task.status];
              const tone = task.paused ? "err" : STATUS_TONE[task.status];
              const canCancel = !["SUCCESS", "CANCELLED", "PUBLISHING"].includes(task.status);
              const isManualPending =
                task.status === "NEEDS_MANUAL_ACTION" && !task.paused && !isUncertain(task);
              const hasMenu = task.status === "CREATED" || isManualPending || canCancel;
              const menuOpen = openMenuId === task.id;

              return (
                <div
                  key={task.id}
                  className="relative flex flex-wrap items-center gap-4 px-3 py-3 transition-colors hover:bg-hover/40"
                >
                  {/* Platform Icon + Title & Meta */}
                  <div className="flex min-w-[260px] flex-1 items-center gap-3">
                    <PlatformLogo platformName={task.platformName} size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{task.title}</span>
                        {task.paused && (
                          <span className="shrink-0 text-xs text-err">已暂停</span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-xs text-ink-muted">
                        {task.platformName} · {task.accountAlias} ·{" "}
                        {contentKindText(task.contentKind)} ·{" "}
                        {task.executionMode === "auto" ? "自动发布" : "人工发布"} ·{" "}
                        {task.scheduledAt
                          ? `计划 ${formatTime(task.scheduledAt)}`
                          : formatTime(task.updatedAt)}
                        {task.externalId ? ` · ID ${task.externalId}` : ""}
                      </div>
                      {(task.paused || task.errorMessage) && (
                        <p className="mt-1 truncate text-xs text-err">{taskActionSummary(task)}</p>
                      )}
                    </div>
                  </div>

                  {/* Fixed Status Column */}
                  <div className="w-28 shrink-0">
                    <StatusText tone={tone}>{meta.label}</StatusText>
                  </div>

                  {/* 1 Contextual Primary Action + "..." Menu */}
                  <div className="relative flex w-40 shrink-0 items-center justify-end gap-1">
                    {task.status === "CREATED" && (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={working}
                        onClick={() => void handlePreview(task)}
                      >
                        预览并确认
                      </Button>
                    )}

                    {task.status === "SUCCESS" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOpenResult(task)}
                      >
                        查看外部作品
                      </Button>
                    )}

                    {task.status === "FAILED" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const updated = await retryTask(task.id);
                          if (updated) showToast("已重新进入预览确认");
                        }}
                      >
                        重新准备
                      </Button>
                    )}

                    {task.status === "NEEDS_MANUAL_ACTION" &&
                      (task.paused ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            const resumed = await resumeAccountTasks(task.accountId);
                            showToast(
                              resumed.length
                                ? "账号已恢复，可重新预览任务"
                                : "账号仍不可用，请先在平台账号中重新授权",
                            );
                          }}
                        >
                          恢复账号任务
                        </Button>
                      ) : isUncertain(task) ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setResolveTask(task);
                            setExternalId(task.externalId ?? "");
                            setExternalUrl(task.externalUrl ?? "");
                          }}
                        >
                          核对平台结果
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void handleExport(task)}
                        >
                          导出发布包
                        </Button>
                      ))}

                    {hasMenu && (
                      <button
                        type="button"
                        aria-label={`更多操作 ${task.title}`}
                        aria-expanded={menuOpen}
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenMenuId(menuOpen ? null : task.id);
                        }}
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                      >
                        <MoreHorizontal size={15} />
                      </button>
                    )}

                    {menuOpen && (
                      <div
                        onClick={(event) => event.stopPropagation()}
                        className="absolute top-full right-0 z-30 mt-1 w-36 border border-line-strong bg-surface p-1 shadow-overlay"
                      >
                        {task.status === "CREATED" && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setScheduleTask(task);
                              setScheduleValue("");
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                          >
                            定时发布
                          </button>
                        )}
                        {isManualPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                void handleOpenPlatform(task);
                              }}
                              className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                            >
                              打开平台
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setManualTask(task);
                                setExternalId("");
                                setExternalUrl("");
                              }}
                              className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                            >
                              标记完成
                            </button>
                          </>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={async () => {
                              setOpenMenuId(null);
                              const updated = await cancelTask(task.id, "用户从发布中心取消");
                              if (updated) showToast("发布任务已取消");
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-err hover:bg-hover"
                          >
                            取消任务
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {!visibleTasks.length && (
            <div className="flex items-center justify-between py-6 text-sm text-ink-muted">
              <span>当前筛选条件下暂无发布任务。</span>
              <Button variant="secondary" size="sm" onClick={() => navigate("/studio")}>
                前往内容工作室
              </Button>
            </div>
          )}
        </section>
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) clearPreview();
          }}
        >
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto border border-line-strong bg-surface p-6 shadow-overlay">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-md font-medium text-ink">{preview.task.title}</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  {contentKindText(preview.task.contentKind)} · {preview.task.platformName} ·{" "}
                  {preview.task.accountAlias}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭确认窗口"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted hover:bg-hover hover:text-ink"
                onClick={clearPreview}
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 divide-y divide-line border-y border-line text-sm">
              <div className="flex items-center justify-between py-2">
                <span className="text-ink-muted">执行方式</span>
                <span className="text-ink">
                  {preview.executionMode === "auto" ? "自动发布" : "人工发布"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-ink-muted">运行时能力</span>
                <span className="text-ink">{preview.capability}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <span className="text-ink-muted">内容版本</span>
                <span className="truncate text-xs text-ink-secondary">
                  {preview.task.contentVersion}
                </span>
              </div>
            </div>

            {preview.capabilityReason && (
              <p className="mt-3 text-xs text-warn">{preview.capabilityReason}</p>
            )}

            <div className="mt-4">
              <h3 className="text-xs font-medium text-ink-secondary">正文 / 短文案</h3>
              <pre className="mt-2 max-h-40 overflow-y-auto border border-line bg-canvas p-3 font-sans text-xs whitespace-pre-wrap text-ink-secondary">
                {preview.task.body || "该形态无 Markdown 正文，请核对下方媒体文件。"}
              </pre>
            </div>

            <div className="mt-4">
              <h3 className="text-xs font-medium text-ink-secondary">媒体顺序与封面</h3>
              {preview.task.media.length > 0 ? (
                <ol className="mt-2 divide-y divide-line border-y border-line">
                  {preview.task.media
                    .reduce<typeof preview.task.media>((ordered, asset) => {
                      const index = ordered.findIndex((item) => item.order > asset.order);
                      if (index < 0) ordered.push(asset);
                      else ordered.splice(index, 0, asset);
                      return ordered;
                    }, [])
                    .map((asset) => (
                      <li
                        key={asset.id}
                        className="flex items-center gap-3 py-2 text-xs text-ink-secondary"
                      >
                        <span className="w-4 text-ink-muted">{asset.order}</span>
                        <span className="min-w-0 flex-1 truncate">{asset.originalName}</span>
                        <span className="text-ink-muted">{asset.mimeType}</span>
                        {preview.task.cover?.id === asset.id && (
                          <span className="text-accent-deep">封面</span>
                        )}
                      </li>
                    ))}
                </ol>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">此形态无媒体文件。</p>
              )}
              {preview.task.cover &&
                !preview.task.media.some((asset) => asset.id === preview.task.cover?.id) && (
                  <p className="mt-2 text-xs text-ink-secondary">
                    独立封面：{preview.task.cover.originalName}
                  </p>
                )}
            </div>

            {preview.validation.issues.length > 0 && (
              <div className="mt-4 space-y-1 text-xs text-err">
                {preview.validation.issues.map((issue) => (
                  <p key={`${issue.field}-${issue.code}`}>· {issue.message}</p>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="ghost"
                size="md"
                className="text-err"
                onClick={async () => {
                  const updated = await cancelTask(preview.taskId, "用户在发布确认界面取消");
                  if (updated) showToast("发布任务已取消");
                }}
              >
                取消任务
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="md" onClick={clearPreview}>
                  返回检查
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={!preview.validation.ok || !preview.confirmationToken || confirming}
                  onClick={() => void handleConfirm()}
                >
                  {confirming
                    ? "正在执行..."
                    : preview.executionMode === "auto"
                      ? "确认并自动发布"
                      : "确认并进入人工发布"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {manualTask && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setManualTask(null);
          }}
        >
          <form
            className="w-full max-w-md border border-line-strong bg-surface p-6 shadow-overlay"
            onSubmit={handleManualComplete}
          >
            <h2 className="text-md font-medium text-ink">记录人工发布结果</h2>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-[100px_1fr] items-center gap-4">
                <label htmlFor="manual-ext-id" className="text-sm text-ink-secondary">
                  外部作品 ID
                </label>
                <TextInput
                  id="manual-ext-id"
                  size="md"
                  value={externalId}
                  onChange={(event) => setExternalId(event.target.value)}
                  placeholder="可留空，例如 bv1xx..."
                  className="w-full"
                />
              </div>
              <div className="grid grid-cols-[100px_1fr] items-center gap-4">
                <label htmlFor="manual-ext-url" className="text-sm text-ink-secondary">
                  外部作品 URL
                </label>
                <TextInput
                  id="manual-ext-url"
                  size="md"
                  value={externalUrl}
                  onChange={(event) => setExternalUrl(event.target.value)}
                  placeholder="https://..."
                  className="w-full"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setManualTask(null)}>
                取消
              </Button>
              <Button type="submit" variant="primary" size="md">
                标记为已发布
              </Button>
            </div>
          </form>
        </div>
      )}

      {resolveTask && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setResolveTask(null);
          }}
        >
          <div className="w-full max-w-lg border border-line-strong bg-surface p-6 shadow-overlay">
            <h2 className="text-md font-medium text-ink">核对平台实际结果</h2>
            <p className="mt-2 text-xs text-warn">
              上次请求超时或返回不一致，请到平台后台确认后记录结果。
            </p>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-[100px_1fr] items-center gap-4">
                <label htmlFor="resolve-ext-id" className="text-sm text-ink-secondary">
                  外部作品 ID
                </label>
                <TextInput
                  id="resolve-ext-id"
                  size="md"
                  value={externalId}
                  onChange={(event) => setExternalId(event.target.value)}
                  placeholder="已找到时填写外部作品 ID"
                  className="w-full"
                />
              </div>
              <div className="grid grid-cols-[100px_1fr] items-center gap-4">
                <label htmlFor="resolve-ext-url" className="text-sm text-ink-secondary">
                  外部作品 URL
                </label>
                <TextInput
                  id="resolve-ext-url"
                  size="md"
                  value={externalUrl}
                  onChange={(event) => setExternalUrl(event.target.value)}
                  placeholder="可选"
                  className="w-full"
                />
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setResolveTask(null)}>
                稍后处理
              </Button>
              <Button
                variant="secondary"
                size="md"
                className="text-err"
                onClick={() =>
                  void handleResolve({ outcome: "failed", note: "平台后台未找到作品" })
                }
              >
                确认未发布
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() =>
                  void handleResolve({
                    outcome: "success",
                    externalId: externalId.trim() || null,
                    externalUrl: externalUrl.trim() || null,
                    note: "平台后台确认作品已发布",
                  })
                }
              >
                确认已发布
              </Button>
            </div>
          </div>
        </div>
      )}

      {scheduleTask && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setScheduleTask(null);
          }}
        >
          <form
            className="w-full max-w-md border border-line-strong bg-surface p-6 shadow-overlay"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!scheduleValue) return;
              const scheduledAt = new Date(scheduleValue).toISOString();
              const updated = await updateTaskSchedule(scheduleTask.id, scheduledAt);
              if (updated) {
                showToast("计划时间已保存，请确认最终内容包");
                setScheduleTask(null);
                await handlePreview(updated);
              }
            }}
          >
            <h2 className="text-md font-medium text-ink">设置计划发布时间</h2>
            <div className="mt-4 grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="schedule-time" className="text-sm text-ink-secondary">
                本地时间
              </label>
              <TextInput
                id="schedule-time"
                size="md"
                type="datetime-local"
                value={scheduleValue}
                onChange={(event) => setScheduleValue(event.target.value)}
                className="w-full"
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setScheduleTask(null)}>
                取消
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={!scheduleValue}>
                保存并预览
              </Button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
