import { useEffect, useMemo, useState } from "react";
import { OverviewTrendChart } from "./components/OverviewTrendChart";
import { PageHeader } from "../../components/PageHeader";
import { PlatformLogo } from "../../features/platform/PlatformLogo";
import { Select } from "../../components/Select";
import { StatusText } from "../../components/StatusText";
import { useOperationsStore, usePlatformStore } from "../../stores";
import type { ContentKind } from "../../types/content";
import type { AnalyticsGranularity, AnalyticsRange } from "../../types/operations";
import {
  analyticsToTrendDataset,
  contentKindText,
  formatMetricNumber,
  isTrafficMetric,
} from "../../utils/operations";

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
    <main className="flex h-full min-w-0 flex-col bg-canvas">
      <PageHeader
        title="数据分析"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="m3-segmented" role="tablist" aria-label="统计粒度">
              {granularityOptions.map((item) => {
                const active = granularity === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setGranularity(item.id)}
                    className={`h-7.5 cursor-pointer rounded-full px-3 text-[13px] font-medium transition-all ${
                      active
                        ? "bg-surface text-ink shadow-elevation-1"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="m3-segmented" role="tablist" aria-label="时间范围">
              {rangeOptions.map((item) => {
                const active = range === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRange(item.id)}
                    className={`h-7.5 cursor-pointer rounded-full px-3 text-[13px] font-medium transition-all ${
                      active
                        ? "bg-surface text-ink shadow-elevation-1"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-7 pt-1 pb-7">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="sm"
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

        {/* Trend Chart */}
        <section className="panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-md font-medium text-ink">流量趋势</h2>
              <span className="text-xs text-ink-muted">{dataset.series.length} 条序列</span>
            </div>
            {hasNonTrafficMetrics && (
              <div className="m3-segmented" role="tablist" aria-label="指标范围">
                {(
                  [
                    { id: "traffic", label: "流量指标" },
                    { id: "all", label: "全部指标" },
                  ] as const
                ).map((item) => {
                  const active = metricScope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setMetricScope(item.id)}
                      className={`h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-all ${
                        active
                          ? "bg-surface text-ink shadow-elevation-1"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {dataset.series.length ? (
            <div className="border-t border-line pt-4">
              <OverviewTrendChart dataset={dataset} height={320} ariaLabel="各平台流量趋势折线图" />
            </div>
          ) : (
            <div className="border-y border-line py-8 text-sm text-ink-muted">
              当前筛选范围内没有可展示的流量指标序列。
            </div>
          )}
        </section>

        {analytics?.warnings.length ? (
          <div className="space-y-1">
            {analytics.warnings.map((warning) => (
              <div key={warning}>
                <StatusText tone="warn">{warning}</StatusText>
              </div>
            ))}
          </div>
        ) : null}

        {/* Series Breakdown List */}
        <section className="space-y-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-md font-medium text-ink">原始指标序列</h2>
            <span className="text-xs text-ink-muted">{displayedSeries.length}</span>
          </div>

          <div className="panel divide-y divide-line">
            {displayedSeries.map((series) => {
              const last = series.points[series.points.length - 1];
              const first = series.points[0];
              return (
                <div
                  key={series.key}
                  className="flex flex-wrap items-center justify-between gap-4 px-3 py-3 transition-colors hover:bg-hover/40"
                >
                  <div className="flex min-w-[240px] flex-1 items-center gap-3">
                    <PlatformLogo platformName={series.platformName} size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{series.title}</div>
                      <div className="mt-1 truncate text-xs text-ink-muted">
                        {series.platformName} · {series.accountAlias} ·{" "}
                        {contentKindText(series.contentKind)} · {series.metricName}
                      </div>
                      {series.metricDefinition && (
                        <div className="mt-1 truncate text-xs text-ink-muted">
                          {series.metricDefinition}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-ink-muted">
                    {series.points.length} 个采样 · {first?.bucket ?? "—"} → {last?.bucket ?? "—"}
                  </div>
                  <div className="w-32 shrink-0 text-right text-sm font-medium tabular-nums text-ink">
                    {last ? `${formatMetricNumber(last.value)} ${series.unit}` : "未知"}
                  </div>
                </div>
              );
            })}
            {!displayedSeries.length && (
              <div className="px-3 py-4 text-sm text-ink-muted">暂无采样序列。</div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
