import { describe, expect, it } from "vitest";
import type { PublishTask, SyncRunResult } from "../../../types/operations";
import { buildDashboardTrendDataset, buildDashboardTrendOption } from "./DashboardTrendChart";

function makeTask(overrides: Partial<PublishTask>): PublishTask {
  return {
    id: overrides.id ?? "task-1",
    sourceType: "platformDraft",
    sourceId: "src-1",
    contentId: "cnt-1",
    contentVersion: "v1",
    contentKind: "article",
    platformId: "juejin",
    platformName: "掘金",
    accountId: "acc-1",
    accountAlias: "主账号",
    adapterId: null,
    title: "测试任务",
    body: "",
    tags: [],
    media: [],
    executionMode: "manual",
    status: "CREATED",
    paused: false,
    scheduledAt: null,
    externalId: null,
    externalUrl: null,
    errorCode: null,
    errorMessage: null,
    nextAction: null,
    attemptCount: 0,
    createdAt: "2026-12-29T08:00:00.000Z",
    updatedAt: "2026-12-29T08:00:00.000Z",
    ...overrides,
  };
}

function makeSyncRun(overrides: Partial<SyncRunResult>): SyncRunResult {
  return {
    id: overrides.id ?? "run-1",
    accountId: "acc-1",
    platformId: "juejin",
    adapterId: "juejin-adapter",
    status: "FAILED",
    message: "同步失败",
    importedCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    errorCount: 1,
    accountInvalid: false,
    errors: ["network"],
    startedAt: "2026-12-28T08:00:00.000Z",
    completedAt: "2026-12-28T08:05:00.000Z",
    ...overrides,
  };
}

describe("DashboardTrendChart", () => {
  it("buckets tasks and sync errors across the selected range", () => {
    const dataset = buildDashboardTrendDataset({
      tasks: [
        makeTask({ id: "t1", status: "SUCCESS", createdAt: "2026-12-27T08:00:00.000Z" }),
        makeTask({ id: "t2", status: "PENDING", createdAt: "2026-12-29T08:00:00.000Z" }),
        makeTask({
          id: "t3",
          status: "NEEDS_MANUAL_ACTION",
          platformId: "zhihu",
          createdAt: "2026-12-29T08:00:00.000Z",
        }),
        makeTask({ id: "t4", status: "FAILED", createdAt: "2026-12-29T08:00:00.000Z" }),
      ],
      syncRuns: [
        makeSyncRun({ id: "r1", status: "FAILED", completedAt: "2026-12-28T08:05:00.000Z" }),
        makeSyncRun({ id: "r2", status: "SUCCESS", completedAt: "2026-12-28T09:05:00.000Z" }),
      ],
      range: "7d",
      to: "2026-12-29T10:00:00.000Z",
      platformId: "juejin",
    });

    expect(dataset.dates).toHaveLength(7);
    expect(dataset.dates[0]).toBe("2026-12-23");
    expect(dataset.dates[6]).toBe("2026-12-29");
    expect(dataset.recentPublishes).toEqual([0, 0, 0, 0, 1, 0, 0]);
    expect(dataset.pendingTasks).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(dataset.syncErrors).toEqual([0, 0, 0, 0, 0, 1, 0]);
  });

  it("builds a three-series ECharts line option with formatted tooltip", () => {
    const dataset = buildDashboardTrendDataset({
      tasks: [makeTask({ id: "t1", status: "PENDING", createdAt: "2026-12-29T08:00:00.000Z" })],
      syncRuns: [],
      range: "7d",
      to: "2026-12-29T10:00:00.000Z",
    });
    const option = buildDashboardTrendOption(dataset);

    expect(option.xAxis).toMatchObject({
      type: "category",
      data: dataset.dates,
    });
    expect(option.yAxis).toMatchObject({
      type: "value",
      min: 0,
      minInterval: 1,
    });

    const series = Array.isArray(option.series) ? option.series : [];
    expect(series.map((item) => item.name)).toEqual(["近期发布", "待处理任务", "同步异常"]);
    expect(series.every((item) => item.type === "line")).toBe(true);

    const tooltip = Array.isArray(option.tooltip) ? option.tooltip[0] : option.tooltip;
    const formatter = tooltip?.formatter;
    if (typeof formatter !== "function") {
      throw new Error("Expected tooltip formatter to be a function");
    }

    const html = formatter(
      [
        { axisValueLabel: "2026-12-29", seriesName: "近期发布", value: 0, color: "#15803d" },
        { axisValueLabel: "2026-12-29", seriesName: "待处理任务", value: 1, color: "#c2410c" },
        { axisValueLabel: "2026-12-29", seriesName: "同步异常", value: 0, color: "#dc2626" },
      ] as never,
      "",
      () => {},
    );
    expect(String(html)).toContain("2026-12-29");
    expect(String(html)).toContain("近期发布");
    expect(String(html)).toContain("待处理任务");
    expect(String(html)).toContain("同步异常");
    expect(String(html)).toContain("1");
  });
});
