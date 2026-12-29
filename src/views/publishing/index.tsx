import { Button } from "@/components/Button";
import { Play, Plus } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";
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
    scheduleModal,
  } = usePublishing();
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
          <TaskFilters {...taskFilters} />

          {extensionNotices.length > 0 && (
            <div className="space-y-1.5 rounded-md border border-line bg-surface-soft/40 px-4 py-3 text-xs text-ink-secondary">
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
