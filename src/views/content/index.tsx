import { WorkspaceDialog } from "@/components/WorkspaceDialog";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "@/components/Button";
import { ExternalLink, RefreshCw, Search, X } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";
import { SopGuideBar } from "@/components/SopGuideBar";
import { PlatformLogo } from "@/features/platform/PlatformLogo";
import { Select } from "@/components/Select";
import { StatusText } from "@/components/StatusText";
import { TextInput } from "@/components/TextInput";
import { useOperationsStore, usePlatformStore, usePluginStore, useUiStore } from "@/stores";

import type { ContentKind } from "@/types/content";
import type { SyncRunResult } from "@/types/operations";
import {
  contentKindText,
  filterExternalWorks,
  formatMetricNumber,
  primaryMetric,
  workStatusLabel,
} from "@/utils/operations";

const KIND_OPTIONS: Array<{ value: "ALL" | ContentKind | "unknown"; label: string }> = [
  { value: "ALL", label: "全部形态" },
  { value: "video", label: "视频" },
  { value: "imageText", label: "图文" },
  { value: "imageArticle", label: "图文文章" },
  { value: "article", label: "纯文章" },
  { value: "unknown", label: "未知形态" },
];

const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "有效",
  AUTHENTICATING: "验证中",
  EXPIRED: "已过期",
  NEEDS_REAUTH: "需重新授权",
  UNAUTHORIZED: "未登录",
  ERROR: "校验失败",
  DISABLED: "已禁用",
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("zh-CN");
}

