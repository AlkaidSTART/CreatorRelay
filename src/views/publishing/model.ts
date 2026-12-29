import { type StatusTone } from "@/components/StatusText";
import type { PublishTask, PublishTaskStatus } from "@/types/operations";

export type TaskFilter = "ALL" | "UNCERTAIN" | PublishTaskStatus;

export const filterOptions: Array<{ id: TaskFilter; label: string }> = [
  { id: "ALL", label: "全部任务" },
  { id: "CREATED", label: "待确认" },
  { id: "NEEDS_MANUAL_ACTION", label: "人工处理" },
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
  if (filter === "UNCERTAIN") return task.status === "NEEDS_MANUAL_ACTION" && isUncertain(task);
  return task.status === filter;
}

export function xhsUploadGuide(
  action: string | null | undefined,
  upload: { state: string; stage: string | null } | undefined,
  online: boolean,
  hasReceipt: boolean,
) {
  const hint = action && /[一-龥]/.test(action) ? action : "";
  if (hasReceipt || upload?.state === "review" || hint.includes("平台显示审核中"))
    return { label: "待核对作品", detail: hint || "已有作品记录，请核对后回传结果，勿重复发布。", lock: true };
  if (upload?.state === "timeout")
    return { label: "超时待核对", detail: "请先检查小红书笔记、草稿和打开的发布页，确认没有重复内容后再重试。" };
  if (upload?.state === "waiting") {
    const stage = upload.stage;
    if (!online) return { label: "扩展离线", detail: "请打开 Chrome 并检查扩展连接，先别重复上传。" };
    if (stage?.startsWith("图文已填写"))
      return { label: "等待本人发布", detail: "请到小红书发布页核对账号、图片和文案，确认后点击一次「发布」。" };
    if (stage === "等待平台回执" || stage === "正在回传结果")
      return { label: "等待回传", detail: stage + "，请保持页面打开，勿重复提交。" };
    return { label: "图文处理中", detail: stage || "等待扩展接收，请保持 Chrome 打开。" };
  }
  if (upload?.state === "failed" || (!upload && hint === "账号已变化"))
    return {
      label: "上传失败",
      detail: (hint || "图文准备失败") + "。请核对 Chrome 登录账号与任务账号，检查草稿和已发布笔记，确认无重复后再重试。",
      failed: true,
    };
  if (upload || hint)
    return { label: "待核对结果", detail: (hint || "未确认上传结果") + "。请检查小红书草稿和笔记，已发布则回传结果，勿重复上传。", lock: true };
  return { label: "待上传", detail: "核对账号后点「上传图文到小红书」。扩展会填写图文，最后由你在小红书点击发布。" };
}
