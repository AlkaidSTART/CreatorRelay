import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart, type LineSeriesOption } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type TooltipComponentOption,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useUiStore } from "../../../stores";
import type { ContentKind } from "../../../types/content";
import type { AnalyticsRange, PublishTask, SyncRunResult } from "../../../types/operations";

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export type DashboardTrendOption = echarts.ComposeOption<
  LineSeriesOption | GridComponentOption | TooltipComponentOption | LegendComponentOption
>;

export interface DashboardTrendDataset {
  dates: string[];
  recentPublishes: number[];
  pendingTasks: number[];
  syncErrors: number[];
  totals?: {
    recentPublishCount: number;
    pendingTaskCount: number;
    syncErrorCount: number;
  };
}

export interface BuildDashboardTrendDatasetInput {
  tasks: PublishTask[];
  syncRuns: SyncRunResult[];
  range: AnalyticsRange;
  to: string;
  platformId?: string | null;
  accountId?: string | null;
  contentKind?: ContentKind | null;
}

interface TooltipDatum {
  axisValueLabel?: string;
  color?: string;
  seriesName?: string;
  value?: number | string;
}

interface ChartThemeColors {
  surface: string;
  line: string;
  lineStrong: string;
  splitLine: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  ok: string;
  warn: string;
  err: string;
}

const PENDING_TASK_STATUSES = new Set([
  "CREATED",
  "VALIDATING",
  "PENDING",
  "SCHEDULED",
  "NEEDS_MANUAL_ACTION",
]);

function readChartThemeColors(): ChartThemeColors {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") {
    return {
      surface: "#ffffff",
      line: "#e8e8e8",
      lineStrong: "#d4d4d4",
      splitLine: "#f4f4f4",
      ink: "#0a0a0a",
      inkSecondary: "#404040",
      inkMuted: "#6b6b6b",
      ok: "#15803d",
      warn: "#c2410c",
      err: "#dc2626",
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    surface: pick("--bg-surface", "#ffffff"),
    line: pick("--border-hairline", "#e8e8e8"),
    lineStrong: pick("--border-strong", "#d4d4d4"),
    splitLine: pick("--bg-subtle", "#f4f4f4"),
    ink: pick("--ink-primary", "#0a0a0a"),
    inkSecondary: pick("--ink-secondary", "#404040"),
    inkMuted: pick("--ink-muted", "#6b6b6b"),
    ok: pick("--status-ok", "#15803d"),
    warn: pick("--status-warn", "#c2410c"),
    err: pick("--status-err", "#dc2626"),
  };
}

function toLocalDateKey(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDateKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return toLocalDateKey(date);
}

function rangeDayCount(range: AnalyticsRange): number {
  if (range === "7d") return 7;
  if (range === "30d") return 30;
  return 90;
}

export function buildDashboardTrendDataset(
  input: BuildDashboardTrendDatasetInput,
): DashboardTrendDataset {
  const days = rangeDayCount(input.range);
  const parsedEnd = new Date(input.to);
  const endDate = Number.isNaN(parsedEnd.getTime()) ? new Date() : parsedEnd;
  endDate.setHours(0, 0, 0, 0);

  const dates: string[] = [];
  const indexByDate = new Map<string, number>();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const cursor = new Date(endDate);
    cursor.setDate(endDate.getDate() - offset);
    const key = toLocalDateKey(cursor);
    indexByDate.set(key, dates.length);
    dates.push(key);
  }

  const recentPublishes = Array.from({ length: dates.length }, () => 0);
  const pendingTasks = Array.from({ length: dates.length }, () => 0);
  const syncErrors = Array.from({ length: dates.length }, () => 0);

  for (const task of input.tasks) {
    if (input.platformId && task.platformId !== input.platformId) continue;
    if (input.accountId && task.accountId !== input.accountId) continue;
    if (input.contentKind && task.contentKind !== input.contentKind) continue;
    const key = parseLocalDateKey(task.createdAt);
    const index = key ? indexByDate.get(key) : undefined;
    if (index === undefined) continue;
    if (task.status === "SUCCESS") {
      recentPublishes[index] += 1;
    } else if (PENDING_TASK_STATUSES.has(task.status)) {
      pendingTasks[index] += 1;
    }
  }

  for (const run of input.syncRuns) {
    if (input.platformId && run.platformId !== input.platformId) continue;
    if (input.accountId && run.accountId !== input.accountId) continue;
    if (run.status === "SUCCESS") continue;
    const key = parseLocalDateKey(run.completedAt);
    const index = key ? indexByDate.get(key) : undefined;
    if (index === undefined) continue;
    syncErrors[index] += 1;
  }

  return {
    dates,
    recentPublishes,
    pendingTasks,
    syncErrors,
  };
}

