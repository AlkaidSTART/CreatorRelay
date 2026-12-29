import { expect, it } from "vitest";
import { xhsUploadGuide } from "./model";

it("区分已确认任务与账号变化导致的失败，即使扩展记录暂不可用", () => {
  expect(xhsUploadGuide("export_manual_package_or_open_platform", undefined, true, false).label).toBe("待上传");
  for (const upload of [undefined, { state: "failed", stage: null }]) {
    const guide = xhsUploadGuide("账号已变化", upload, true, false);
    expect(guide.label).toBe("上传失败");
    expect(guide.detail).toContain("账号已变化");
  }
});

it.each([
  ["接收图片 1/2", "图文处理中"],
  ["图文已填写，请在小红书核对并亲自发布", "等待本人发布"],
  ["等待平台回执", "等待回传"],
  ["正在回传结果", "等待回传"],
])("显示扩展阶段 %s", (stage, label) => {
  expect(xhsUploadGuide(null, { state: "waiting", stage }, true, false).label).toBe(label);
});

it("超时和离线优先于旧进度，未核实的结果阻止重复上传", () => {
  const stage = "图文已填写";
  expect(xhsUploadGuide(null, { state: "timeout", stage }, true, false).label).toBe("超时待核对");
  expect(xhsUploadGuide(null, { state: "waiting", stage }, false, false).label).toBe("扩展离线");
  for (const state of ["unknown", "review", "rejected"]) {
    expect(xhsUploadGuide(null, { state, stage }, true, false).lock).toBe(true);
  }
  expect(xhsUploadGuide(null, undefined, true, true).lock).toBe(true);
});
