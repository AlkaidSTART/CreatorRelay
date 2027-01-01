import { Select } from "@/components/Select";
import { usePlatformStore } from "@/stores/platformStore";
import { invoke, isTauri } from "@tauri-apps/api/core";

import { useEffect, useState } from "react";
import { useCreatorCenterStore } from "@/stores/creatorCenterStore";
import { useMcpStore, useUiStore } from "@/stores";
import type { McpAuthorizationPreview, McpCallResult } from "@/types/mcp";
import { Button } from "@/components/Button";
import { ExternalLink, LoaderCircle, MoreHorizontal } from "@/components/Icons";
import { PlatformLogo } from "../platform/PlatformLogo";
import { StatusText } from "@/components/StatusText";
import { TextInput } from "@/components/TextInput";

interface BrowserBridgeStatus {
  state: "running" | "stopped";
  browserVersion?: string | null;
  currentPlatformId?: string | null;
  currentUrl?: string | null;
  currentPageStatus?: string | null;
  stagedContentId?: string | null;
  lastError?: string | null;
  isolatedProfile: boolean;
  devtoolsReady: boolean;
}

interface BrowserPageSnapshot {
  platformId: string;
  platformName: string;
  url: string;
  title: string;
  text: string;
  pageStatus: string;
  note: string;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

interface CreatorCentersPanelProps {
  embedded?: boolean;
}

export function CreatorCentersPanel({ embedded = false }: CreatorCentersPanelProps) {
  const accounts = usePlatformStore((s) => s.accounts);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const links = useCreatorCenterStore((state) => state.links);
  const loading = useCreatorCenterStore((state) => state.loading);
  const error = useCreatorCenterStore((state) => state.error);
  const initialize = useCreatorCenterStore((state) => state.initialize);
  const saveUrl = useCreatorCenterStore((state) => state.saveUrl);
  const showToast = useUiStore((state) => state.showToast);
  const initializeMcp = useMcpStore((state) => state.initialize);
  const mcpHostStatus = useMcpStore((state) => state.status);
  const mcpReadEnabled = useMcpStore((state) => state.settings?.readEnabled ?? false);
  const lastBrowsedPlatformId = useCreatorCenterStore((state) => state.lastBrowsedPlatformId);
  const setLastBrowsedPlatformId = useCreatorCenterStore((state) => state.setLastBrowsedPlatformId);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState("");
  const [statusAccount, setStatusAccount] = useState("");
  const [browserStatus, setBrowserStatus] = useState<BrowserBridgeStatus | null>(null);
  const [pageSnapshot, setPageSnapshot] = useState<BrowserPageSnapshot | null>(null);
  const [browserBusyId, setBrowserBusyId] = useState("");
  const [boundaryDetailsOpen, setBoundaryDetailsOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [pendingOpen, setPendingOpen] = useState<{
    accountId: string;
    preview: McpAuthorizationPreview;
    platformId: string;
  } | null>(null);

  useEffect(() => {
    void initialize();
    void initializeMcp();
    if (isTauri()) {
      void invoke<BrowserBridgeStatus>("creator_browser_status")
        .then(setBrowserStatus)
        .catch(() => setBrowserStatus(null));
    }
  }, [initialize, initializeMcp]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  async function openPlatform(platformId: string, accountId?: string) {
    if (!isTauri()) return showToast("请在桌面版中使用 Moltskin 浏览器");
    setBrowserBusyId(platformId);
    try {
      await invoke("open_platform", { platformId, accountId });
      setBrowserStatus(await invoke<BrowserBridgeStatus>("creator_browser_status", { accountId }));
      setStatusAccount(accountId ?? "");
      setPageSnapshot(null);
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setBrowserBusyId("");
    }
  }

  async function openInIsolatedBrowser(platformId: string, accountId?: string) {
    if (!accountId) return showToast("请先选择账号，访客环境仅支持手动浏览");
    if (!isTauri()) {
      showToast("请在桌面版中使用 Moltskin 浏览器");
      return;
    }
    setBrowserBusyId(platformId);
    try {
      const preview = await invoke<McpAuthorizationPreview>("mcp_preview_tool_call", {
        request: {
          toolName: "creator_browser_open",
          arguments: { platformId, accountId },
          threadId: null,
        },
      });
      if (preview.fieldErrors.length) {
        showToast(preview.fieldErrors.map((item) => item.message).join("；"));
        return;
      }
      setPendingOpen({ preview, platformId, accountId });
    } catch (cause) {
      showToast(`无法预览浏览器操作：${errorMessage(cause)}`);
    } finally {
      setBrowserBusyId("");
    }
  }

  async function confirmOpenInIsolatedBrowser() {
    if (!pendingOpen) return;
    const { preview, platformId, accountId } = pendingOpen;
    setBrowserBusyId(platformId);
    try {
      const result = await invoke<McpCallResult>("mcp_call_tool", {
        request: {
          callId: preview.callId,
          toolName: preview.toolName,
          arguments: { platformId, accountId },
          threadId: null,
          authorizationToken: preview.authorizationToken ?? null,
          timeoutMs: 30_000,
        },
      });
      if (result.status !== "success") {
        throw new Error(result.error?.message ?? `工具状态：${result.status}`);
      }
      const page = result.result as BrowserPageSnapshot;
      setPageSnapshot(page);
      setLastBrowsedPlatformId(platformId);
      const status = await invoke<BrowserBridgeStatus>("creator_browser_status", { accountId });
      setStatusAccount(accountId);
      setBrowserStatus(status);
      setPendingOpen(null);
      showToast(`${page.platformName}已在隔离浏览器中打开`);
    } catch (cause) {
      showToast(`无法打开隔离浏览器：${errorMessage(cause)}`);
    } finally {
      setBrowserBusyId("");
    }
  }

  async function stopBrowser() {
    try {
      const status = await invoke<BrowserBridgeStatus>("creator_browser_stop", {
        accountId: statusAccount,
      });
      setBrowserStatus(status);
      setPageSnapshot(null);
      setLastBrowsedPlatformId(null);
      showToast("专用浏览器已关闭");
    } catch (cause) {
      showToast(`无法关闭专用浏览器：${errorMessage(cause)}`);
    }
  }

  async function refreshPage(platformId: string, accountId?: string) {
    if (!accountId) return showToast("请先选择账号，访客环境仅支持手动浏览");
    if (!isTauri()) return;
    setBrowserBusyId(platformId);
    try {
      const preview = await invoke<McpAuthorizationPreview>("mcp_preview_tool_call", {
        request: {
          toolName: "creator_browser_read_page",
          arguments: { platformId, accountId },
          threadId: null,
        },
      });
      if (preview.fieldErrors.length) {
        showToast(preview.fieldErrors.map((item) => item.message).join("；"));
        return;
      }
      setPendingOpen({ preview, platformId, accountId });
    } catch (cause) {
      showToast(`无法预览页面读取：${errorMessage(cause)}`);
    } finally {
      setBrowserBusyId("");
    }
  }

  async function confirmReadPage() {
    if (!pendingOpen || pendingOpen.preview.toolName !== "creator_browser_read_page") return;
    const { preview, platformId, accountId } = pendingOpen;
    setBrowserBusyId(platformId);
    try {
      const result = await invoke<McpCallResult>("mcp_call_tool", {
        request: {
          callId: preview.callId,
          toolName: preview.toolName,
          arguments: { platformId, accountId },
          threadId: null,
          authorizationToken: preview.authorizationToken ?? null,
          timeoutMs: 30_000,
        },
      });
      if (result.status !== "success")
        throw new Error(result.error?.message ?? `工具状态：${result.status}`);
      const page = result.result as BrowserPageSnapshot;
      setPageSnapshot(page);
      setLastBrowsedPlatformId(platformId);
      const status = await invoke<BrowserBridgeStatus>("creator_browser_status", { accountId });
      setStatusAccount(accountId);
      setBrowserStatus(status);
      setPendingOpen(null);
      showToast(`已读取页面文本：${page.title || page.platformName}`);
    } catch (cause) {
      showToast(`无法读取页面：${errorMessage(cause)}`);
    } finally {
      setBrowserBusyId("");
    }
  }

  async function persist(platformId: string) {
    const url = drafts[platformId];
    if (!url) return;
    setSavingId(platformId);
    try {
      const saved = await saveUrl(platformId, url);
      setDrafts((current) => ({ ...current, [platformId]: saved.url }));
      showToast(`${saved.platformName}创作者中心链接已保存`);
    } catch (cause) {
      showToast(errorMessage(cause));
    } finally {
      setSavingId("");
    }
  }

  const content = (
    <div
      id="creator-centers-section"
      className={embedded ? "scroll-mt-4 space-y-9" : "mx-auto max-w-[1320px] space-y-9"}
    >
      {/* Single-line warning with details toggle */}
      <div className="border-l-2 border-warn bg-warn-container/20 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusText tone="warn" variant="plain">
            专用浏览器仅打开已配置页面并读取可见文本，不自动发布或读取隐藏凭据
          </StatusText>
          <button
            type="button"
            onClick={() => setBoundaryDetailsOpen((open) => !open)}
            className="cursor-pointer text-xs font-medium text-ink-secondary hover:text-ink"
          >
            {boundaryDetailsOpen ? "收起详情" : "详情"}
          </button>
        </div>
        {boundaryDetailsOpen && (
          <p className="mt-2 text-xs text-ink-secondary">
            Moltskin 使用独立配置；首次使用需在应用内的浏览器手动登录，是否可读取决于当前登录态。
          </p>
        )}
      </div>

      {/* Isolated Browser Status */}
      <section className="space-y-3 border-b border-line pb-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
              Moltskin 浏览器
            </h2>
            <StatusText tone={browserStatus?.state === "running" ? "ok" : "muted"} variant="plain">
              {browserStatus?.state === "running" ? "运行中" : "按需启动"}
              {browserStatus?.browserVersion ? ` · ${browserStatus.browserVersion}` : ""}
            </StatusText>
          </div>
          {browserStatus?.state === "running" && (
            <Button variant="secondary" size="sm" onClick={() => void stopBrowser()}>
              关闭 ·{" "}
              {statusAccount
                ? (accounts.find((a) => a.id === statusAccount)?.alias ?? "该账号")
                : "访客"}
            </Button>
          )}
        </div>

        {isTauri() && (!mcpHostStatus || mcpHostStatus.state !== "healthy") && (
          <StatusText tone="err" variant="plain">
            MCP 服务未就绪，浏览器桥接工具当前不可用
          </StatusText>
        )}
        {isTauri() && !mcpReadEnabled && (
          <StatusText tone="warn" variant="plain">
            MCP 只读权限已关闭，无法读取页面文本
          </StatusText>
        )}
        {browserStatus?.lastError && (
          <StatusText tone="err" variant="plain">
            {browserStatus.lastError}
          </StatusText>
        )}

        {browserStatus?.currentUrl && (
          <p className="truncate text-xs text-ink-muted">
            当前页面：{browserStatus.currentUrl}
            {browserStatus.currentPageStatus === "login_required"
              ? "（需要登录）"
              : browserStatus.currentPageStatus === "page_shell_or_loading"
                ? "（加载中）"
                : ""}
          </p>
        )}

        {pageSnapshot && (
          <div className="border-t border-line pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-ink">
                {pageSnapshot.title || pageSnapshot.platformName}
              </span>
              <span className="text-xs text-ink-muted">{pageSnapshot.url}</span>
            </div>
            <pre className="mt-2 max-h-40 overflow-auto rounded-sm bg-surface-soft p-3 font-sans text-xs whitespace-pre-wrap text-ink-secondary">
              {pageSnapshot.text || "页面正文暂不可读，请等待登录或加载完成。"}
            </pre>
          </div>
        )}
      </section>

      {/* Creator Center Links */}
      <section className="space-y-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">创作者中心链接</h2>
          <span className="text-xs font-medium tabular-nums text-ink-muted">{links.length}</span>
        </div>

        {error && <p className="text-xs text-err">读取创作者中心链接失败：{error}</p>}

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-ink-muted">
            <LoaderCircle className="animate-spin" size={14} /> 正在读取链接配置...
          </div>
        ) : (
          <div className="divide-y divide-line border-t border-b border-line">
            {links.map((link) => {
              const value = drafts[link.platformId] ?? link.url;
              const options = accounts.filter(
                (a) => a.platformId === link.platformId && a.enabled !== false,
              );
              const accountId =
                chosen[link.platformId] ?? (options.find((a) => a.isDefault) ?? options[0])?.id;
              const changed = value.trim() !== link.url;
              const canReadCurrent =
                browserStatus?.currentPlatformId === link.platformId ||
                lastBrowsedPlatformId === link.platformId;
              const menuOpen = openMenuId === link.platformId;

              return (
                <div
                  key={link.platformId}
                  className="relative flex flex-wrap items-center gap-4 px-2 py-3.5 transition-colors hover:bg-hover/35"
                >
                  <div className="flex min-w-[160px] items-center gap-3">
                    <PlatformLogo
                      platformId={link.platformId}
                      platformName={link.platformName}
                      size={22}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">{link.platformName}</div>
                      <div className="text-xs text-ink-muted">
                        {link.updatedAt
                          ? new Date(link.updatedAt).toLocaleDateString("zh-CN")
                          : "默认链接"}
                      </div>
                    </div>
                  </div>

                  {options.length > 0 && (
                    <Select
                      size="sm"
                      aria-label={link.platformName + "浏览器账号"}
                      value={accountId}
                      onChange={(e) => setChosen({ ...chosen, [link.platformId]: e.target.value })}
                      className="max-w-40 rounded-md border border-line bg-surface px-2 py-1 text-sm"
                    >
                      {options.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.alias}
                        </option>
                      ))}
                      <option value="">访客环境</option>
                    </Select>
                  )}
                  <div className="min-w-[240px] flex-1">
                    <label className="sr-only" htmlFor={`creator-center-${link.platformId}`}>
                      {link.platformName}创作者中心网址
                    </label>
                    <TextInput
                      id={`creator-center-${link.platformId}`}
                      size="sm"
                      type="url"
                      inputMode="url"
                      value={value}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [link.platformId]: event.target.value,
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div className="relative flex shrink-0 items-center gap-1">
                    {changed ? (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={savingId === link.platformId}
                        onClick={() => void persist(link.platformId)}
                      >
                        {savingId === link.platformId ? "保存中" : "保存"}
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!!browserBusyId}
                        onClick={() => void openPlatform(link.platformId, accountId || undefined)}
                      >
                        <ExternalLink size={13} />
                        {browserBusyId === link.platformId ? "正在打开…" : "打开"}
                      </Button>
                    )}

                    <button
                      type="button"
                      aria-label={`更多操作 ${link.platformName}`}
                      aria-expanded={menuOpen}
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenMenuId(menuOpen ? null : link.platformId);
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
                          disabled={browserBusyId === link.platformId}
                          onClick={() => {
                            setOpenMenuId(null);
                            void openInIsolatedBrowser(link.platformId, accountId);
                          }}
                          className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                        >
                          通过 MCP 授权打开
                        </button>
                        {canReadCurrent && (
                          <button
                            type="button"
                            disabled={browserBusyId === link.platformId}
                            onClick={() => {
                              setOpenMenuId(null);
                              void refreshPage(link.platformId, accountId);
                            }}
                            className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                          >
                            读取当前页
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );

  const modal = pendingOpen && (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/32 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setPendingOpen(null);
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={
          pendingOpen.preview.toolName === "creator_browser_read_page"
            ? "确认读取当前页面"
            : "确认打开创作者中心"
        }
        className="m3-dialog w-full max-w-lg p-6"
      >
        <h3 className="text-md font-medium text-ink">
          {pendingOpen.preview.toolName === "creator_browser_read_page"
            ? "确认读取当前页面"
            : "确认让 MCP 打开创作者中心"}
        </h3>
        <p className="mt-2 text-xs text-ink-secondary">
          {pendingOpen.preview.toolName === "creator_browser_read_page"
            ? "将返回当前页面可见文本给 MCP 调用方，不读取 Cookie 或密码。"
            : "将在隔离浏览器配置中导航到目标平台，不提交表单或发布内容。"}
        </p>
        <div className="mt-4 divide-y divide-line border-y border-line text-xs">
          <div className="flex justify-between py-2">
            <span className="text-ink-muted">
              账号 · {String(pendingOpen.preview.details.accountAlias ?? pendingOpen.accountId)}
            </span>
            <span className="text-ink">
              {String(pendingOpen.preview.details.platformName ?? pendingOpen.platformId)}
            </span>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <span className="shrink-0 text-ink-muted">目标网址</span>
            <span className="break-all text-ink">
              {String(pendingOpen.preview.details.url ?? "")}
            </span>
          </div>
        </div>
        {pendingOpen.preview.effects.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-ink-muted">
            {pendingOpen.preview.effects.map((effect) => (
              <li key={effect}>· {effect}</li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" size="md" onClick={() => setPendingOpen(null)}>
            取消
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={Boolean(browserBusyId)}
            onClick={() =>
              void (pendingOpen.preview.toolName === "creator_browser_read_page"
                ? confirmReadPage()
                : confirmOpenInIsolatedBrowser())
            }
          >
            {browserBusyId
              ? "处理中..."
              : pendingOpen.preview.toolName === "creator_browser_read_page"
                ? "确认并读取"
                : "确认并打开"}
          </Button>
        </div>
      </section>
    </div>
  );

  if (embedded) {
    return (
      <>
        {content}
        {modal}
      </>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
      {content}
      {modal}
    </div>
  );
}
