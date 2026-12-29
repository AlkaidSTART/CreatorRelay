import {
  AlertCircle,
  BookOpen,
  Clock3,
  Globe2,
  Images,
  Send,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components/Button";
import { ArrowRight } from "../../components/Icons";
import { AnimatedCount, StaggerGroup, StaggerItem } from "../../components/MotionPrimitives";
import { PageHeader } from "../../components/PageHeader";
import { Select } from "../../components/Select";
import { StatusText, type StatusTone } from "../../components/StatusText";
import { PlatformLogo } from "../../features/platform/PlatformLogo";
import { useOperationsStore, usePlatformStore } from "../../stores";
import type { ContentKind } from "../../types/content";
import type { AnalyticsRange, PublishTaskStatus } from "../../types/operations";
import {
  computeDashboardView,
  contentKindText,
  formatMetricNumber,
  primaryMetric,
  PUBLISH_STATUS_META,
  workStatusLabel,
} from "../../utils/operations";

const kindOptions: Array<{ value: "ALL" | ContentKind; label: string }> = [
  { value: "ALL", label: "全部形态" },
  { value: "video", label: "视频" },
  { value: "imageText", label: "图文" },
  { value: "imageArticle", label: "图文文章" },
  { value: "article", label: "纯文章" },
];

const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "会话有效",
  AUTHENTICATING: "验证中",
  EXPIRED: "会话已过期",
  NEEDS_REAUTH: "需重新授权",
  UNAUTHORIZED: "未登录",
  ERROR: "校验失败",
  DISABLED: "已禁用",
};

