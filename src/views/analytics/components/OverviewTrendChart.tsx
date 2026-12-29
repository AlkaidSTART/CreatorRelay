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
import type { OverviewTrendDataset } from "../../../data/demoData";
import { useUiStore } from "../../../stores";

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export type OverviewTrendOption = echarts.ComposeOption<
  LineSeriesOption | GridComponentOption | TooltipComponentOption | LegendComponentOption
>;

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
}

function readChartThemeColors(): ChartThemeColors {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") {
    return {
      surface: "#fdfcfa",
      line: "#e5e0d6",
      lineStrong: "#cfc8bb",
      splitLine: "#f0ece5",
      ink: "#1c1916",
      inkSecondary: "#514b43",
      inkMuted: "#6f685d",
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    surface: pick("--bg-surface", "#fdfcfa"),
    line: pick("--border-hairline", "#e5e0d6"),
    lineStrong: pick("--border-strong", "#cfc8bb"),
    splitLine: pick("--bg-subtle", "#f0ece5"),
    ink: pick("--ink-primary", "#1c1916"),
    inkSecondary: pick("--ink-secondary", "#514b43"),
    inkMuted: pick("--ink-muted", "#6f685d"),
  };
}

export function buildOverviewTrendOption(dataset: OverviewTrendDataset): OverviewTrendOption {
  const colors = readChartThemeColors();
  const metricByPlatform = new Map(
    dataset.series.map((item) => [item.platformName, item.metricLabel]),
  );

  return {
    animationDuration: 450,
    color: dataset.series.map((item) => item.color),
    grid: {
      top: 40,
      right: 16,
      bottom: 24,
      left: 12,
      containLabel: true,
    },
    legend: {
      type: "scroll",
      top: 0,
      left: 0,
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 16,
      textStyle: {
        color: colors.inkSecondary,
        fontSize: 12,
      },
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderWidth: 1,
      padding: [10, 14],
      extraCssText: "border-radius: 14px; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);",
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
          const metricLabel = metricByPlatform.get(name) ?? name;
          const numericValue = typeof item.value === "number" ? item.value : null;
          const formatted =
            numericValue == null || Number.isNaN(numericValue)
              ? "无采样"
              : numericValue.toLocaleString("zh-CN");
          const dotColor = typeof item.color === "string" ? item.color : colors.ink;
          return [
            `<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:6px;">`,
            `<span style="display:inline-flex;align-items:center;gap:6px;color:${colors.inkSecondary};">`,
            `<span style="width:7px;height:7px;border-radius:999px;background:${dotColor};display:inline-block;"></span>`,
            `${name} · ${metricLabel}`,
            `</span>`,
            `<strong style="color:${colors.ink};font-variant-numeric:tabular-nums;">${formatted}</strong>`,
            `</div>`,
          ].join("");
        });
        return `<div style="font-weight:600;color:${colors.ink};margin-bottom:4px;">${dateLabel}</div>${rows.join("")}`;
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
      },
    },
    yAxis: {
      type: "value",
      splitNumber: 4,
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
    series: dataset.series.map((item) => ({
      name: item.platformName,
      type: "line",
      smooth: 0.3,
      connectNulls: false,
      showSymbol: true,
      symbol: "circle",
      symbolSize: 5,
      data: item.values,
      lineStyle: {
        width: 2,
        color: item.color,
      },
      itemStyle: {
        color: item.color,
      },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: `${item.color}1f` },
          { offset: 1, color: `${item.color}00` },
        ]),
      },
      emphasis: {
        focus: "series",
      },
    })),
  };
}

interface OverviewTrendChartProps {
  dataset: OverviewTrendDataset;
  height?: number;
  ariaLabel?: string;
}

export function OverviewTrendChart({
  dataset,
  height = 280,
  ariaLabel = "各平台流量趋势折线图",
}: OverviewTrendChartProps) {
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
    const handleResize = () => {
      chartRef.current?.resize();
    };

    const frameId = requestAnimationFrame(() => {
      if (disposed || !containerRef.current) return;
      const chart = echarts.init(containerRef.current);
      chartRef.current = chart;
      chart.setOption(buildOverviewTrendOption(latestDatasetRef.current), true);

      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(handleResize);
        observer.observe(containerRef.current);
      } else {
        window.addEventListener("resize", handleResize);
      }
    });

    return () => {
      disposed = true;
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
    chartRef.current.setOption(buildOverviewTrendOption(dataset), true);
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
