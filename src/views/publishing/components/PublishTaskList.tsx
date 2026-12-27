import { Button } from "../../../components/Button";
import { MoreHorizontal } from "../../../components/Icons";
import { PlatformLogo } from "../../../features/platform/PlatformLogo";
import { StatusText } from "../../../components/StatusText";
import { PUBLISH_STATUS_META, contentKindText, taskActionSummary } from "../../../utils/operations";
import { STATUS_TONE, formatTime, isUncertain } from "../model";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["publishTaskList"];

export function PublishTaskList({
  navigate,
  showToast,
  cancelTask,
  retryTask,
  resumeAccountTasks,
  setManualTask,
  setResolveTask,
  setScheduleTask,
  setScheduleValue,
  setExternalId,
  setExternalUrl,
  working,
  openMenuId,
  setOpenMenuId,
  visibleTasks,
  handlePreview,
  handleOpenPlatform,
  handleStartManual,
  handleOpenResult,
}: Props) {
  return (
    <section>
      <div className="panel divide-y divide-line">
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
                    {task.paused && <span className="shrink-0 text-xs text-err">已暂停</span>}
                  </div>
                  <div className="mt-1 truncate text-xs text-ink-muted">
                    {task.platformName} · {task.accountAlias} · {contentKindText(task.contentKind)}{" "}
                    · {task.executionMode === "auto" ? "自动发布" : "人工发布"} ·{" "}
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
              <div className="relative flex w-auto min-w-40 shrink-0 items-center justify-end gap-1">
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
                  <Button variant="secondary" size="sm" onClick={() => void handleOpenResult(task)}>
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
                      onClick={() => void handleStartManual(task)}
                    >
                      开始人工发布
                    </Button>
                  ))}

                {task.status === "NEEDS_MANUAL_ACTION" && !task.paused && !isUncertain(task) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setManualTask(task);
                      setExternalId("");
                      setExternalUrl("");
                    }}
                  >
                    回传结果
                  </Button>
                )}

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
                          仅打开平台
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
                          手动记录结果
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
  );
}