const TASK_TONE: Record<PublishTaskStatus, StatusTone> = {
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

export function DashboardPage() {
  const navigate = useNavigate();
  const accounts = usePlatformStore((state) => state.accounts);
  const initializeAccounts = usePlatformStore((state) => state.initialize);
  const tasks = useOperationsStore((state) => state.tasks);
  const works = useOperationsStore((state) => state.works);
  const syncRuns = useOperationsStore((state) => state.syncRuns);
  const backendDashboard = useOperationsStore((state) => state.dashboard);
  const initializeOperations = useOperationsStore((state) => state.initialize);
  const loadDashboard = useOperationsStore((state) => state.loadDashboard);
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const [platformId, setPlatformId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [contentKind, setContentKind] = useState<"ALL" | ContentKind>("ALL");

  useEffect(() => {
    void initializeAccounts();
    void initializeOperations();
  }, [initializeAccounts, initializeOperations]);

  useEffect(() => {
    void loadDashboard({
      range,
      platformId: platformId || null,
      accountId: accountId || null,
      contentKind: contentKind === "ALL" ? null : contentKind,
    });
  }, [accountId, contentKind, loadDashboard, platformId, range]);

  const localDashboard = useMemo(
    () =>
      computeDashboardView({
        works,
        tasks,
        accounts,
        syncRuns,
        filter: {
          range,
          platformId: platformId || null,
          accountId: accountId || null,
          contentKind: contentKind === "ALL" ? null : contentKind,
        },
      }),
    [accountId, accounts, contentKind, platformId, range, syncRuns, tasks, works],
  );
  const dashboard = backendDashboard ?? localDashboard;
  const issueAccounts = accounts.filter(
    (account) => account.status !== "ACTIVE" || account.enabled === false,
  );
  const visibleAccounts = accounts.filter(
    (account) => !platformId || account.platformId === platformId,
  );

  const metrics = [
    {
      label: "平台 / 账号",
      numericValue: null as number | null,
      value: `${dashboard.platformCount} / ${dashboard.accountCount}`,
      sub: "已连接渠道",
      icon: Globe2,
      valueClass: "text-ink",
      dotClass: "bg-accent",
    },
    {
      label: "近期发布",
      numericValue: dashboard.recentPublishCount,
      value: String(dashboard.recentPublishCount),
      sub: "当前统计周期",
      icon: TrendingUp,
      valueClass: "text-ink",
      dotClass: "bg-ok",
    },
    {
      label: "待处理任务",
      numericValue: dashboard.pendingTaskCount,
      value: String(dashboard.pendingTaskCount),
      sub: dashboard.pendingTaskCount > 0 ? "建议优先关注" : "全部就绪",
      icon: Clock3,
      valueClass: dashboard.pendingTaskCount > 0 ? "text-warn" : "text-ink",
      dotClass: dashboard.pendingTaskCount > 0 ? "bg-warn" : "bg-ink-faint",
    },
    {
      label: "同步异常",
      numericValue: dashboard.syncErrorCount,
      value: String(dashboard.syncErrorCount),
      sub: dashboard.syncErrorCount > 0 ? "需要排查原因" : "运行正常",
      icon: AlertCircle,
      valueClass: dashboard.syncErrorCount > 0 ? "text-err" : "text-ink",
      dotClass: dashboard.syncErrorCount > 0 ? "bg-err" : "bg-ink-faint",
    },
  ];

  const totalAttention = issueAccounts.length + dashboard.pendingTasks.length;
  const hasFilters = Boolean(platformId || accountId || contentKind !== "ALL" || range !== "7d");

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="运营总览"
        description="跨平台发布状态、风险队列与近期作品表现"
        actions={
          <span className="text-xs font-medium tabular-nums text-ink-muted">
            {dashboard.filter.from.slice(0, 10)} — {dashboard.filter.to.slice(0, 10)}
          </span>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px] space-y-8">
          {/* Open Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Select
                size="sm"
                aria-label="统计周期"
                value={range}
                onChange={(event) => setRange(event.target.value as AnalyticsRange)}
              >
                <option value="7d">近 7 天</option>
                <option value="30d">近 30 天</option>
                <option value="90d">近 90 天</option>
              </Select>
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

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setRange("7d");
                  setPlatformId("");
                  setAccountId("");
                  setContentKind("ALL");
                }}
                className="cursor-pointer text-xs font-medium text-ink-muted transition-colors hover:text-ink"
              >
                重置筛选
              </button>
            )}
          </div>

          {/* Seamless Hairline KPI Strip */}
          <StaggerGroup className="grid grid-cols-2 border-b border-line pb-7 lg:grid-cols-4 lg:divide-x lg:divide-line">
            {metrics.map((item, index) => {
              const Icon = item.icon;
              return (
                <StaggerItem
                  key={item.label}
                  className={`py-2 ${index === 0 ? "lg:pr-7" : "lg:px-7"} ${
                    index === 2 || index === 3
                      ? "mt-5 border-t border-line pt-5 lg:mt-0 lg:border-t-0 lg:pt-2"
                      : ""
                  } ${index === 1 || index === 3 ? "pl-5 lg:pl-7" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${item.dotClass}`}
                      />
                      {item.label}
                    </span>
                    <Icon size={14} strokeWidth={1.6} className="text-ink-faint" />
                  </div>
                  <div
                    className={`mt-3 text-[34px] leading-none font-semibold tracking-[-0.03em] tabular-nums ${item.valueClass}`}
                  >
                    {item.numericValue !== null ? (
                      <AnimatedCount value={item.numericValue} />
                    ) : (
                      item.value
                    )}
                  </div>
                  <div className="mt-2 text-xs text-ink-muted">{item.sub}</div>
                </StaggerItem>
              );
            })}
          </StaggerGroup>

          {/* Asymmetric Editorial Split */}
          <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_280px]">
            {/* Primary Column */}
            <div className="min-w-0 space-y-10">
              {/* Attention & Risk Queue */}
              <section aria-label="待处理与风险">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                      待处理与风险
                    </h2>
                    <span className="text-xs font-medium tabular-nums text-ink-muted">
                      {totalAttention} 项
                    </span>
                  </div>
                  {dashboard.pendingTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => navigate("/publishing")}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
                    >
                      前往发布中心
                      <ArrowRight size={12} />
                    </button>
                  )}
                </div>

                <div className="divide-y divide-line border-t border-line">
                  {issueAccounts.slice(0, 5).map((account) => (
                    <div
                      key={account.id}
                      className="flex flex-wrap items-center justify-between gap-4 border-l-2 border-warn bg-warn-container/25 px-4 py-3.5 transition-colors hover:bg-warn-container/40"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <PlatformLogo
                          platformId={account.platformId}
                          platformName={account.platformName}
                          size={22}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-ink">
                            {account.platformName} · {account.alias}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-ink-secondary">
                            {account.lastError ?? "账号需要重新授权或检查"}
                          </div>
                        </div>
                      </div>
                      <StatusText tone="warn" variant="plain">
                        {ACCOUNT_STATUS_LABEL[account.status] ?? account.status}
                      </StatusText>
                      <Button variant="ghost" size="sm" onClick={() => navigate("/platforms")}>
                        查看账号
                      </Button>
                    </div>
                  ))}

                  {dashboard.pendingTasks.slice(0, 6).map((task) => {
                    const meta = PUBLISH_STATUS_META[task.status];
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => navigate("/publishing")}
                        className="group flex w-full cursor-pointer items-center justify-between gap-4 px-2 py-3.5 text-left transition-colors hover:bg-hover/40"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <PlatformLogo
                            platformId={task.platformId}
                            platformName={task.platformName}
                            size={22}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-ink">
                              {task.title}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-ink-muted">
                              {task.platformName} · {task.accountAlias} ·{" "}
                              {contentKindText(task.contentKind)}
                            </div>
                          </div>
                        </div>
                        <StatusText
                          tone={task.paused ? "err" : TASK_TONE[task.status]}
                          variant="plain"
                        >
                          {meta.label}
                        </StatusText>
                        <ArrowRight
                          size={14}
                          className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        />
                      </button>
                    );
                  })}

                  {!issueAccounts.length && !dashboard.pendingTasks.length && (
                    <div className="py-6">
                      <StatusText tone="ok" variant="plain">
                        当前筛选范围内没有待处理任务或账号异常
                      </StatusText>
                    </div>
                  )}
                </div>
              </section>

              {/* Recent External Works Ledger */}
              <section aria-label="近期外部作品">
                <div className="mb-3 flex items-baseline justify-between gap-4">
                  <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                    近期外部作品
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate("/content")}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
                  >
                    查看全部
                    <ArrowRight size={12} />
                  </button>
                </div>

                {dashboard.recentWorks.length > 0 ? (
                  <div className="border-t border-line">
                    <div className="hidden grid-cols-[minmax(0,1fr)_96px_128px] items-center gap-4 border-b border-line/70 px-2 py-2 text-[11px] font-medium tracking-[0.04em] text-ink-muted sm:grid">
                      <span>作品与来源</span>
                      <span>状态</span>
                      <span className="text-right">主指标</span>
                    </div>
                    <div className="divide-y divide-line/80">
                      {dashboard.recentWorks.slice(0, 8).map((work) => {
                        const metric = primaryMetric(work);
                        return (
                          <button
                            key={work.id}
                            type="button"
                            onClick={() => navigate("/content")}
                            className="group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-2 py-3.5 text-left transition-colors hover:bg-hover/40 sm:grid-cols-[minmax(0,1fr)_96px_128px]"
                          >
                            <div className="flex min-w-0 items-center gap-3.5">
                              <PlatformLogo
                                platformId={work.platformId}
                                platformName={work.platformName}
                                size={22}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium text-ink">
                                  {work.title}
                                </div>
                                <div className="mt-0.5 truncate text-xs text-ink-muted">
                                  {work.platformName} · {work.accountAlias} ·{" "}
                                  {contentKindText(work.contentKind)}
                                </div>
                              </div>
                            </div>
                            <div className="hidden text-xs text-ink-secondary sm:block">
                              {workStatusLabel(work)}
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-sm font-semibold tabular-nums text-ink">
                                {metric
                                  ? `${formatMetricNumber(metric.value)} ${metric.unit}`
                                  : "未知"}
                              </div>
                              <div className="mt-0.5 text-xs text-ink-muted">
                                {metric?.metricName ?? "无采样"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-start gap-3 border-t border-line py-8">
                    <div className="flex items-center gap-2.5 text-ink-muted">
                      <Images size={18} strokeWidth={1.6} aria-hidden="true" />
                      <p className="text-sm font-medium text-ink">当前筛选范围内暂无外部作品</p>
                    </div>
                    <p className="text-xs text-ink-muted">
                      可以放宽时间范围或前往内容中心同步最新作品
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setRange("90d");
                        setPlatformId("");
                        setAccountId("");
                        setContentKind("ALL");
                      }}
                    >
                      查看近 90 天全部作品
                    </Button>
                  </div>
                )}
              </section>
            </div>

            {/* Quiet Editorial Right Rail */}
            <aside className="min-w-0 xl:border-l xl:border-line xl:pl-8">
              <div className="space-y-8">
                <section aria-label="快捷入口">
                  <h2 className="mb-3 text-[12px] font-semibold tracking-[0.06em] text-ink-muted">
                    快捷入口
                  </h2>
                  <div className="divide-y divide-line border-t border-b border-line">
                    {[
                      {
                        label: "内容工作室",
                        desc: "撰写主稿与多平台派生",
                        path: "/studio",
                        icon: BookOpen,
                      },
                      {
                        label: "发布中心",
                        desc: "查看定时与人工发布任务",
                        path: "/publishing",
                        icon: Send,
                      },
                      {
                        label: "平台账号",
                        desc: "管理会话授权与检测",
                        path: "/platforms",
                        icon: Users,
                      },
                    ].map(({ label, desc, path, icon: Icon }) => (
                      <button
                        key={path}
                        type="button"
                        onClick={() => navigate(path)}
                        className="group flex w-full cursor-pointer items-center gap-3 py-3.5 text-left transition-colors"
                      >
                        <Icon
                          size={16}
                          strokeWidth={1.7}
                          className="shrink-0 text-ink-muted transition-colors group-hover:text-accent"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-ink transition-colors group-hover:text-accent-deep">
                            {label}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ink-muted">
                            {desc}
                          </span>
                        </span>
                        <ArrowRight
                          size={14}
                          className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        />
                      </button>
                    ))}
                  </div>
                </section>

                <section aria-label="当前窗口摘要" className="space-y-2.5 text-xs">
                  <h2 className="text-[12px] font-semibold tracking-[0.06em] text-ink-muted">
                    当前窗口
                  </h2>
                  <dl className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-muted">异常账号</dt>
                      <dd
                        className={`font-medium tabular-nums ${
                          issueAccounts.length > 0 ? "text-warn" : "text-ink-secondary"
                        }`}
                      >
                        {issueAccounts.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-muted">统计作品</dt>
                      <dd className="font-medium tabular-nums text-ink-secondary">
                        {dashboard.recentWorks.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-muted">同步记录</dt>
                      <dd className="font-medium tabular-nums text-ink-secondary">
                        {syncRuns.length}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </main>
  );
}