export function ContentPage() {
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);
  const accounts = usePlatformStore((state) => state.accounts);
  const initializeAccounts = usePlatformStore((state) => state.initialize);
  const plugins = usePluginStore((state) => state.plugins);
  const initializePlugins = usePluginStore((state) => state.initialize);
  const works = useOperationsStore((state) => state.works);
  const initializeOperations = useOperationsStore((state) => state.initialize);
  const loadWorks = useOperationsStore((state) => state.loadWorks);
  const syncWorks = useOperationsStore((state) => state.syncWorks);
  const selectedWork = useOperationsStore((state) => state.selectedWork);
  const selectWork = useOperationsStore((state) => state.selectWork);
  const [keyword, setKeyword] = useState("");
  const [platformId, setPlatformId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [contentKind, setContentKind] = useState<"ALL" | ContentKind | "unknown">("ALL");
  const [status, setStatus] = useState<"ALL" | "published" | "manual" | "synced">("ALL");
  const [range, setRange] = useState<"ALL" | "7d" | "30d" | "90d">("ALL");
  const [syncAccountId, setSyncAccountId] = useState("");
  const [syncAdapterId, setSyncAdapterId] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<SyncRunResult | null>(null);

  useEffect(() => {
    void initializeAccounts();
    void initializePlugins();
    void initializeOperations();
  }, [initializeAccounts, initializeOperations, initializePlugins]);

  useEffect(() => {
    if (!syncAccountId && accounts[0]) setSyncAccountId(accounts[0].id);
  }, [accounts, syncAccountId]);

  const enabledAdapters = useMemo(
    () =>
      plugins.filter(
        (plugin) =>
          plugin.status === "ENABLED" &&
          plugin.capabilities.some((capability) => capability.effectiveRead === "supported"),
      ),
    [plugins],
  );

  useEffect(() => {
    if (!enabledAdapters.some((item) => item.id === syncAdapterId)) {
      setSyncAdapterId(enabledAdapters[0]?.id ?? "");
    }
  }, [enabledAdapters, syncAdapterId]);

  const filtered = useMemo(
    () =>
      filterExternalWorks(works, {
        keyword,
        platformId: platformId || undefined,
        accountId: accountId || undefined,
        contentKind,
        status,
        range,
      }),
    [accountId, contentKind, keyword, platformId, range, status, works],
  );

  const visibleAccounts = accounts.filter(
    (account) => !platformId || account.platformId === platformId,
  );

  async function handleSync() {
    const account = accounts.find((item) => item.id === syncAccountId);
    const adapter = enabledAdapters.find((item) => item.id === syncAdapterId);
    if (!account || !adapter) {
      showToast("请选择有效平台账号和已启用且可读取作品的适配器");
      return;
    }
    setSyncing(true);
    try {
      const result = await syncWorks({
        accountId: account.id,
        platformId: account.platformId,
        platformName: account.platformName,
        accountAlias: account.alias,
        adapterId: adapter.id,
        asOf: null,
      });
      if (result) {
        setLastSync(result);
        showToast(result.accountInvalid ? "账号已失效，请重新授权后恢复任务" : result.message);
        if (result.accountInvalid) await initializeAccounts(true);
        await initializeOperations(true);
      }
    } finally {
      setSyncing(false);
    }
  }

  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="内容中心"
        description="检索跨平台外部作品，查看原始指标快照与同步记录"
        actions={
          <Button variant="secondary" size="sm" onClick={() => void loadWorks()}>
            <RefreshCw size={13} />
            刷新
          </Button>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px] space-y-7">
          <SopGuideBar
            currentStep={4}
            completedSteps={works.length > 0 ? [1, 2, 3, 4] : [1, 2, 3]}
            hint={
              works.length > 0
                ? `已记录 ${works.length} 条外部作品。若刚在平台提交完作品，可选择账号并点「同步作品与指标」（「刷新」只重载本地记录），随后进入数据分析复盘。`
                : "第 4 步：发布并回传结果后，在此选择账号与读取适配器，点击「同步作品与指标」拉取线上作品与数据。"
            }
            action={{
              label: "前往数据分析",
              onClick: () => navigate("/analytics"),
              variant: works.length > 0 ? "primary" : "secondary",
            }}
          />

          {/* Open Inline Sync Bar */}
          <section className="space-y-3 border-b border-line pb-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[13px] font-semibold tracking-[0.04em] text-ink-muted">
                  作品同步
                </h2>
                <span className="text-xs text-ink-muted">从已连接平台拉取最新作品与指标快照</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  size="sm"
                  value={syncAccountId}
                  onChange={(event) => setSyncAccountId(event.target.value)}
                  aria-label="选择同步账号"
                  className="min-w-44"
                >
                  <option value="">选择平台账号</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.platformName} · {account.alias} ·{" "}
                      {ACCOUNT_STATUS_LABEL[account.status] ?? account.status}
                    </option>
                  ))}
                </Select>
                <Select
                  size="sm"
                  value={syncAdapterId}
                  onChange={(event) => setSyncAdapterId(event.target.value)}
                  aria-label="选择读取适配器"
                  className="min-w-48"
                >
                  <option value="">选择读取适配器</option>
                  {enabledAdapters.map((adapter) => (
                    <option key={adapter.id} value={adapter.id}>
                      {adapter.name}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={syncing || !syncAccountId || !syncAdapterId}
                  onClick={() => void handleSync()}
                >
                  <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
                  {syncing ? "同步中" : "同步作品与指标"}
                </Button>
                {enabledAdapters.length === 0 && (
                  <span className="text-xs text-muted-foreground">
                    暂无可用读取适配器。请在桌面端「适配器与插件」检查读取能力和启用状态。
                  </span>
                )}
              </div>
            </div>

            {lastSync && (
              <StatusText tone={lastSync.status === "SUCCESS" ? "ok" : "warn"} variant="plain">
                {lastSync.status} · {lastSync.message}
                {lastSync.errors.length > 0 ? ` · ${lastSync.errors.join("；")}` : ""}
              </StatusText>
            )}
          </section>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex w-full max-w-xs items-center">
              <Search size={14} className="pointer-events-none absolute left-3 text-ink-muted" />
              <TextInput
                size="sm"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="按标题、平台、账号或 ID 检索"
                aria-label="检索跨平台作品"
                className="w-full rounded-full bg-surface pl-9"
              />
            </div>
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
              {KIND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select
              size="sm"
              aria-label="筛选作品状态"
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              <option value="ALL">全部状态</option>
              <option value="published">已发布</option>
              <option value="manual">人工发布</option>
              <option value="synced">已同步</option>
            </Select>
            <Select
              size="sm"
              aria-label="筛选时间范围"
              value={range}
              onChange={(event) => setRange(event.target.value as typeof range)}
            >
              <option value="ALL">全部时间</option>
              <option value="7d">近 7 天</option>
              <option value="30d">近 30 天</option>
              <option value="90d">近 90 天</option>
            </Select>
            <span className="ml-auto text-xs tabular-nums text-ink-muted">
              {filtered.length} 条记录
            </span>
          </div>

          {/* Open Works Ledger */}
          <section>
            {filtered.length > 0 ? (
              <div className="border-t border-line">
                <div className="hidden grid-cols-[minmax(220px,2fr)_minmax(180px,1.2fr)_minmax(140px,1fr)] gap-4 border-b border-line/70 px-2 py-2.5 text-[11px] font-medium tracking-[0.04em] text-ink-muted md:grid">
                  <span>作品</span>
                  <span>平台 · 账号 · 形态</span>
                  <span className="text-right">主指标</span>
                </div>

                <div className="divide-y divide-line">
                  {filtered.map((item) => {
                    const metric = primaryMetric(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectWork(item)}
                        className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-2 py-4 text-left transition-colors hover:bg-hover/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent md:grid-cols-[minmax(220px,2fr)_minmax(180px,1.2fr)_minmax(140px,1fr)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-ink">{item.title}</div>
                          <div className="mt-1 truncate text-xs text-ink-muted">
                            {item.externalId} · {formatDate(item.publishedAt)} ·{" "}
                            {workStatusLabel(item)}
                          </div>
                        </div>

                        <div className="hidden min-w-0 md:block">
                          <div className="flex items-center gap-2 text-sm text-ink-secondary">
                            <PlatformLogo
                              platformId={item.platformId}
                              platformName={item.platformName}
                              size={18}
                            />
                            <span className="truncate">
                              {item.platformName} · {contentKindText(item.contentKind)}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-xs text-ink-muted">
                            {item.accountAlias}
                            {item.contentKind === "unknown" ? ` · ${item.originalContentType}` : ""}
                          </div>
                        </div>

                        <div className="text-right">
                          {metric ? (
                            <>
                              <div className="text-sm font-semibold tabular-nums text-ink">
                                {formatMetricNumber(metric.value)} {metric.unit}
                              </div>
                              <div className="mt-1 text-xs text-ink-muted">
                                {metric.metricName} · {formatDate(metric.capturedAt)}
                              </div>
                            </>
                          ) : (
                            <span className="text-xs text-ink-muted">暂无指标</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="border-t border-line py-10 text-sm text-ink-muted">
                当前筛选条件下没有作品，请先同步账号作品或调整筛选条件。
              </div>
            )}
          </section>
        </div>
      </div>

      {selectedWork && (
        <WorkspaceDialog label="作品详情" onDismiss={() => selectWork(null)}>
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-md font-medium text-ink">{selectedWork.title}</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  {selectedWork.platformName} · {selectedWork.accountAlias}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭详情"
                className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-muted hover:bg-hover hover:text-ink"
                onClick={() => selectWork(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 divide-y divide-line border-y border-line text-sm">
              <div className="flex items-center justify-between gap-4 py-2">
                <span className="text-ink-muted">外部作品 ID</span>
                <span className="truncate text-ink">{selectedWork.externalId}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <span className="text-ink-muted">来源</span>
                <span className="text-ink">{selectedWork.source}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <span className="text-ink-muted">映射形态</span>
                <span className="text-ink">{contentKindText(selectedWork.contentKind)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <span className="text-ink-muted">平台原始类型</span>
                <span className="text-ink">{selectedWork.originalContentType}</span>
              </div>
            </div>

            {selectedWork.url && (
              <div className="mt-4">
                <Button
                  variant="secondary"
                  size="md"
                  className="w-full"
                  onClick={() =>
                    void invoke("browser_link", {
                      platformId: selectedWork.platformId,
                      accountId: selectedWork.accountId,
                      url: selectedWork.url,
                    }).catch((e) => showToast(String(e)))
                  }
                >
                  <ExternalLink size={14} />
                  打开外部作品
                </Button>
              </div>
            )}

            <h3 className="mt-6 text-md font-medium text-ink">平台原始指标快照</h3>
            <div className="mt-3 divide-y divide-line border-y border-line">
              {selectedWork.metrics.map((metric) => (
                <div key={metric.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">{metric.metricName}</div>
                      <p className="mt-1 text-xs text-ink-muted">
                        {metric.metricDefinition || "平台未提供指标定义"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-ink">
                      {formatMetricNumber(metric.value)} {metric.unit}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                    <span>采集 {new Date(metric.capturedAt).toLocaleString("zh-CN")}</span>
                    <span>来源 {metric.source}</span>
                    <span>{metric.comparable ? "可跨平台比较" : "不可跨平台聚合"}</span>
                  </div>
                </div>
              ))}
              {!selectedWork.metrics.length && (
                <p className="py-4 text-xs text-ink-muted">暂无指标采样</p>
              )}
            </div>
          </div>
        </WorkspaceDialog>
      )}
    </main>
  );
}
