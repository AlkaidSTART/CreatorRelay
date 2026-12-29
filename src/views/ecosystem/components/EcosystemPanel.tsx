import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useMemo, useState } from "react";
import { useEcosystemStore, useUiStore } from "../../../stores";
import type { PlatformAdmission } from "../../../types/ecosystem";
import type { CapabilityLevel } from "../../../types/plugin";
import { Button } from "../../../components/Button";
import { ExternalLink, RefreshCw } from "../../../components/Icons";
import { PlatformLogo } from "../../../features/platform/PlatformLogo";
import { StatusText, type StatusTone } from "../../../components/StatusText";
import { TextInput } from "../../../components/TextInput";

const LEVEL_META: Record<CapabilityLevel, { label: string; tone: StatusTone }> = {
  supported: { label: "已验证", tone: "ok" },
  restricted: { label: "受限", tone: "warn" },
  experimental: { label: "实验", tone: "warn" },
  unsupported: { label: "不支持", tone: "muted" },
  unavailable: { label: "不可用", tone: "err" },
};

const EVIDENCE_LABEL: Record<string, string> = {
  runtime_verified: "运行验证",
  official_docs_only: "官方文档",
  official_scope: "官方范围",
  not_verified: "未运行验证",
};

const RAW_LABEL: Record<string, string> = {
  ACTIVE: "有效",
  AUTHENTICATING: "验证中",
  EXPIRED: "已过期",
  NEEDS_REAUTH: "需重新授权",
  UNAUTHORIZED: "未登录",
  ERROR: "校验失败",
  DISABLED: "已禁用",
  evaluation_only: "准入评估",
  manual_only: "仅人工发布",
  bundled_official_only: "仅随应用分发的官方适配器",
};

function readableLabel(value: string) {
  return RAW_LABEL[value] ?? value;
}

