import { Button } from "../../../components/Button";
import { TextInput } from "../../../components/TextInput";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["scheduleModal"];

export function ScheduleModal({
  showToast,
  updateTaskSchedule,
  scheduleTask,
  setScheduleTask,
  scheduleValue,
  setScheduleValue,
  handlePreview,
}: Props) {
  return (
    scheduleTask && (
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
    )
  );
}
