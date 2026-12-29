import { Button } from "@/components/Button";
import { Play, Plus } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";
import { SopGuideBar } from "@/components/SopGuideBar";
import { StatusText } from "@/components/StatusText";
import {
  extensionOperationLabel,
  extensionOutcomeLabel,
  extensionOutcomeTone,
} from "@/features/creator-center/extensionBridgeClient";
import { TaskFilters } from "./components/TaskFilters";
import { PublishTaskList } from "./components/PublishTaskList";
import { PublishPreviewModal } from "./components/PublishPreviewModal";
import { ManualCompleteModal } from "./components/ManualCompleteModal";
import { ResolveTaskModal } from "./components/ResolveTaskModal";
import { ExtensionTaskModal } from "./components/ExtensionTaskModal";
import { ScheduleModal } from "./components/ScheduleModal";
import { usePublishing } from "./hooks/usePublishing";

export function PublishingPage() {
  const {
    navigate,
    showToast,
    runDueTasks,
    taskFilters,
    publishTaskList,
    publishPreviewModal,
    manualCompleteModal,
    resolveTaskModal,
    extensionTaskModal,
    extensionNotices,
    dismissExtensionNotice,
    dismissAllExtensionNotices,
    scheduleModal,
  } = usePublishing();
  const tasks = taskFilters.tasks;
  const createdCount = tasks.filter((task) => task.status === "CREATED").length;
  const manualCount = tasks.filter((task) => task.status === "NEEDS_MANUAL_ACTION").length;
  const successCount = tasks.filter((task) => task.status === "SUCCESS").length;
  const sopHint =
    createdCount > 0
      ? `有 ${createdCount} 条待确认任务：先点「预览并确认」锁定内容版本，再进入人工发布或上传。`
      : manualCount > 0
        ? `有 ${manualCount} 条待人工处理任务：按每条任务下方的提示操作。已提交的作品请先核对结果，勿重复发布。`
        : successCount > 0
          ? `已有 ${successCount} 条已发布记录。下一步前往内容中心同步线上作品与指标。`
          : "第 3 步：先在内容工作室的「平台稿」面板创建发布任务，再回到本页预览、发布并回传结果。";
  const sopAction =
    createdCount > 0 || manualCount > 0
      ? undefined
      : successCount > 0
        ? { label: "前往内容中心", onClick: () => navigate("/content"), variant: "primary" as const }
        : { label: "前往内容工作室", onClick: () => navigate("/studio"), variant: "secondary" as const };
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="发布中心"
        description="管理自动与人工发布队列、定时调度及结果回传"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const executed = await runDueTasks();
                showToast(
                  executed.length
                    ? `已执行 ${executed.length} 个到期任务`
                    : "当前没有到期的定时任务",
                );
              }}
            >
              <Play size={13} />
              运行到期任务
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate("/studio")}>
              <Plus size={14} />
              从平台稿发起
            </Button>
          </>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px] space-y-6">
          <SopGuideBar
            currentStep={3}
            completedSteps={successCount > 0 ? [1, 2, 3] : [1, 2]}
            hint={sopHint}
            action={sopAction}
          />

          <TaskFilters {...taskFilters} />

          {extensionNotices.length > 0 && (
            <div className="space-y-2 rounded-md border border-line bg-surface-soft/40 px-4 py-3 text-xs text-ink-secondary">
              <div className="flex items-center justify-between gap-2 border-b border-line/60 pb-1.5">
                <span className="font-medium text-ink-muted">扩展近期回传提醒（历史超时记录可忽略）</span>
                <button
                  type="button"
                  onClick={dismissAllExtensionNotices}
                  className="cursor-pointer font-medium text-ink-muted transition-colors hover:text-ink"
                >
                  忽略全部
                </button>
              </div>
              {extensionNotices.map(({ job, task }) => (
                <div
                  key={job.request}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusText tone={extensionOutcomeTone(job.outcome)} variant="plain">
                      {extensionOutcomeLabel(job.outcome)}
                    </StatusText>
                    <span>
                      {extensionOperationLabel(job.operation)} · {job.request.slice(0, 8)}
                      {task ? ` · ${task.title}` : ""}
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    {job.operation === "sync" ? (
                      <button
                        type="button"
                        className="cursor-pointer font-medium text-accent hover:underline"
                        onClick={() => navigate("/content")}
                      >
                        去内容中心处理
                      </button>
                    ) : (
                      task && (
                        <button
                          type="button"
                          className="cursor-pointer font-medium text-accent hover:underline"
                          onClick={() => publishTaskList.setExtensionTask(task)}
                        >
                          打开扩展核对
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => dismissExtensionNotice(job.request)}
                      className="cursor-pointer text-ink-muted transition-colors hover:text-ink"
                    >
                      忽略
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <PublishTaskList {...publishTaskList} />
        </div>
      </div>

      <PublishPreviewModal {...publishPreviewModal} />

      <ManualCompleteModal {...manualCompleteModal} />

      <ResolveTaskModal {...resolveTaskModal} />

      <ExtensionTaskModal {...extensionTaskModal} />

      <ScheduleModal {...scheduleModal} />
    </main>
  );
}