export function buildDashboardTrendOption(dataset: DashboardTrendDataset): DashboardTrendOption {
  const colors = readChartThemeColors();
  const showSymbol = dataset.dates.length <= 14;
  const maxValue = Math.max(
    0,
    ...dataset.recentPublishes,
    ...dataset.pendingTasks,
    ...dataset.syncErrors,
  );

  const totals = dataset.totals ?? {
    recentPublishCount: dataset.recentPublishes.reduce((sum, value) => sum + value, 0),
    pendingTaskCount: dataset.pendingTasks.reduce((sum, value) => sum + value, 0),
    syncErrorCount: dataset.syncErrors.reduce((sum, value) => sum + value, 0),
  };

  const seriesMeta = [
    {
      name: "近期发布",
      data: dataset.recentPublishes,
      color: colors.ok,
      count: totals.recentPublishCount,
      z: 3,
    },
    {
      name: "待处理任务",
      data: dataset.pendingTasks,
      color: colors.warn,
      count: totals.pendingTaskCount,
      z: 4,
    },
    {
      name: "同步异常",
      data: dataset.syncErrors,
      color: colors.err,
      count: totals.syncErrorCount,
      z: 2,
    },
  ];
  const countByName = new Map(seriesMeta.map((item) => [item.name, item.count]));

  return {
    animationDuration: 420,
    color: seriesMeta.map((item) => item.color),
    grid: {
      top: 38,
      right: 16,
      bottom: 20,
      left: 8,
      containLabel: true,
    },
    legend: {
      top: 0,
      left: 0,
      icon: "circle",
      itemWidth: 7,
      itemHeight: 7,
      itemGap: 20,
      formatter: (name: string) => {
        const count = countByName.get(name) ?? 0;
        const countStyle =
          name === "待处理任务" && count > 0
            ? "warn"
            : name === "同步异常" && count > 0
              ? "err"
              : "count";
        return `{label|${name}}  {${countStyle}|${count}}`;
      },
      textStyle: {
        rich: {
          label: {
            color: colors.inkSecondary,
            fontSize: 12,
          },
          count: {
            color: colors.ink,
            fontSize: 12,
            fontWeight: 600,
          },
          warn: {
            color: colors.warn,
            fontSize: 12,
            fontWeight: 600,
          },
          err: {
            color: colors.err,
            fontSize: 12,
            fontWeight: 600,
          },
        },
      },
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderWidth: 1,
      padding: [10, 14],
      extraCssText: "border-radius: 14px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);",
      textStyle: {
        color: colors.ink,
        fontSize: 12,
      },
      axisPointer: {
        type: "line",
        lineStyle: {
          color: colors.lineStrong,
          type: "dashed",
        },
      },
      formatter: (params: unknown) => {
        const items = (Array.isArray(params) ? params : [params]) as TooltipDatum[];
        if (items.length === 0) return "";
        const dateLabel = items[0]?.axisValueLabel ?? "";
        const rows = items.map((item) => {
          const name = item.seriesName ?? "";
          const numericValue = typeof item.value === "number" ? item.value : 0;
          const dotColor = typeof item.color === "string" ? item.color : colors.ink;
          return [
            `<div style="display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:6px;">`,
            `<span style="display:inline-flex;align-items:center;gap:6px;color:${colors.inkSecondary};">`,
            `<span style="width:7px;height:7px;border-radius:999px;background:${dotColor};display:inline-block;"></span>`,
            `${name}`,
            `</span>`,
            `<strong style="color:${colors.ink};font-variant-numeric:tabular-nums;">${numericValue}</strong>`,
            `</div>`,
          ].join("");
        });
        return `<div style="font-weight:600;color:${colors.ink};margin-bottom:4px;font-variant-numeric:tabular-nums;">${dateLabel}</div>${rows.join("")}`;
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: dataset.dates,
      axisLine: {
        lineStyle: {
          color: colors.line,
        },
      },
      axisTick: {
        show: false,
      },
      axisLabel: {
        color: colors.inkMuted,
        fontSize: 11,
        margin: 10,
        formatter: (value: string) => (value.length >= 10 ? value.slice(5) : value),
      },
    },
    yAxis: {
      type: "value",
      min: 0,
      max: maxValue < 3 ? 3 : undefined,
      minInterval: 1,
      splitNumber: 3,
      axisLine: {
        show: false,
      },
      axisTick: {
        show: false,
      },
      axisLabel: {
        color: colors.inkMuted,
        fontSize: 11,
      },
      splitLine: {
        lineStyle: {
          color: colors.splitLine,
        },
      },
    },
    series: seriesMeta.map((item) => ({
      name: item.name,
      type: "line",
      smooth: 0.25,
      showSymbol,
      symbol: "circle",
      symbolSize: 5,
      z: item.z,
      data: item.data,
      lineStyle: {
        width: 1.75,
        color: item.color,
      },
      itemStyle: {
        color: item.color,
      },
      areaStyle: {
        color: item.color,
        opacity: 0.06,
      },
      emphasis: {
        focus: "series",
      },
    })),
  };
}

interface DashboardTrendChartProps {
  dataset: DashboardTrendDataset;
  height?: number;
  ariaLabel?: string;
}

export function DashboardTrendChart({
  dataset,
  height = 232,
  ariaLabel = "运营状态趋势折线图",
}: DashboardTrendChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const latestDatasetRef = useRef(dataset);
  const theme = useUiStore((state) => state.theme);

  latestDatasetRef.current = dataset;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;
    let observer: ResizeObserver | null = null;
    let frameId = 0;
    const handleResize = () => {
      chartRef.current?.resize();
    };

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const initDelay = prefersReducedMotion ? 0 : 190;

    const timerId = window.setTimeout(() => {
      frameId = requestAnimationFrame(() => {
        if (disposed || !containerRef.current) return;
        const chart = echarts.init(containerRef.current);
        chartRef.current = chart;
        chart.setOption(buildDashboardTrendOption(latestDatasetRef.current), true);

        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(handleResize);
          observer.observe(containerRef.current);
        } else {
          window.addEventListener("resize", handleResize);
        }
      });
    }, initDelay);

    return () => {
      disposed = true;
      window.clearTimeout(timerId);
      cancelAnimationFrame(frameId);
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener("resize", handleResize);
      }
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(buildDashboardTrendOption(dataset), true);
  }, [dataset, theme]);

  return (
    <div
      ref={containerRef}
      className="w-full"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    />
  );
}
