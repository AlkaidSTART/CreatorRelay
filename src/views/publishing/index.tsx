import { Button } from "../../components/Button";
import { Play, Plus } from "../../components/Icons";
import { PageHeader } from "../../components/PageHeader";
import { TaskFilters } from "./components/TaskFilters";
import { PublishTaskList } from "./components/PublishTaskList";
import { PublishPreviewModal } from "./components/PublishPreviewModal";
import { ManualCompleteModal } from "./components/ManualCompleteModal";
import { ResolveTaskModal } from "./components/ResolveTaskModal";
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

          <PublishTaskList {...publishTaskList} />
        </div>
      </div>

      <PublishPreviewModal {...publishPreviewModal} />

      <ManualCompleteModal {...manualCompleteModal} />

      <ResolveTaskModal {...resolveTaskModal} />

      <ScheduleModal {...scheduleModal} />
    </main>
  );
}
