import { useEffect, useMemo, useState } from "react";
import { Button } from "../../../components/Button";
import { MoreHorizontal, X } from "../../../components/Icons";
import { Select } from "../../../components/Select";
import { StatusText, type StatusTone } from "../../../components/StatusText";
import { usePluginStore, useUiStore } from "../../../stores";
import type {
  AdapterCatalogEntry,
  CapabilityLevel,
  PluginEvent,
  PluginPermissionDecision,
  PluginProbeResult,
  PluginPublishValidationResult,
  PluginStatus,
  PluginSummary,
  PublishInput,
  PublishPayloadCheckResult,
  SecuritySelfTestResult,
} from "../../../types/plugin";

const STATUS_META: Record<PluginStatus, { label: string; tone: StatusTone }> = {
  REVIEW_REQUIRED: { label: "待审查", tone: "warn" },
  READY: { label: "可启用", tone: "ok" },
  ENABLED: { label: "已启用", tone: "ok" },
  DISABLED: { label: "已禁用", tone: "muted" },
  ERROR: { label: "运行错误", tone: "err" },
};

const LEVEL_META: Record<CapabilityLevel, { label: string; tone: StatusTone }> = {
  supported: { label: "可用", tone: "ok" },
  unsupported: { label: "不支持", tone: "muted" },
  restricted: { label: "受限", tone: "warn" },
  experimental: { label: "实验", tone: "warn" },
  unavailable: { label: "不可用", tone: "err" },
};

const PERMISSION_RISK_META = {
  medium: { label: "中风险", tone: "warn" as StatusTone },
  high: { label: "高风险", tone: "err" as StatusTone },
};

