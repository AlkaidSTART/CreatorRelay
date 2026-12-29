import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { SegmentedTabs } from "@/components/MotionPrimitives";
import { OverviewTrendChart } from "./components/OverviewTrendChart";
import { PageHeader } from "@/components/PageHeader";
import { SopGuideBar } from "@/components/SopGuideBar";
import { PlatformLogo } from "@/features/platform/PlatformLogo";
import { Select } from "@/components/Select";
import { StatusText } from "@/components/StatusText";
import { useOperationsStore, usePlatformStore } from "@/stores";
import type { ContentKind } from "@/types/content";
import type { AnalyticsGranularity, AnalyticsRange } from "@/types/operations";
import {
  analyticsToTrendDataset,
  contentKindText,
  formatMetricNumber,
  isTrafficMetric,
} from "@/utils/operations";

const rangeOptions: Array<{ id: AnalyticsRange; label: string }> = [
  { id: "7d", label: "近 7 天" },
  { id: "30d", label: "近 30 天" },
  { id: "90d", label: "近 90 天" },
];

const granularityOptions: Array<{ id: AnalyticsGranularity; label: string }> = [
  { id: "day", label: "按日" },
  { id: "week", label: "按周" },
  { id: "month", label: "按月" },
];

const kindOptions: Array<{ value: "ALL" | ContentKind; label: string }> = [
  { value: "ALL", label: "全部形态" },
  { value: "video", label: "视频" },
  { value: "imageText", label: "图文" },
  { value: "imageArticle", label: "图文文章" },
  { value: "article", label: "纯文章" },
];

