import { useState } from "react";
import { Button } from "@/components/Button";
import { MoreHorizontal } from "@/components/Icons";
import { PlatformLogo } from "@/features/platform/PlatformLogo";
import { StatusText } from "@/components/StatusText";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PUBLISH_STATUS_META, contentKindText, taskActionSummary } from "@/utils/operations";
import { STATUS_TONE, formatTime, isUncertain, xhsUploadGuide } from "../model";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["publishTaskList"];

export function PublishTaskList({
  extensionStatus,
  navigate,
  showToast,
  cancelTask,
  retryTask,
  resumeAccountTasks,
  setManualTask,
  setResolveTask,
  setExtensionTask,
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
  handleCompose,
  handleOpenResult,
}: Props) {
  const [checked, setChecked] = useState<string>();
  return (
    <section>
      {visibleTasks.length > 0 && (
        <div>
          <div className="hidden grid-cols-[minmax(0,1fr)_120px_auto] items-center gap-4 border-b border-line/70 px-2 pb-2.5 text-[11px] font-medium tracking-[0.04em] text-ink-muted md:grid">
            <span>任务与目标</span>
            <span>状态</span>
            <span className="text-right">操作</span>
          </div>
          <div className="divide-y divide-line">
            {visibleTasks.map((task) => {
              const meta = PUBLISH_STATUS_META[task.status];
              const tone = task.paused ? "err" : STATUS_TONE[task.status];
              const canCancel = !["SUCCESS", "CANCELLED", "PUBLISHING"].includes(task.status);
              const isManualPending =
                task.status === "NEEDS_MANUAL_ACTION" && !task.paused && !isUncertain(task);
              const isXhsExtensionEligible =
                task.platformId === "xiaohongshu" &&
                task.status === "NEEDS_MANUAL_ACTION" &&
                !task.paused &&
                task.executionMode === "manual";
              const hasMenu =
                task.status === "CREATED" || isManualPending || isXhsExtensionEligible || canCancel;
              const hasXhsAutoCompose =
                isManualPending &&
                task.platformId === "xiaohongshu" &&
                task.contentKind === "imageText" &&
                !task.externalId;
              const upload = hasXhsAutoCompose
                ? extensionStatus?.uploads?.find((item) => item.task === task.id)
                : undefined;
              const waiting = upload?.state === "waiting";
              const timeout = upload?.state === "timeout";
              const guide = isManualPending && task.platformId === "xiaohongshu" && task.contentKind === "imageText"
                ? xhsUploadGuide(task.nextAction, upload, !!extensionStatus?.online, !!task.externalId)
                : undefined;
              const blocked = guide?.lock;
              const progress = guide?.detail;
              const menuOpen = openMenuId === task.id;
              const hasIssue = Boolean(task.paused || task.errorMessage);

              return (
                <div
                  key={task.id}
                  className={`relative flex flex-wrap items-center gap-4 py-4 transition-colors hover:bg-hover/35 md:grid md:grid-cols-[minmax(0,1fr)_120px_auto] ${
                    hasIssue ? "border-l-2 border-err bg-err-container/15 pl-3.5 pr-2" : "px-2"
                  }`}
                >
                  {/* Platform Icon + Title & Meta */}
                  <div className="flex min-w-[240px] flex-1 items-center gap-3.5">
                    <PlatformLogo
                      platformId={task.platformId}
                      platformName={task.platformName}
                      size={22}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{task.title}</span>
                        {task.paused && (
                          <span className="shrink-0 text-xs font-medium text-err">已暂停</span>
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
                      {task.platformId === "xiaohongshu" &&
                        (progress || (task.nextAction && /[一-龥]/.test(task.nextAction))) && (
                          <p className={`mt-1 break-words text-xs leading-5 ${guide?.failed ? "text-err" : "text-ink-muted"}`}>{progress || task.nextAction}</p>
                        )}
                      {timeout && (
                        <label className="mt-2 flex items-center gap-2 text-xs">
                          <input type="checkbox" checked={checked === upload.request}
                            onChange={(e) => setChecked(e.target.checked ? upload.request : undefined)} />
                          已核对，确认未提交且没有待发布的图文
                        </label>
                      )}
                      {hasIssue && (
                        <p className="mt-1 truncate text-xs text-err">{taskActionSummary(task)}</p>
                      )}
                    </div>
                  </div>

                  {/* Fixed Status Column */}
                  <div className="shrink-0">
                    <StatusText tone={guide?.failed ? "err" : tone} variant="plain">
                      {guide?.label ?? meta.label}
                    </StatusText>
                  </div>

                  {/* 1 Contextual Primary Action + "..." Menu */}
                  <div className="relative ml-auto flex shrink-0 items-center justify-end gap-1.5">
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

                    {hasXhsAutoCompose && (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={working || waiting || blocked || (timeout && checked !== upload.request)}
                        onClick={() => void handleCompose(task, timeout ? upload.request : undefined)}
                      >
                        {waiting ? "请勿重复上传" : blocked ? "请先核对结果" : timeout || guide?.failed ? "重新上传图文" : "上传图文到小红书"}
                      </Button>
                    )}
                    {isManualPending &&
                      task.platformId === "xiaohongshu" &&
                      task.contentKind !== "imageText" &&
                      !task.externalId && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setExtensionTask(task)}
                        >
                          扩展填稿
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
                          variant={hasXhsAutoCompose ? "secondary" : "primary"}
                          size="sm"
                          onClick={() => void handleStartManual(task)}
                        >
                          {hasXhsAutoCompose ? "手动发布包" : "开始人工发布"}
                        </Button>
                      ))}

                    {task.status === "NEEDS_MANUAL_ACTION" &&
                      !task.paused &&
                      !isUncertain(task) && (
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
                      <DropdownMenu
                        open={menuOpen}
                        onOpenChange={(open) => setOpenMenuId(open ? task.id : null)}
                      >
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`更多操作 ${task.title}`}
                            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink"
                          >
                            <MoreHorizontal size={16} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          {task.status === "CREATED" && (
                            <DropdownMenuItem
                              onSelect={() => {
                                setScheduleTask(task);
                                setScheduleValue("");
                              }}
                            >
                              定时发布
                            </DropdownMenuItem>
                          )}
                          {isXhsExtensionEligible && (
                            <DropdownMenuItem onSelect={() => setExtensionTask(task)}>
                              扩展填稿与核对
                            </DropdownMenuItem>
                          )}
                          {isManualPending && (
                            <>
                              <DropdownMenuItem onSelect={() => void handleOpenPlatform(task)}>
                                仅打开平台
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => {
                                  setManualTask(task);
                                  setExternalId("");
                                  setExternalUrl("");
                                }}
                              >
                                手动记录结果
                              </DropdownMenuItem>
                            </>
                          )}
                          {canCancel &&
                            (task.status === "CREATED" ||
                              isManualPending ||
                              isXhsExtensionEligible) && <DropdownMenuSeparator />}
                          {canCancel && (
                            <DropdownMenuItem
                              onSelect={async () => {
                                const updated = await cancelTask(task.id, "用户从发布中心取消");
                                if (updated) showToast("发布任务已取消");
                              }}
                              className="text-err data-[highlighted]:bg-err-container/70 data-[highlighted]:text-err"
                            >
                              取消任务
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!visibleTasks.length && (
        <div className="flex flex-wrap items-center justify-between gap-3 py-10 text-sm text-ink-muted">
          <span>当前筛选条件下暂无发布任务。</span>
          <Button variant="secondary" size="sm" onClick={() => navigate("/studio")}>
            前往内容工作室
          </Button>
        </div>
      )}
    </section>
  );
}
