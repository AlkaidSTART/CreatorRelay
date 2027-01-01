import { describe, it, expect } from "vitest";
import type { ExternalWork, PublishTask } from "@/types/operations";
import { editorCopy, fresh, parseCopy, relatedWork, steps } from "./model";

describe("workbench", () => {
  it("extracts only content fields and maps the full copy to the publication field", () => {
    const copy = parseCopy(
      '```json\n{"title":"标题","body":"正文","summary":"摘要","tags":["#话题","话题"],"publish":true,"accountId":"wrong"}\n```',
    );
    expect(copy).toEqual({ title: "标题", body: "正文", summary: "摘要", tags: ["话题"] });
    for (const kind of ["video", "imageText"] as const)
      expect(editorCopy(kind, copy).summary).toBe("正文");
    for (const kind of ["article", "imageArticle"] as const)
      expect(editorCopy(kind, copy)).toEqual(copy);
  });
  it("rejects incomplete responses before creating content", () => {
    for (const value of ["hello", "null", '{"title":"ok","body":" "}'])
      expect(() => parseCopy(value)).toThrow(/模型未返回|缺少标题/);
  });
  it("only matches a confirmed receipt from the same platform and account", () => {
    const t = {
      status: "SUCCESS",
      externalId: "id",
      platformId: "xhs",
      accountId: "a",
    } as PublishTask;
    const w = {
      externalId: "id",
      platformId: "xhs",
      accountId: "a",
      metrics: [],
    } as unknown as ExternalWork;
    expect(
      relatedWork(t, [
        { ...w, accountId: "b" },
        { ...w, platformId: "other" },
      ]),
    ).toBeUndefined();
    expect(relatedWork({ ...t, status: "PUBLISHING" }, [w])).toBeUndefined();
    expect(relatedWork(t, [w])).toBe(w);
    expect(steps(fresh(), "已登录", t, w).slice(3)).toEqual(["已归档", "等待数据"]);
  });
  it("never promotes a paused or failed task to publication", () => {
    const run = { ...fresh(), taskId: "1", contentId: "2" };
    expect(steps(run, "待验证", { paused: true, status: "PENDING" } as PublishTask)[2]).toBe(
      "已暂停",
    );
    expect(steps(run, "待验证", { status: "FAILED" } as PublishTask)[3]).toBe("等待发布");
  });
});
