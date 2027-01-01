import type { ContentKind } from "@/types/content";
import type { ExternalWork, PublishTask } from "@/types/operations";
import { PUBLISH_STATUS_META } from "@/utils/operations";

export type Copy = { title: string; body: string; summary: string; tags: string[] };
export type Entry = { time: number; message: string; text?: string };
export type Run = {
  id: string;
  kind: ContentKind;
  accountId: string;
  contentId?: string;
  taskId?: string;
  title: string;
  prompt: string;
  events: Entry[];
  report?: string;
  lastStatus?: string;
  savedVersion?: string;
  demoTask?: PublishTask;
};
export function fresh(): Run {
  return {
    id: crypto.randomUUID(),
    accountId: "",
    kind: "imageText",
    prompt: "",
    title: "",
    events: [],
  };
}

export function parseCopy(raw: string): Copy {
  let value;
  try {
    value = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {
    throw Error("模型未返回结构化稿件，请重试。");
  }
  if (
    typeof value?.title !== "string" ||
    !value.title.trim() ||
    typeof value.body !== "string" ||
    !value.body.trim()
  )
    throw Error("缺少标题或正文，未写入主稿。");
  return {
    title: value.title.trim(),
    body: value.body.trim(),
    summary: typeof value.summary === "string" ? value.summary.trim() : "",
    tags: [
      ...new Set<string>(
        (Array.isArray(value.tags) ? value.tags : [])
          .filter((v: unknown) => typeof v === "string")
          .map((s: string) => s.trim().replace(/^#+/, ""))
          .filter(Boolean),
      ),
    ],
  };
}

export function relatedWork(task: PublishTask | undefined, works: ExternalWork[]) {
  if (task?.status !== "SUCCESS" || !task.externalId) return;
  return works.find(
    (w) =>
      w.platformId === task.platformId &&
      w.accountId === task.accountId &&
      w.externalId === task.externalId,
  );
}
export function steps(run: Run, account: string, task?: PublishTask, work?: ExternalWork) {
  const published = task?.status === "SUCCESS";
  const status = task
    ? task.paused
      ? "已暂停"
      : PUBLISH_STATUS_META[task.status].label
    : run.taskId
      ? "等待回读"
      : "待创建";
  return [
    account,
    run.contentId ? "已有主稿" : "待创作",
    status,
    work ? "已归档" : published ? "待同步" : "等待发布",
    run.report ? "已复盘" : work?.metrics.length ? "可分析" : "等待数据",
  ];
}

export function editorCopy(kind: ContentKind, copy: Copy) {
  return kind === "imageText" || kind === "video"
    ? { ...copy, summary: copy.body, body: "" }
    : copy;
}
