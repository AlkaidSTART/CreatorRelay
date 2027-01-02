import { type StatusTone } from "@/components/StatusText";
import type { PublishTask, PublishTaskStatus } from "@/types/operations";

export type TaskFilter = "ALL" | "UNCERTAIN" | PublishTaskStatus;

export const filterOptions: Array<{ id: TaskFilter; label: string }> = [
  { id: "ALL", label: "全部任务" },
  { id: "CREATED", label: "待确认" },
  { id: "NEEDS_MANUAL_ACTION", label: "待处理" },
  { id: "UNCERTAIN", label: "待核对" },
  { id: "SCHEDULED", label: "定时队列" },
  { id: "SUCCESS", label: "已发布" },
  { id: "FAILED", label: "失败" },
];

export const STATUS_TONE: Record<PublishTaskStatus, StatusTone> = {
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

export function formatTime(value?: string | null) {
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

export function isUncertain(task: PublishTask) {
  return task.errorCode === "RESULT_UNCERTAIN" || task.errorCode === "RESULT_MISMATCH";
}

export function matchesTaskFilter(task: PublishTask, filter: TaskFilter): boolean {
  if (filter === "ALL") return true;
  if (filter === "NEEDS_MANUAL_ACTION") return task.status === filter && !isUncertain(task);
  if (filter === "UNCERTAIN") return task.status === "NEEDS_MANUAL_ACTION" && isUncertain(task);
  return task.status === filter;
}

export function isBrowserPost(task: PublishTask) {
  return (
    task.executionMode === "manual" &&
    ((task.status === "CREATED" &&
      task.platformId === "xiaohongshu" &&
      task.contentKind === "imageText") ||
      task.nextAction === "confirm_browser_publish" ||
      task.nextAction === "browser_publish" ||
      task.nextAction === "verify_browser_submission") &&
    !task.scheduledAt &&
    !task.externalId
  );
}