export function AnalyticsPage() {
  const navigate = useNavigate();
  const accounts = usePlatformStore((state) => state.accounts);
  const initializeAccounts = usePlatformStore((state) => state.initialize);
  const analytics = useOperationsStore((state) => state.analytics);
  const initializeOperations = useOperationsStore((state) => state.initialize);
  const loadAnalytics = useOperationsStore((state) => state.loadAnalytics);
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [granularity, setGranularity] = useState<AnalyticsGranularity>("day");
  const [metricScope, setMetricScope] = useState<"traffic" | "all">("traffic");
  const [platformId, setPlatformId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [contentKind, setContentKind] = useState<"ALL" | ContentKind>("ALL");

  useEffect(() => {
    void initializeAccounts();
    void initializeOperations();
  }, [initializeAccounts, initializeOperations]);

  useEffect(() => {
    void loadAnalytics({
      range,
      granularity,
      platformId: platformId || null,
      accountId: accountId || null,
      contentKind: contentKind === "ALL" ? null : contentKind,
      workId: null,
    });
  }, [accountId, contentKind, granularity, loadAnalytics, platformId, range]);

  const displayedSeries = useMemo(() => {
    if (!analytics) return [];
    if (metricScope === "all") return analytics.series;
    const trafficOnly = analytics.series.filter((item) => isTrafficMetric(item.metricName));
    return trafficOnly.length > 0 ? trafficOnly : analytics.series;
  }, [analytics, metricScope]);

  const hasNonTrafficMetrics = useMemo(
    () => Boolean(analytics?.series.some((item) => !isTrafficMetric(item.metricName))),
    [analytics],
  );

  const dataset = useMemo(
    () =>
      analytics
        ? analyticsToTrendDataset({ ...analytics, series: displayedSeries })
        : { dates: [], series: [] },
    [analytics, displayedSeries],
  );
  const visibleAccounts = accounts.filter(
    (account) => !platformId || account.platformId === platformId,
  );

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="数据分析"
        description="按时间粒度与渠道维度对比流量趋势及原始指标序列"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedTabs
              items={granularityOptions}
              value={granularity}
              onChange={setGranularity}
              layoutId="analytics-granularity"
              ariaLabel="统计粒度"
              size="sm"
            />
            <SegmentedTabs
              items={rangeOptions}
              value={range}
              onChange={setRange}
              layoutId="analytics-range"
              ariaLabel="时间范围"
              size="sm"
            />
          </div>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px] space-y-8">
          <SopGuideBar
            currentStep={5}
            completedSteps={displayedSeries.length > 0 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]}
            hint="第 5 步：按同一平台、账号和相近发布时长对比原始指标趋势，总结下一篇优化点，然后回到内容工作室开启下一轮创作。"
            action={{
              label: "写下一篇主稿",
              onClick: () => navigate("/studio"),
              variant: "secondary",
            }}
          />

          {/* Open Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Select
                size="sm"
                aria-label="筛选平台"
                value={platformId}
                onChange={(event) => {
                  setPlatformId(event.target.value);
                  setAccountId("");
                }}
              >
                <option value="">全部平台</option>
                {Array.from(
                  new Map(accounts.map((account) => [account.platformId, account.platformName])),
                ).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
              <Select
                size="sm"
                aria-label="筛选账号"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
              >
                <option value="">全部账号</option>
                {visibleAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.alias}
                  </option>
                ))}
              </Select>
              <Select
                size="sm"
                aria-label="筛选内容形态"
                value={contentKind}
                onChange={(event) => setContentKind(event.target.value as typeof contentKind)}
              >
                {kindOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>

            {hasNonTrafficMetrics && (
              <SegmentedTabs
                items={[
                  { id: "traffic" as const, label: "流量指标" },
                  { id: "all" as const, label: "全部指标" },
                ]}
                value={metricScope}
                onChange={setMetricScope}
                layoutId="analytics-metric-scope"
                ariaLabel="指标范围"
                size="sm"
              />
            )}
          </div>

          {/* Open Trend Chart Section */}
          <section className="space-y-4 border-b border-line pb-8">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">流量趋势</h2>
                <span className="text-xs font-medium tabular-nums text-ink-muted">
                  {dataset.series.length} 条序列
                </span>
              </div>
            </div>

            {dataset.series.length ? (
              <OverviewTrendChart dataset={dataset} height={340} ariaLabel="各平台流量趋势折线图" />
            ) : (
              <div className="py-12 text-sm text-ink-muted">
                当前筛选范围内没有可展示的流量指标序列。
              </div>
            )}
          </section>

          {analytics?.warnings.length ? (
            <div className="space-y-1.5 border-l-2 border-warn bg-warn-container/20 px-4 py-3">
              {analytics.warnings.map((warning) => (
                <div key={warning}>
                  <StatusText tone="warn" variant="plain">
                    {warning}
                  </StatusText>
                </div>
              ))}
            </div>
          ) : null}

          {/* Open Series Breakdown Ledger */}
          <section className="space-y-3">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                原始指标序列
              </h2>
              <span className="text-xs font-medium tabular-nums text-ink-muted">
                {displayedSeries.length}
              </span>
            </div>

            {displayedSeries.length > 0 ? (
              <div className="border-t border-line">
                <div className="hidden grid-cols-[minmax(0,1fr)_220px_128px] items-center gap-4 border-b border-line/70 px-2 py-2.5 text-[11px] font-medium tracking-[0.04em] text-ink-muted md:grid">
                  <span>作品与指标</span>
                  <span>采样窗口</span>
                  <span className="text-right">最新值</span>
                </div>
                <div className="divide-y divide-line">
                  {displayedSeries.map((series) => {
                    const last = series.points[series.points.length - 1];
                    const first = series.points[0];
                    return (
                      <div
                        key={series.key}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-2 py-4 transition-colors hover:bg-hover/35 md:grid-cols-[minmax(0,1fr)_220px_128px]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <PlatformLogo
                            platformId={series.platformId}
                            platformName={series.platformName}
                            size={20}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-ink">
                              {series.title}
                            </div>
                            <div className="mt-1 truncate text-xs text-ink-muted">
                              {series.platformName} · {series.accountAlias} ·{" "}
                              {contentKindText(series.contentKind)} · {series.metricName}
                            </div>
                            {series.metricDefinition && (
                              <div className="mt-0.5 truncate text-xs text-ink-faint">
                                {series.metricDefinition}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="hidden text-xs tabular-nums text-ink-muted md:block">
                          {series.points.length} 个采样 · {first?.bucket ?? "—"} →{" "}
                          {last?.bucket ?? "—"}
                        </div>
                        <div className="shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                          {last ? `${formatMetricNumber(last.value)} ${series.unit}` : "未知"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="border-t border-line py-8 text-sm text-ink-muted">暂无采样序列。</div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
