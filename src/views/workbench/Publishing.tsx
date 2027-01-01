import type { PublishTask } from "@/types/operations";
import { usePublishing } from "../publishing/hooks/usePublishing";
import { PublishTaskList } from "../publishing/components/PublishTaskList";
import { PublishPreviewModal } from "../publishing/components/PublishPreviewModal";
import { ManualCompleteModal } from "../publishing/components/ManualCompleteModal";
import { ResolveTaskModal } from "../publishing/components/ResolveTaskModal";
import { ScheduleModal } from "../publishing/components/ScheduleModal";

export function Publishing({ task, log }: { task: PublishTask; log: (s: string) => void }) {
  const p = usePublishing();
  const list = p.publishTaskList;
  const modal = p.publishPreviewModal;
  return (
    <>
      <PublishTaskList
        {...list}
        visibleTasks={[task]}
        handlePreview={async (t) => {
          log("检查发布内容");
          await list.handlePreview(t);
        }}
        handleCompose={async (t, publish) => {
          log("请求浏览器填稿");
          await list.handleCompose(t, publish);
        }}
      />
      {modal.preview?.taskId === task.id && (
        <PublishPreviewModal
          {...modal}
          handleConfirm={async (compose) => {
            log("确认发布内容");
            await modal.handleConfirm(compose);
          }}
        />
      )}
      <ManualCompleteModal {...p.manualCompleteModal} />
      <ResolveTaskModal {...p.resolveTaskModal} />
      <ScheduleModal {...p.scheduleModal} />
    </>
  );
}