function SourceLinks({ admission }: { admission: PlatformAdmission }) {
  const showToast = useUiStore((state) => state.showToast);
  async function open(sourceUrl: string) {
    try {
      if (isTauri()) await openUrl(sourceUrl);
      else window.open(sourceUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      showToast(`无法打开官方来源：${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {admission.officialSources.map((source) => (
        <Button
          key={`${admission.platformId}-${source.url}`}
          variant="ghost"
          size="sm"
          className="border border-line"
          onClick={() => void open(source.url)}
          title={`${source.result} · ${source.checkedAt}`}
        >
          <ExternalLink size={12} />
          <span className="max-w-[200px] truncate">{source.title}</span>
          <span className="text-ink-muted">{source.httpStatus ?? "未验证"}</span>
        </Button>
      ))}
    </div>
  );
}

export function EcosystemPanel() {
  const overview = useEcosystemStore((state) => state.overview);
  const loading = useEcosystemStore((state) => state.loading);
  const error = useEcosystemStore((state) => state.error);
  const initialized = useEcosystemStore((state) => state.initialized);
  const initialize = useEcosystemStore((state) => state.initialize);
  const refresh = useEcosystemStore((state) => state.refresh);
  const showToast = useUiStore((state) => state.showToast);
  const [query, setQuery] = useState("");
  const [expandedPlatformId, setExpandedPlatformId] = useState<string | null>(null);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const filteredAdmissions = useMemo(() => {
    if (!overview) return [];
    const keyword = query.trim().toLocaleLowerCase();
    if (!keyword) return overview.admissions.platforms;
    return overview.admissions.platforms.filter((platform) =>
      `${platform.platformName} ${platform.platformId} ${platform.admissionStatus}`
        .toLocaleLowerCase()
        .includes(keyword),
    );
  }, [overview, query]);

  async function handleRefresh() {
    await refresh();
    showToast("生态准入与兼容性状态已刷新");
  }

  if (!initialized && loading) {
    return <div className="py-8 text-sm text-ink-muted">正在读取平台准入与兼容性记录...</div>;
  }

  if (error || !overview) {
    return (
      <div className="space-y-3 py-4">
        <StatusText tone="err">生态状态读取失败：{error || "没有可用数据"}</StatusText>
        <div>
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
            重试
          </Button>
        </div>
      </div>
    );
  }

  const market = overview.marketplace;
  const passedRequired = market.gates.filter((gate) => gate.required && gate.passed).length;
  const requiredGates = market.gates.filter((gate) => gate.required).length;
  const passedChecks = overview.compatibility.checks.filter((check) => check.passed).length;

  return (
    <div className="space-y-10">
      {/* Seamless Hairline Summary Strip */}
      <section className="grid grid-cols-1 border-y border-line py-5 sm:grid-cols-3 sm:divide-x sm:divide-line">
        <div className="py-1 sm:pr-7">
          <div className="text-xs font-medium text-ink-muted">平台准入</div>
          <div className="mt-2 text-[30px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-ink">
            {overview.admissions.platforms.length}
          </div>
          <div className="mt-1.5 text-xs text-ink-muted">已登记平台数</div>
        </div>
        <div className="mt-4 border-t border-line pt-4 sm:mt-0 sm:border-t-0 sm:px-7 sm:py-1">
          <div className="text-xs font-medium text-ink-muted">兼容性回归</div>
          <div className="mt-2 text-[30px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-ink">
            {passedChecks} / {overview.compatibility.checks.length}
          </div>
          <div className="mt-1.5 text-xs text-ink-muted">
            合约 v{overview.compatibility.contractVersion} · {overview.compatibility.adapterCount}{" "}
            个官方适配器
          </div>
        </div>
        <div className="mt-4 border-t border-line pt-4 sm:mt-0 sm:border-t-0 sm:py-1 sm:pl-7">
          <div className="text-xs font-medium text-ink-muted">第三方插件市场</div>
          <div className="mt-2 text-[30px] leading-none font-semibold tracking-[-0.025em] text-ink">
            关闭
          </div>
          <div className="mt-1.5 text-xs text-ink-muted">
            {passedRequired}/{requiredGates} 项必需门禁通过
          </div>
        </div>
      </section>

      {/* Platform x ContentKind Admission Matrix */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">平台准入矩阵</h2>
            <span className="text-xs font-medium tabular-nums text-ink-muted">
              {filteredAdmissions.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <TextInput
              size="sm"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="筛选平台"
              className="w-44 rounded-full bg-surface"
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => void handleRefresh()}
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              刷新
            </Button>
          </div>
        </div>

        <div className="divide-y divide-line border-t border-b border-line">
          {filteredAdmissions.map((admission) => {
            const expanded = expandedPlatformId === admission.platformId;
            return (
              <div key={admission.platformId} className="px-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex min-w-[200px] items-center gap-3.5">
                    <PlatformLogo
                      platformId={admission.platformId}
                      platformName={admission.platformName}
                      size={22}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">{admission.platformName}</div>
                      <div className="text-xs text-ink-muted">
                        合约 v{admission.adapterContractVersion} · 审查 {admission.reviewedAt} ·{" "}
                        {admission.accountTypes.join("、")}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    {admission.contentKinds.map((item) => {
                      const pub = LEVEL_META[item.publish.level];
                      return (
                        <span key={item.kind} className="inline-flex items-center gap-1">
                          <span className="text-ink-muted">{item.label}:</span>
                          <StatusText tone={pub.tone} showDot={false} variant="plain">
                            {pub.label}
                          </StatusText>
                        </span>
                      );
                    })}
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <StatusText tone="err" variant="plain">
                      自动发布关闭
                    </StatusText>
                    <button
                      type="button"
                      onClick={() => setExpandedPlatformId(expanded ? null : admission.platformId)}
                      className="cursor-pointer text-xs font-medium text-accent hover:text-accent-hover"
                    >
                      {expanded ? "收起" : "详情"}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 space-y-3 border-t border-line/70 pt-3 pl-9">
                    <div className="divide-y divide-line/70 text-xs">
                      {admission.contentKinds.map((item) => {
                        const read = LEVEL_META[item.read.level];
                        const publish = LEVEL_META[item.publish.level];
                        return (
                          <div
                            key={item.kind}
                            className="grid grid-cols-[100px_100px_100px_1fr] items-center gap-3 py-2"
                          >
                            <span className="font-medium text-ink">{item.label}</span>
                            <StatusText tone={read.tone} variant="plain">
                              读 · {read.label}
                            </StatusText>
                            <StatusText tone={publish.tone} variant="plain">
                              发 · {publish.label}
                            </StatusText>
                            <span className="truncate text-ink-muted">
                              {EVIDENCE_LABEL[item.publish.evidence]} · {item.publish.reason}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <SourceLinks admission={admission} />
                    <p className="text-xs text-ink-secondary">{admission.notes}</p>
                    {admission.unsupported.length > 0 && (
                      <p className="text-xs text-err">不支持：{admission.unsupported.join("；")}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Account-level Capabilities */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
          账号级能力与降级原因
        </h2>
        {overview.accounts.length > 0 ? (
          <div className="divide-y divide-line border-t border-b border-line">
            {overview.accounts.map((account) => (
              <div key={account.accountId} className="space-y-2 px-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-medium text-ink">
                      {account.platformName} · {account.accountAlias}
                    </span>
                    <span className="ml-3 text-xs text-ink-muted">
                      账号 {readableLabel(account.accountStatus)} · 准入{" "}
                      {readableLabel(account.admissionStatus)} · 分发{" "}
                      {readableLabel(account.publishDispatch)}
                    </span>
                  </div>
                  <StatusText tone={account.degraded ? "err" : "ok"} variant="plain">
                    {account.degraded ? "已降级" : "状态正常"}
                  </StatusText>
                </div>
                {account.degradationReason && (
                  <p className="text-xs text-warn">{account.degradationReason}</p>
                )}
                <div className="flex flex-wrap gap-4 text-xs">
                  {account.capabilities.map((capability) => {
                    const read = LEVEL_META[capability.read];
                    const publish = LEVEL_META[capability.publish];
                    return (
                      <span
                        key={capability.kind}
                        className="inline-flex items-center gap-1"
                        title={capability.reason ?? undefined}
                      >
                        <span className="text-ink-secondary">{capability.label}:</span>
                        <span className="text-ink-muted">读</span>
                        <StatusText tone={read.tone} showDot={false} variant="plain">
                          {read.label}
                        </StatusText>
                        <span className="text-ink-muted">/ 发</span>
                        <StatusText tone={publish.tone} showDot={false} variant="plain">
                          {publish.label}
                        </StatusText>
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="border-t border-line py-5 text-sm text-ink-muted">当前没有受管账号。</p>
        )}
      </section>

      {/* Marketplace Gates */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
            第三方插件市场门禁
          </h2>
          <StatusText tone="err" variant="plain">
            市场关闭
          </StatusText>
        </div>
        <p className="text-xs text-ink-secondary">{market.rationale}</p>
        <div className="divide-y divide-line border-t border-b border-line">
          {market.gates.map((gate) => (
            <div key={gate.id} className="flex items-center justify-between gap-4 px-2 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink">
                  {gate.label}
                  {gate.required && <span className="ml-2 text-xs text-ink-muted">必需</span>}
                </div>
                <div className="mt-0.5 text-xs text-ink-muted">{gate.evidence}</div>
              </div>
              <StatusText tone={gate.passed ? "ok" : "err"} variant="plain">
                {gate.passed ? "通过" : "未通过"}
              </StatusText>
            </div>
          ))}
        </div>
        <p className="text-xs text-ink-muted">
          分发方式：{readableLabel(market.allowedDistribution)} · 第三方安装：
          {market.thirdPartyInstallAllowed ? "允许" : "禁止"} · 受控试点：
          {market.controlledPilotAllowed ? "允许" : "禁止"}
        </p>
      </section>

      {/* Compatibility Checks */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
          Adapter 合约与故障隔离
        </h2>
        <div className="divide-y divide-line border-t border-b border-line">
          {overview.compatibility.checks.map((check) => (
            <div key={check.id} className="flex items-center justify-between gap-4 px-2 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink">{check.label}</div>
                <div className="mt-0.5 text-xs text-ink-muted">{check.detail}</div>
              </div>
              <StatusText tone={check.passed ? "ok" : "err"} variant="plain">
                {check.passed ? "通过" : "失败"}
              </StatusText>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
