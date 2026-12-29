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
import { PlatformLogo } from "../../features/platform/PlatformLogo";
import { Select } from "../../components/Select";
import { StatusText, type StatusTone } from "../../components/StatusText";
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
      cardClass: "bg-surface shadow-elevation-1 border border-border",
      badgeClass: "bg-secondary-container text-accent-deep",
      valueClass: "text-ink",
    },
    {
      label: "近期发布",
      numericValue: dashboard.recentPublishCount,
      value: String(dashboard.recentPublishCount),
      sub: "当前统计周期",
      icon: TrendingUp,
      cardClass: "bg-surface shadow-elevation-1 border border-border",
      badgeClass: "bg-tertiary-container text-on-tertiary-container",
      valueClass: "text-ink",
    },
    {
      label: "待处理任务",
      numericValue: dashboard.pendingTaskCount,
      value: String(dashboard.pendingTaskCount),
      sub: dashboard.pendingTaskCount > 0 ? "建议优先关注" : "全部就绪",
      icon: Clock3,
      cardClass:
        dashboard.pendingTaskCount > 0
          ? "bg-surface shadow-elevation-1 border border-warn/25"
          : "bg-surface shadow-elevation-1 border border-border",
      badgeClass:
        dashboard.pendingTaskCount > 0
          ? "bg-warn-container text-warn"
          : "bg-tertiary-container text-on-tertiary-container",
      valueClass: dashboard.pendingTaskCount > 0 ? "text-warn" : "text-ink",
    },
    {
      label: "同步异常",
      numericValue: dashboard.syncErrorCount,
      value: String(dashboard.syncErrorCount),
      sub: dashboard.syncErrorCount > 0 ? "需要排查原因" : "运行正常",
      icon: AlertCircle,
      cardClass:
        dashboard.syncErrorCount > 0
          ? "bg-surface shadow-elevation-1 border border-err/25"
          : "bg-surface shadow-elevation-1 border border-border",
      badgeClass:
        dashboard.syncErrorCount > 0
          ? "bg-err-container text-err"
          : "bg-tertiary-container text-on-tertiary-container",
      valueClass: dashboard.syncErrorCount > 0 ? "text-err" : "text-ink",
    },
  ];

  const totalAttention = issueAccounts.length + dashboard.pendingTasks.length;

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="运营总览"
        actions={
          <span className="rounded-full bg-surface-high/80 px-3 py-1 text-xs font-medium tabular-nums text-ink-secondary">
            {dashboard.filter.from.slice(0, 10)} — {dashboard.filter.to.slice(0, 10)}
          </span>
        }
      />

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-7 pt-1 pb-6">
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="sm"
            value={range}
            onChange={(event) => setRange(event.target.value as AnalyticsRange)}
          >
            <option value="7d">近 7 天</option>
            <option value="30d">近 30 天</option>
            <option value="90d">近 90 天</option>
          </Select>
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

        {/* Animated Expressive KPI Metric Cards */}
        <StaggerGroup className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {metrics.map((item) => {
            const Icon = item.icon;
            return (
              <StaggerItem key={item.label}>
                <div
                  className={`flex h-full flex-col justify-between gap-2 rounded-panel px-4.5 py-3.5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-elevation-2 ${item.cardClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-secondary">{item.label}</span>
                    <span
                      aria-hidden="true"
                      className={`grid h-8.5 w-8.5 shrink-0 place-items-center rounded-sm ${item.badgeClass}`}
                    >
                      <Icon size={16} strokeWidth={1.8} />
                    </span>
                  </div>
                  <div>
                    <div
                      className={`text-[30px] leading-tight font-semibold tracking-[-0.025em] tabular-nums ${item.valueClass}`}
                    >
                      {item.numericValue !== null ? (
                        <AnimatedCount value={item.numericValue} />
                      ) : (
                        item.value
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">{item.sub}</div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGroup>

        {/* Attention & Risk Queue */}
        <section aria-label="待处理与风险" className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h2 className="text-md font-semibold text-ink">待处理与风险</h2>
              {totalAttention > 0 && (
                <span className="rounded-full bg-secondary-container px-2 py-0.5 text-xs font-medium tabular-nums text-on-secondary-container">
                  {totalAttention}
                </span>
              )}
            </div>
          </div>

          <div className="panel divide-y divide-line/60">
            {issueAccounts.slice(0, 5).map((account) => (
              <div
                key={account.id}
                className="account-warning flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-sm bg-surface shadow-elevation-1">
                    <PlatformLogo platformName={account.platformName} size={24} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-ink">
                      {account.platformName} · {account.alias}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-ink-secondary">
                      {account.lastError ?? "账号需要重新授权或检查"}
                    </div>
                  </div>
                </div>
                <StatusText tone="warn">
                  {ACCOUNT_STATUS_LABEL[account.status] ?? account.status}
                </StatusText>
                <Button variant="tonal" size="sm" onClick={() => navigate("/platforms")}>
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
                  className="group flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-soft"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-sm bg-surface-soft">
                      <PlatformLogo platformName={task.platformName} size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{task.title}</div>
                      <div className="mt-0.5 truncate text-xs text-ink-muted">
                        {task.platformName} · {task.accountAlias} ·{" "}
                        {contentKindText(task.contentKind)}
                      </div>
                    </div>
                  </div>
                  <StatusText tone={task.paused ? "err" : TASK_TONE[task.status]}>
                    {meta.label}
                  </StatusText>
                  <ArrowRight
                    size={15}
                    className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink-secondary"
                  />
                </button>
              );
            })}

            {!issueAccounts.length && !dashboard.pendingTasks.length && (
              <div className="px-5 py-5">
                <StatusText tone="ok">当前筛选范围内没有待处理任务或账号异常</StatusText>
              </div>
            )}
          </div>
        </section>

        {/* Bottom Split: Recent Works & Quick Actions */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(260px,1fr)]">
          <section className="panel min-w-0 p-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-md font-semibold text-ink">近期外部作品</h2>
              <Button variant="ghost" size="sm" onClick={() => navigate("/content")}>
                查看全部
                <ArrowRight size={13} />
              </Button>
            </div>

            <div className="divide-y divide-line/60">
              {dashboard.recentWorks.slice(0, 8).map((work) => {
                const metric = primaryMetric(work);
                return (
                  <button
                    key={work.id}
                    type="button"
                    onClick={() => navigate("/content")}
                    className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-sm px-2.5 py-3 text-left transition-colors hover:bg-surface-soft"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <PlatformLogo platformName={work.platformName} size={22} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-ink">{work.title}</div>
                        <div className="mt-0.5 truncate text-xs text-ink-muted">
                          {work.platformName} · {work.accountAlias} ·{" "}
                          {contentKindText(work.contentKind)} · {workStatusLabel(work)}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-semibold tabular-nums text-ink">
                        {metric ? `${formatMetricNumber(metric.value)} ${metric.unit}` : "未知"}
                      </div>
                      <div className="mt-0.5 text-xs text-ink-muted">
                        {metric?.metricName ?? "无采样"}
                      </div>
                    </div>
                  </button>
                );
              })}

              {!dashboard.recentWorks.length && (
                <div className="flex flex-col items-center justify-center gap-3 rounded-md bg-surface-soft/75 px-6 py-10 text-center">
                  <div className="m3-icon-badge h-12 w-12 rounded-md">
                    <Images size={22} strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-ink">当前筛选范围内暂无外部作品</p>
                    <p className="text-xs text-ink-muted">可以放宽时间范围或前往内容中心同步作品</p>
                  </div>
                  <Button
                    variant="tonal"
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
            </div>
          </section>

          <section className="panel self-start p-5">
            <h2 className="mb-3 text-md font-semibold text-ink">快捷操作</h2>
            <div className="space-y-2">
              {[
                {
                  label: "内容工作室",
                  desc: "撰写主稿与多平台派生",
                  path: "/studio",
                  icon: BookOpen,
                  tint: "bg-secondary-container text-accent-deep",
                },
                {
                  label: "发布中心",
                  desc: "查看定时与人工发布任务",
                  path: "/publishing",
                  icon: Send,
                  tint: "bg-tertiary-container text-on-tertiary-container",
                },
                {
                  label: "平台账号",
                  desc: "管理会话授权与检测",
                  path: "/platforms",
                  icon: Users,
                  tint: "bg-tertiary-container text-on-tertiary-container",
                },
              ].map(({ label, desc, path, icon: Icon, tint }) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => navigate(path)}
                  className="group flex w-full cursor-pointer items-center gap-3.5 rounded-md bg-surface-soft p-3 text-left transition-colors hover:bg-surface-high"
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-sm ${tint}`}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{label}</span>
                    <span className="block truncate text-xs text-ink-muted">{desc}</span>
                  </span>
                  <ArrowRight
                    size={15}
                    className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  />
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