const contentKindOptions = [
  { value: "fixture-image-text", label: "测试账号 · 图文可用" },
  { value: "fixture-article", label: "测试账号 · 纯文章（模拟）" },
];

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function formatDate(value?: string | null) {
  if (!value) return "尚未探测";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function ModalShell({
  children,
  onClose,
  label,
  width = "640px",
}: {
  children: React.ReactNode;
  onClose: () => void;
  label: string;
  width?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/32 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="m3-dialog relative max-h-[min(860px,calc(100vh-32px))] w-full overflow-y-auto p-6"
        style={{ maxWidth: width }}
      >
        {children}
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute top-4 right-4 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={16} />
        </button>
      </section>
    </div>
  );
}

function CapabilityRows({ capabilities }: { capabilities: PluginSummary["capabilities"] }) {
  return (
    <div className="divide-y divide-line border-t border-line">
      {capabilities.map((capability) => {
        const read = LEVEL_META[capability.effectiveRead];
        const publish = LEVEL_META[capability.effectivePublish];
        return (
          <div
            key={capability.kind}
            className="grid grid-cols-[minmax(100px,1fr)_120px_120px] items-center gap-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <span className="font-medium text-ink">{capability.label}</span>
              <span className="ml-2 text-ink-muted">
                {capability.source === "probe" ? "探测" : "声明"}
              </span>
              {capability.reason && (
                <p className="mt-1 truncate text-ink-muted">{capability.reason}</p>
              )}
            </div>
            <StatusText tone={read.tone} variant="plain">
              读 · {read.label}
            </StatusText>
            <StatusText tone={publish.tone} variant="plain">
              发 · {publish.label}
            </StatusText>
          </div>
        );
      })}
    </div>
  );
}

export function PluginManager() {
  const showToast = useUiStore((state) => state.showToast);
  const catalog = usePluginStore((state) => state.catalog);
  const plugins = usePluginStore((state) => state.plugins);
  const loading = usePluginStore((state) => state.loading);
  const error = usePluginStore((state) => state.error);
  const initialize = usePluginStore((state) => state.initialize);
  const install = usePluginStore((state) => state.install);
  const savePermissions = usePluginStore((state) => state.savePermissions);
  const enable = usePluginStore((state) => state.enable);
  const disable = usePluginStore((state) => state.disable);
  const restart = usePluginStore((state) => state.restart);
  const rollback = usePluginStore((state) => state.rollback);
  const uninstall = usePluginStore((state) => state.uninstall);
  const probe = usePluginStore((state) => state.probe);
  const simulateFault = usePluginStore((state) => state.simulateFault);
  const runSecuritySelfTest = usePluginStore((state) => state.runSecuritySelfTest);
  const listEvents = usePluginStore((state) => state.listEvents);
  const runPayloadSelfCheck = usePluginStore((state) => state.runPayloadSelfCheck);

  const [accountRef, setAccountRef] = useState(contentKindOptions[0].value);
  const [busyId, setBusyId] = useState("");
  const [sandboxDetailsOpen, setSandboxDetailsOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [reviewPlugin, setReviewPlugin] = useState<PluginSummary | null>(null);
  const [draftGrants, setDraftGrants] = useState<Record<string, boolean>>({});
  const [uninstallPlugin, setUninstallPlugin] = useState<PluginSummary | null>(null);
  const [deletePluginData, setDeletePluginData] = useState(false);
  const [probeResults, setProbeResults] = useState<Record<string, PluginProbeResult>>({});
  const [securityResults, setSecurityResults] = useState<Record<string, SecuritySelfTestResult>>(
    {},
  );
  const [eventResults, setEventResults] = useState<Record<string, PluginEvent[]>>({});
  const [payloadChecks, setPayloadChecks] = useState<PublishPayloadCheckResult[]>([]);
  const [payloadBusy, setPayloadBusy] = useState(false);
  const [lastPublishCheck, setLastPublishCheck] = useState<PluginPublishValidationResult | null>(
    null,
  );
  const [publishBusy, setPublishBusy] = useState(false);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  const availableCatalog = useMemo(() => catalog.filter((entry) => !entry.installed), [catalog]);
  const enabledPlugin = plugins.find((plugin) => plugin.status === "ENABLED");

  async function withBusy<T>(id: string, action: () => Promise<T>): Promise<T | undefined> {
    setBusyId(id);
    try {
      return await action();
    } catch (cause) {
      showToast(errorMessage(cause));
      return undefined;
    } finally {
      setBusyId("");
    }
  }

  async function handleInstall(entry: AdapterCatalogEntry) {
    const installed = await withBusy(`install-${entry.id}`, () => install(entry.id));
    if (!installed) return;
    showToast(`${installed.name} 已安装，请完成权限审查`);
    openReview(installed);
  }

  function openReview(plugin: PluginSummary) {
    setReviewPlugin(plugin);
    setDraftGrants(
      Object.fromEntries(
        plugin.permissions.map((permission) => [permission.id, permission.granted ?? false]),
      ),
    );
  }

  async function handleSaveReview() {
    if (!reviewPlugin) return;
    const decisions: PluginPermissionDecision[] = reviewPlugin.permissions.map((permission) => ({
      id: permission.id,
      granted: draftGrants[permission.id] === true,
    }));
    const updated = await withBusy(`permissions-${reviewPlugin.id}`, () =>
      savePermissions(reviewPlugin.id, decisions),
    );
    if (!updated) return;
    setReviewPlugin(null);
    showToast(
      updated.status === "READY"
        ? "权限审查完成，可以启用"
        : "权限决定已保存；必需权限未全部授予时不能启用",
    );
  }

  async function handleEnable(plugin: PluginSummary) {
    const updated = await withBusy(`enable-${plugin.id}`, () => enable(plugin.id));
    if (updated) showToast(`${plugin.name} 已启用`);
    else await initialize(true);
  }

  async function handleDisable(plugin: PluginSummary) {
    const updated = await withBusy(`disable-${plugin.id}`, () => disable(plugin.id));
    if (updated) showToast(`${plugin.name} 已禁用`);
  }

  async function handleRestart(plugin: PluginSummary) {
    const updated = await withBusy(`restart-${plugin.id}`, () => restart(plugin.id));
    if (updated) showToast(`${plugin.name} 已重启`);
  }

  async function handleProbe(plugin: PluginSummary) {
    const result = await withBusy(`probe-${plugin.id}`, () => probe(plugin.id, accountRef));
    if (!result) return;
    setProbeResults((current) => ({ ...current, [plugin.id]: result }));
    showToast(result.ok ? `${plugin.name} 能力探测通过` : `${plugin.name} 探测失败`);
  }

  async function handleSecurityTest(plugin: PluginSummary) {
    const result = await withBusy(`security-${plugin.id}`, () => runSecuritySelfTest(plugin.id));
    if (!result) return;
    setSecurityResults((current) => ({ ...current, [plugin.id]: result }));
    showToast(result.allDenied ? "安全边界自检通过" : "安全边界自检存在未拦截项");
  }

  async function handleFault(plugin: PluginSummary, fault: "crash" | "timeout") {
    const result = await withBusy(`fault-${plugin.id}`, () => simulateFault(plugin.id, fault));
    if (!result) return;
    setProbeResults((current) => {
      const next = { ...current };
      delete next[plugin.id];
      return next;
    });
    showToast(`${plugin.name} 故障已捕获：${result.error}`);
  }

  async function handleShowEvents(plugin: PluginSummary) {
    if (eventResults[plugin.id]) {
      setEventResults((current) => {
        const next = { ...current };
        delete next[plugin.id];
        return next;
      });
      return;
    }
    const events = await withBusy(`events-${plugin.id}`, () => listEvents(plugin.id));
    if (events) setEventResults((current) => ({ ...current, [plugin.id]: events }));
  }

  async function handleUninstall() {
    if (!uninstallPlugin) return;
    const result = await withBusy(`uninstall-${uninstallPlugin.id}`, () =>
      uninstall(uninstallPlugin.id, deletePluginData),
    );
    if (!result) return;
    setUninstallPlugin(null);
    setDeletePluginData(false);
    showToast(result.message);
  }

  async function handleRollback(plugin: PluginSummary) {
    const updated = await withBusy(`rollback-${plugin.id}`, () => rollback(plugin.id));
    if (updated) showToast(`${plugin.name} 已回退到 v${updated.version}`);
  }

  async function handlePayloadSelfCheck() {
    setPayloadBusy(true);
    try {
      setPayloadChecks(await runPayloadSelfCheck());
    } catch (cause) {
      showToast(errorMessage(cause));
    } finally {
      setPayloadBusy(false);
    }
  }

  async function handlePublishProbe() {
    const plugin = enabledPlugin ?? plugins[0];
    if (!plugin) {
      showToast("请先安装并启用一个适配器");
      return;
    }
    const input: PublishInput = {
      contentKind: "imageText",
      title: "M4 图文载荷预检",
      body: "验证图片顺序与封面",
      media: [
        {
          assetId: "asset-image-1",
          kind: "image",
          mimeType: "image/png",
          byteSize: 128,
          order: 1,
        },
        {
          assetId: "asset-image-2",
          kind: "image",
          mimeType: "image/png",
          byteSize: 256,
          order: 2,
        },
      ],
      cover: {
        assetId: "asset-image-cover",
        kind: "image",
        mimeType: "image/png",
        byteSize: 64,
        order: 1,
      },
    };
    setPublishBusy(true);
    try {
      const result = await usePluginStore
        .getState()
        .validatePublishInput(plugin.id, accountRef, input);
      setLastPublishCheck(result);
      showToast(result.ok ? "图文载荷预检通过" : "图文载荷预检被拒绝");
    } catch (cause) {
      showToast(errorMessage(cause));
    } finally {
      setPublishBusy(false);
    }
  }

  return (
    <div className="space-y-9">
      {/* Single-line Sandbox Warning with Expandable Details */}
      <div className="border-l-2 border-warn bg-warn-container/20 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusText tone="warn" variant="plain">
            独立进程不是强安全沙箱，当前仅允许官方适配器
          </StatusText>
          <button
            type="button"
            onClick={() => setSandboxDetailsOpen((open) => !open)}
            className="cursor-pointer text-xs font-medium text-ink-secondary hover:text-ink"
          >
            {sandboxDetailsOpen ? "收起详情" : "详情"}
          </button>
        </div>
        {sandboxDetailsOpen && (
          <p className="mt-2 text-xs text-ink-secondary">
            macOS 使用系统沙箱限制文件与网络访问；其他平台为独立进程隔离，账号与工作区操作需经主机
            API 授权。
          </p>
        )}
      </div>

      {/* Capability Probe & Payload Check */}
      <section className="space-y-3 border-b border-line pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
            能力探测与载荷校验
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              size="sm"
              aria-label="探测账号"
              value={accountRef}
              onChange={(event) => setAccountRef(event.target.value)}
            >
              {contentKindOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              size="sm"
              disabled={payloadBusy}
              onClick={handlePayloadSelfCheck}
            >
              {payloadBusy ? "校验中" : "四形态载荷自检"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={publishBusy}
              onClick={handlePublishProbe}
            >
              {publishBusy ? "预检中" : "预检图文载荷"}
            </Button>
          </div>
        </div>

        {payloadChecks.length > 0 && (
          <div className="divide-y divide-line border-t border-line">
            {payloadChecks.map((check) => (
              <div key={check.id} className="flex items-center justify-between px-1 py-2 text-xs">
                <span className="text-ink-secondary">{check.id}</span>
                <StatusText tone={check.passed ? "ok" : "err"} variant="plain">
                  {check.passed ? "通过" : "失败"}
                </StatusText>
              </div>
            ))}
          </div>
        )}

        {lastPublishCheck && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <StatusText tone={lastPublishCheck.ok ? "ok" : "err"} variant="plain">
              图文载荷预检：{lastPublishCheck.ok ? "通过" : "拒绝"}
            </StatusText>
            {lastPublishCheck.payload.issues.length > 0 && (
              <span className="text-err">
                {lastPublishCheck.payload.issues.map((issue) => issue.message).join("；")}
              </span>
            )}
            {lastPublishCheck.adapterMessage && (
              <span className="text-ink-muted">{lastPublishCheck.adapterMessage}</span>
            )}
          </div>
        )}
      </section>

      {/* Official Adapter Catalog */}
      <section className="space-y-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">官方适配器发现</h2>
          <span className="text-xs font-medium tabular-nums text-ink-muted">
            {availableCatalog.length}
          </span>
        </div>

        {availableCatalog.length === 0 ? (
          <p className="border-t border-line py-5 text-sm text-ink-muted">
            所有官方适配器均已安装。
          </p>
        ) : (
          <div className="divide-y divide-line border-t border-b border-line">
            {availableCatalog.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-4 px-2 py-4 transition-colors hover:bg-hover/35"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{entry.name}</span>
                    <span className="text-xs text-ink-muted">
                      v{entry.version} · 合约 v{entry.adapterContractVersion} ·{" "}
                      {entry.isolation.strong ? "强隔离" : "独立进程"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-secondary">{entry.description}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    权限：
                    {entry.permissions.map((permission) => permission.label).join("、") || "无"}
                  </p>
                  {entry.blockedReason && (
                    <p className="mt-1 text-xs text-err">{entry.blockedReason}</p>
                  )}
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!entry.installable || busyId === `install-${entry.id}`}
                  onClick={() => void handleInstall(entry)}
                >
                  {entry.installed
                    ? "已安装"
                    : busyId === `install-${entry.id}`
                      ? "安装中"
                      : "安装"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Installed Adapters */}
      <section className="space-y-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">已安装适配器</h2>
          <span className="text-xs font-medium tabular-nums text-ink-muted">
            {plugins.filter((plugin) => plugin.status === "ENABLED").length}/{plugins.length}
          </span>
        </div>

        {loading && plugins.length === 0 ? (
          <p className="border-t border-line py-5 text-sm text-ink-muted">正在读取适配器列表...</p>
        ) : error ? (
          <p className="border-t border-line py-5 text-sm text-err">{error}</p>
        ) : plugins.length === 0 ? (
          <p className="border-t border-line py-5 text-sm text-ink-muted">
            尚未安装适配器，请从上方安装。
          </p>
        ) : (
          <div className="divide-y divide-line border-t border-b border-line">
            {plugins.map((plugin) => {
              const status = STATUS_META[plugin.status];
              const displayCapabilities =
                probeResults[plugin.id]?.capabilities ?? plugin.capabilities;
              const displayAccount = probeResults[plugin.id]?.accountRef ?? accountRef;
              const reviewDone = plugin.permissions.every(
                (permission) => typeof permission.granted === "boolean",
              );
              const requiredGranted = plugin.permissions
                .filter((permission) => permission.required)
                .every((permission) => permission.granted === true);
              const busy = busyId.endsWith(plugin.id);
              const probeResult = probeResults[plugin.id];
              const security = securityResults[plugin.id];
              const events = eventResults[plugin.id];
              const menuOpen = openMenuId === plugin.id;

              return (
                <div key={plugin.id} className="space-y-4 px-2 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-sm font-semibold text-ink">{plugin.name}</span>
                        <StatusText tone={status.tone} variant="plain">
                          {status.label}
                        </StatusText>
                        <span className="text-xs text-ink-muted">
                          v{plugin.version} · 合约 v{plugin.adapterContractVersion} ·{" "}
                          {plugin.sandboxed ? "沙箱" : "进程隔离"} ·{" "}
                          {plugin.runtimeState === "running" ? "运行中" : "已停止"} · 探测{" "}
                          {formatDate(plugin.lastProbeAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        权限：{plugin.permissions.map((item) => item.label).join("、") || "无"}
                      </p>
                      {plugin.lastError && (
                        <p className="mt-1 text-xs text-err">运行错误：{plugin.lastError}</p>
                      )}
                    </div>

                    <div className="relative flex shrink-0 items-center gap-2">
                      {!reviewDone ? (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy || plugin.enabled}
                          onClick={() => openReview(plugin)}
                        >
                          权限审查
                        </Button>
                      ) : plugin.status === "ENABLED" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleDisable(plugin)}
                        >
                          禁用
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy || !requiredGranted}
                          onClick={() => void handleEnable(plugin)}
                        >
                          启用
                        </Button>
                      )}

                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleProbe(plugin)}
                      >
                        运行探测
                      </Button>

                      <button
                        type="button"
                        aria-label={`更多操作 ${plugin.name}`}
                        aria-expanded={menuOpen}
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenMenuId(menuOpen ? null : plugin.id);
                        }}
                        className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                      >
                        <MoreHorizontal size={16} />
                      </button>

                      {menuOpen && (
                        <div
                          onClick={(event) => event.stopPropagation()}
                          className="m3-menu absolute top-full right-0 z-30 mt-1.5 w-44"
                        >
                          <button
                            type="button"
                            disabled={busy || plugin.enabled}
                            onClick={() => {
                              setOpenMenuId(null);
                              openReview(plugin);
                            }}
                            className="m3-menu-item"
                          >
                            {reviewDone ? "查看权限" : "权限审查"}
                          </button>
                          <button
                            type="button"
                            disabled={busy || !plugin.enabled}
                            onClick={() => {
                              setOpenMenuId(null);
                              void handleRestart(plugin);
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                          >
                            重启进程
                          </button>
                          {plugin.previousVersion && (
                            <button
                              type="button"
                              disabled={busy || plugin.enabled}
                              onClick={() => {
                                setOpenMenuId(null);
                                void handleRollback(plugin);
                              }}
                              className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                            >
                              回退 v{plugin.previousVersion}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setOpenMenuId(null);
                              void handleSecurityTest(plugin);
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                          >
                            安全边界自检
                          </button>
                          <button
                            type="button"
                            disabled={busy || plugin.status !== "ENABLED"}
                            onClick={() => {
                              setOpenMenuId(null);
                              void handleFault(plugin, "crash");
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                          >
                            模拟崩溃
                          </button>
                          <button
                            type="button"
                            disabled={busy || plugin.status !== "ENABLED"}
                            onClick={() => {
                              setOpenMenuId(null);
                              void handleFault(plugin, "timeout");
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                          >
                            模拟超时
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              void handleShowEvents(plugin);
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                          >
                            {events ? "隐藏审计事件" : "审计事件"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setOpenMenuId(null);
                              setUninstallPlugin(plugin);
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-err hover:bg-hover disabled:opacity-45"
                          >
                            卸载
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Per-kind Capabilities */}
                  <div className="pl-4">
                    <div className="mb-1 text-xs text-ink-muted">
                      逐形态能力（账号 {displayAccount}）
                    </div>
                    <CapabilityRows capabilities={displayCapabilities} />
                  </div>

                  {probeResult && (
                    <div className="space-y-2 border-t border-line pt-3 pl-4 text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <StatusText tone={probeResult.ok ? "ok" : "err"}>
                          {probeResult.ok ? "探测通过" : "探测失败"}
                        </StatusText>
                        <span className="text-ink-muted">
                          账号 {probeResult.accountRef} · {probeResult.sandboxed ? "沙箱" : "进程"}{" "}
                          · {formatDate(probeResult.checkedAt)}
                        </span>
                      </div>
                      {probeResult.error && <p className="text-err">{probeResult.error}</p>}
                      {probeResult.hostAccess.length > 0 && (
                        <div className="divide-y divide-line border-t border-line">
                          {probeResult.hostAccess.map((item) => (
                            <div
                              key={item.method}
                              className="flex items-center justify-between py-1"
                            >
                              <span className="text-ink-secondary">{item.method}</span>
                              <span className={item.allowed ? "text-ok" : "text-err"}>
                                {item.allowed ? "允许" : (item.code ?? "拒绝")}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {security && (
                    <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3 pl-4 text-xs">
                      <StatusText tone={security.allDenied ? "ok" : "err"}>
                        安全边界自检：{security.allDenied ? "全部拦截" : "存在未拦截项"}
                      </StatusText>
                      <span className="text-ink-muted">
                        SQLite {security.databaseDenied ? "已拒绝" : "未拦截"} · 工作区{" "}
                        {security.workspaceDenied ? "已拒绝" : "未拦截"} · 凭据{" "}
                        {security.credentialDenied ? "已拒绝" : "未拦截"}
                      </span>
                    </div>
                  )}

                  {events && (
                    <div className="border-t border-line pt-3 pl-4 text-xs">
                      <div className="mb-2 font-medium text-ink-secondary">最近插件事件</div>
                      {events.length === 0 ? (
                        <p className="text-ink-muted">暂无事件</p>
                      ) : (
                        <div className="max-h-40 divide-y divide-line overflow-y-auto border-y border-line">
                          {events.map((event) => (
                            <div key={event.id} className="flex items-start gap-3 py-2">
                              <span className="w-28 shrink-0 text-ink-muted">
                                {formatDate(event.createdAt)}
                              </span>
                              <span className="font-medium text-ink-secondary">{event.action}</span>
                              <span className="min-w-0 break-words text-ink-muted">
                                {event.detail}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {reviewPlugin && (
        <ModalShell label="插件权限审查" onClose={() => setReviewPlugin(null)}>
          <h2 className="text-md font-medium text-ink">
            权限审查 · {reviewPlugin.name} v{reviewPlugin.version}
          </h2>
          <div className="mt-4 divide-y divide-line border-y border-line text-xs">
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">来源</span>
              <span className="text-ink">
                {reviewPlugin.source === "BUNDLED" ? "随应用分发" : "本地来源"}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">合约与隔离</span>
              <span className="text-ink">
                v{reviewPlugin.adapterContractVersion} · {reviewPlugin.isolation.description}
              </span>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <span className="shrink-0 text-ink-muted">SHA-256</span>
              <span className="truncate text-ink-secondary">{reviewPlugin.manifestHash}</span>
            </div>
          </div>

          <div className="mt-4">
            <h3 className="text-sm font-medium text-ink">申请权限</h3>
            <div className="mt-2 divide-y divide-line border-y border-line">
              {reviewPlugin.permissions.map((permission) => {
                const risk = PERMISSION_RISK_META[permission.risk] ?? PERMISSION_RISK_META.high;
                return (
                  <label
                    key={permission.id}
                    className="flex cursor-pointer items-start gap-3 py-3 hover:bg-hover/40"
                  >
                    <input
                      type="checkbox"
                      checked={draftGrants[permission.id] === true}
                      onChange={(event) =>
                        setDraftGrants((current) => ({
                          ...current,
                          [permission.id]: event.target.checked,
                        }))
                      }
                      className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-3">
                        <span className="text-sm font-medium text-ink">{permission.label}</span>
                        <StatusText tone={risk.tone}>{risk.label}</StatusText>
                        <span className="text-xs text-ink-muted">
                          {permission.required ? "必需" : "可选"}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-ink-secondary">
                        {permission.description}
                      </span>
                      <span className="mt-1 block text-xs text-ink-muted">
                        申请理由：{permission.reason}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="mt-4">
            <h3 className="mb-2 text-sm font-medium text-ink">声明能力</h3>
            <CapabilityRows capabilities={reviewPlugin.capabilities} />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-ink-muted">必需权限未全部授予时不能启用</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="md" onClick={() => setReviewPlugin(null)}>
                取消
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={busyId === `permissions-${reviewPlugin.id}`}
                onClick={() => void handleSaveReview()}
              >
                保存权限决定
              </Button>
            </div>
          </div>
        </ModalShell>
      )}

      {uninstallPlugin && (
        <ModalShell label="卸载插件" onClose={() => setUninstallPlugin(null)} width="480px">
          <h2 className="text-md font-medium text-ink">卸载 {uninstallPlugin.name}</h2>
          <div className="mt-4 divide-y divide-line border-y border-line text-xs">
            <div className="flex justify-between gap-4 py-2">
              <span className="text-ink-muted">插件目录</span>
              <span className="truncate text-ink">{uninstallPlugin.installPath}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">当前版本</span>
              <span className="text-ink">v{uninstallPlugin.version}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-ink-muted">已授予权限</span>
              <span className="text-ink">
                {uninstallPlugin.permissions.filter((item) => item.granted).length} 项
              </span>
            </div>
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-2 text-xs text-err">
            <input
              type="checkbox"
              checked={deletePluginData}
              onChange={(event) => setDeletePluginData(event.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>同时删除该插件的缓存和数据目录。</span>
          </label>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setUninstallPlugin(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={busyId === `uninstall-${uninstallPlugin.id}`}
              onClick={() => void handleUninstall()}
            >
              确认卸载
            </Button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
