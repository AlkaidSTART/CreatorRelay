import { BookOpen, Send, Users, Images } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components/Button";
import { ArrowRight } from "../../components/Icons";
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
      value: `${dashboard.platformCount} / ${dashboard.accountCount}`,
      valueClass: "text-ink",
    },
    {
      label: "近期发布",
      value: String(dashboard.recentPublishCount),
      valueClass: "text-ink",
    },
    {
      label: "待处理任务",
      value: String(dashboard.pendingTaskCount),
      valueClass: dashboard.pendingTaskCount > 0 ? "text-warn" : "text-ink",
    },
    {
      label: "同步异常",
      value: String(dashboard.syncErrorCount),
      valueClass: dashboard.syncErrorCount > 0 ? "text-err" : "text-ink",
    },
  ];

  return (
    <main className="flex h-full min-w-0 flex-col bg-canvas">
      <PageHeader title="运营总览" />

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6">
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
          <span className="ml-auto text-xs text-ink-muted">
            {dashboard.filter.from.slice(0, 10)} — {dashboard.filter.to.slice(0, 10)}
          </span>
        </div>

        {/* Single-row KPI Numbers */}
        <section className="grid grid-cols-2 panel gap-y-4 py-4 lg:grid-cols-4">
          {metrics.map((item) => (
            <div key={item.label} className="px-5 even:border-l border-line lg:not-first:border-l">
              <div className="text-xs text-ink-muted">{item.label}</div>
              <div className={`mt-1 text-[24px] font-semibold tabular-nums ${item.valueClass}`}>
                {item.value}
              </div>
            </div>
          ))}
        </section>

        <section aria-label="待处理与风险">
          <div className="panel divide-y divide-line">
            {issueAccounts.slice(0, 5).map((account) => (
              <div
                key={account.id}
                className="account-warning flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <PlatformLogo platformName={account.platformName} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">
                      {account.platformName} · {account.alias}
                    </div>
                    <div className="mt-1 truncate text-xs text-ink-muted">
                      {account.lastError ?? "账号需要重新授权或检查"}
                    </div>
                  </div>
                </div>
                <StatusText tone="warn">
                  {ACCOUNT_STATUS_LABEL[account.status] ?? account.status}
                </StatusText>
                <Button variant="secondary" size="sm" onClick={() => navigate("/platforms")}>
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
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-3 text-left transition-colors hover:bg-hover/40"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <PlatformLogo platformName={task.platformName} size={20} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{task.title}</div>
                      <div className="mt-1 truncate text-xs text-ink-muted">
                        {task.platformName} · {task.accountAlias} ·{" "}
                        {contentKindText(task.contentKind)}
                      </div>
                    </div>
                  </div>
                  <StatusText tone={task.paused ? "err" : TASK_TONE[task.status]}>
                    {meta.label}
                  </StatusText>
                  <ArrowRight size={14} className="shrink-0 text-ink-muted" />
                </button>
              );
            })}

            {!issueAccounts.length && !dashboard.pendingTasks.length && (
              <div className="px-3 py-4">
                <StatusText tone="ok">当前筛选范围内没有待处理任务或账号异常</StatusText>
              </div>
            )}
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(240px,1fr)]">
          <section className="panel min-w-0 space-y-3 p-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-md font-medium text-ink">近期外部作品</h2>
              <button
                type="button"
                className="cursor-pointer text-xs font-medium text-accent hover:text-accent-hover"
                onClick={() => navigate("/content")}
              >
                查看全部
              </button>
            </div>

            <div className="divide-y divide-line border-t border-line">
              {dashboard.recentWorks.slice(0, 8).map((work) => {
                const metric = primaryMetric(work);
                return (
                  <button
                    key={work.id}
                    type="button"
                    onClick={() => navigate("/content")}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-3 text-left transition-colors hover:bg-hover/40"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <PlatformLogo platformName={work.platformName} size={20} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-ink">{work.title}</div>
                        <div className="mt-1 truncate text-xs text-ink-muted">
                          {work.platformName} · {work.accountAlias} ·{" "}
                          {contentKindText(work.contentKind)} · {workStatusLabel(work)}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-medium tabular-nums text-ink">
                        {metric ? `${formatMetricNumber(metric.value)} ${metric.unit}` : "未知"}
                      </div>
                      <div className="mt-1 text-xs text-ink-muted">
                        {metric?.metricName ?? "无采样"}
                      </div>
                    </div>
                  </button>
                );
              })}

              {!dashboard.recentWorks.length && (
                <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-ink-muted">
                  <Images size={42} strokeWidth={1.2} aria-hidden="true" />
                  当前筛选范围内暂无外部作品。
                  <button
                    type="button"
                    className="cursor-pointer font-medium text-accent hover:underline"
                    onClick={() => {
                      setRange("90d");
                      setPlatformId("");
                      setAccountId("");
                      setContentKind("ALL");
                    }}
                  >
                    查看近 90 天全部作品
                  </button>
                </div>
              )}
            </div>
          </section>
          <section className="panel self-start p-5">
            <h2 className="pb-3 text-md font-semibold">快捷操作</h2>
            {[
              { label: "内容工作室", path: "/studio", icon: BookOpen },
              { label: "发布中心", path: "/publishing", icon: Send },
              { label: "平台账号", path: "/platforms", icon: Users },
            ].map(({ label, path, icon: Icon }) => (
              <button
                key={path}
                type="button"
                onClick={() => navigate(path)}
                className="flex w-full cursor-pointer items-center gap-3 border-t border-line px-2 py-4 text-sm hover:bg-hover"
              >
                <Icon size={18} className="text-ink-muted" />
                {label}
                <ArrowRight size={15} className="ml-auto text-ink-muted" />
              </button>
            ))}
          </section>
        </div>
      </div>
    </main>
  );
}
