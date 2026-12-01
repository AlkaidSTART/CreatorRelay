import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../components/Button";
import { CreatorCentersPanel } from "../components/CreatorCentersPanel";
import { MoreHorizontal, Plus, X } from "../components/Icons";
import { PageHeader } from "../components/PageHeader";
import { PlatformLogo } from "../components/PlatformLogo";
import { Select } from "../components/Select";
import { StatusText, type StatusTone } from "../components/StatusText";
import { TextInput } from "../components/TextInput";
import { PLATFORM_CATEGORIES } from "../data/demoData";
import { usePlatformStore, useUiStore } from "../stores";
import type {
  AccountStatus,
  AuthChallenge,
  DeletionPreview,
  PlatformAccountItem,
  PlatformAuthMethod,
  PlatformCatalogEntry,
  PlatformCategory,
} from "../types/platform";

const ACCOUNT_STATUS_META: Record<AccountStatus, { label: string; tone: StatusTone }> = {
  ACTIVE: { label: "会话有效", tone: "ok" },
  AUTHENTICATING: { label: "验证中", tone: "warn" },
  EXPIRED: { label: "会话已过期", tone: "err" },
  NEEDS_REAUTH: { label: "需重新授权", tone: "warn" },
  UNAUTHORIZED: { label: "未登录", tone: "muted" },
  ERROR: { label: "校验失败", tone: "err" },
  DISABLED: { label: "已禁用", tone: "muted" },
};

const CAPABILITY_LABEL: Record<string, string> = {
  supported: "可用",
  restricted: "受限",
  experimental: "实验",
  unsupported: "不支持",
};

const AUTH_METHOD_LABEL: Record<string, string> = {
  browser: "系统浏览器",
  oauth: "官方 OAuth",
  manual: "人工流程",
  embeddedWebView: "内置 WebView",
};

const categoryFilterOptions: Array<{ id: "ALL" | PlatformCategory; label: string }> = [
  { id: "ALL", label: "全部类型" },
  ...PLATFORM_CATEGORIES.map((category) => ({ id: category.id, label: category.label })),
];

type EditState = {
  accountId: string;
  alias: string;
  enabled: boolean;
  isDefault: boolean;
  profileId?: string | null;
};

type AuthState = {
  accountId: string;
  challenge: AuthChallenge;
};

type ManualPrompt = {
  title: string;
  steps: string[];
  loginUrl?: string | null;
};

type DeleteState = {
  accountId: string;
  preview: DeletionPreview;
  credentials: boolean;
  sessions: boolean;
  historyRetainedUnderstood: boolean;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function formatCheckedAt(value?: string | null) {
  if (!value) return "尚未检测";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function usableAuthMethod(platform?: PlatformCatalogEntry): PlatformAuthMethod | undefined {
  return platform?.authMethods.find((method) => method.available && method.method === "browser");
}

function capabilitySummary(account: PlatformAccountItem): string {
  const { contentRead, contentPublish, analytics } = account.capabilities;
  const restricted: string[] = [];
  if (contentRead !== "supported") restricted.push(`读取:${CAPABILITY_LABEL[contentRead] ?? contentRead}`);
  if (contentPublish !== "supported")
    restricted.push(`发布:${CAPABILITY_LABEL[contentPublish] ?? contentPublish}`);
  if (analytics !== "supported") restricted.push(`分析:${CAPABILITY_LABEL[analytics] ?? analytics}`);
  if (restricted.length === 0) return "读 / 发 / 分析可用";
  return restricted.join(" · ");
}

function ModalShell({
  children,
  onClose,
  width = "520px",
  label,
}: {
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
  label: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative max-h-[min(760px,calc(100vh-32px))] w-full overflow-y-auto border border-line-strong bg-surface p-6 shadow-overlay"
        style={{ maxWidth: width }}
      >
        {children}
      </section>
    </div>
  );
}

function CloseButton({ onClick, label = "关闭" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute top-4 right-4 grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
    >
      <X size={15} />
    </button>
  );
}

export function PlatformsPage() {
  const showToast = useUiStore((state) => state.showToast);
  const catalog = usePlatformStore((state) => state.catalog);
  const accounts = usePlatformStore((state) => state.accounts);
  const categoryFilter = usePlatformStore((state) => state.categoryFilter);
  const setCategoryFilter = usePlatformStore((state) => state.setCategoryFilter);
  const initialize = usePlatformStore((state) => state.initialize);
  const createAccount = usePlatformStore((state) => state.createAccount);
  const updateAccount = usePlatformStore((state) => state.updateAccount);
  const beginAuthentication = usePlatformStore((state) => state.beginAuthentication);
  const cancelAuthentication = usePlatformStore((state) => state.cancelAuthentication);
  const completeAuthentication = usePlatformStore((state) => state.completeAuthentication);
  const checkStatus = usePlatformStore((state) => state.checkStatus);
  const previewDeletion = usePlatformStore((state) => state.previewDeletion);
  const deleteAccount = usePlatformStore((state) => state.deleteAccount);

  const [addPlatformId, setAddPlatformId] = useState<string | null>(null);
  const [addAlias, setAddAlias] = useState("");
  const [editState, setEditState] = useState<EditState | null>(null);
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [credential, setCredential] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [manualPrompt, setManualPrompt] = useState<ManualPrompt | null>(null);
  const [deleteState, setDeleteState] = useState<DeleteState | null>(null);
  const [busyAccountId, setBusyAccountId] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [showCreatorCenters, setShowCreatorCenters] = useState(false);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  const visibleGroups = useMemo(
    () =>
      PLATFORM_CATEGORIES.filter(
        (category) => categoryFilter === "ALL" || category.id === categoryFilter,
      )
        .map((category) => ({
          ...category,
          accounts: accounts.filter((account) => account.category === category.id),
        }))
        .filter((group) => group.accounts.length > 0),
    [accounts, categoryFilter],
  );

  const visibleCatalog = useMemo(
    () =>
      catalog.filter(
        (platform) => categoryFilter === "ALL" || platform.category === categoryFilter,
      ),
    [catalog, categoryFilter],
  );

  const selectedPlatform = catalog.find((platform) => platform.id === addPlatformId);
  const authAccount = accounts.find((account) => account.id === authState?.accountId);

  async function handleOpenExternal(url?: string | null) {
    if (!url) return;
    try {
      if (isTauri()) {
        await openUrl(url);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      showToast(`无法打开登录页：${errorMessage(error)}`);
    }
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedPlatform || !addAlias.trim()) return;
    try {
      await createAccount(selectedPlatform.id, addAlias);
      showToast(`已添加 ${selectedPlatform.name} 账号，请完成身份校验`);
      setAddPlatformId(null);
      setAddAlias("");
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  function openEdit(account: PlatformAccountItem) {
    setEditState({
      accountId: account.id,
      alias: account.alias,
      enabled: account.enabled !== false,
      isDefault: account.isDefault === true,
      profileId: account.profileId,
    });
  }

  async function handleUpdate(event: React.FormEvent) {
    event.preventDefault();
    if (!editState) return;
    setBusyAccountId(editState.accountId);
    try {
      await updateAccount(editState.accountId, {
        alias: editState.alias,
        enabled: editState.enabled,
        isDefault: editState.isDefault,
      });
      showToast("账号设置已更新");
      setEditState(null);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleCheck(account: PlatformAccountItem) {
    setBusyAccountId(account.id);
    try {
      const result = await checkStatus(account.id);
      showToast(result.message);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleBeginAuth(account: PlatformAccountItem) {
    const platform = catalog.find((item) => item.id === account.platformId);
    const method = usableAuthMethod(platform);
    if (!method) {
      const manual = platform?.authMethods.find(
        (item) => item.available && item.method === "manual",
      );
      setManualPrompt({
        title: `${account.platformName} · 人工流程`,
        steps: manual?.manualSteps ??
          platform?.authMethods.flatMap((item) => item.manualSteps) ?? [
            "该平台尚未提供可用的会话流程。",
          ],
        loginUrl: manual?.loginUrl,
      });
      return;
    }
    setBusyAccountId(account.id);
    try {
      const challenge = await beginAuthentication(account.id);
      setCredential("");
      setAuthError("");
      setAuthState({ accountId: account.id, challenge });
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function closeAuth() {
    const current = authState;
    setAuthState(null);
    setCredential("");
    setAuthError("");
    if (!current) return;
    try {
      await cancelAuthentication(current.accountId);
    } catch {
      await initialize(true);
    }
  }

  async function handleCompleteAuth(event: React.FormEvent) {
    event.preventDefault();
    if (!authState || !credential.trim()) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      const result = await completeAuthentication(
        authState.accountId,
        authState.challenge.challengeId,
        credential,
      );
      setCredential("");
      setAuthState(null);
      showToast(result.message);
    } catch (error) {
      setCredential("");
      setAuthError(errorMessage(error));
      await initialize(true);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handlePreviewDelete(account: PlatformAccountItem) {
    setBusyAccountId(account.id);
    try {
      const preview = await previewDeletion(account.id);
      setDeleteState({
        accountId: account.id,
        preview,
        credentials: false,
        sessions: false,
        historyRetainedUnderstood: false,
      });
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleDelete() {
    if (!deleteState) return;
    setBusyAccountId(deleteState.accountId);
    try {
      const result = await deleteAccount(deleteState.accountId, {
        credentials: deleteState.credentials,
        sessions: deleteState.sessions,
        historyRetainedUnderstood: deleteState.historyRetainedUnderstood,
      });
      showToast(result.message);
      setDeleteState(null);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  return (
    <main className="flex h-full min-w-0 flex-col bg-canvas">
      <PageHeader
        title="平台账号"
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setShowCreatorCenters((value) => !value)}
            >
              {showCreatorCenters ? "返回账号" : "创作者中心与浏览器"}
            </Button>
            {!showCreatorCenters && (
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  setAddPlatformId(catalog[0]?.id ?? null);
                  setAddAlias("");
                }}
              >
                <Plus size={14} />
                接入平台账号
              </Button>
            )}
          </>
        }
      />

      <div
        className={`${showCreatorCenters ? "hidden " : ""}min-h-0 flex-1 space-y-8 overflow-y-auto px-6 py-6`}
      >
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="平台类型筛选">
          {categoryFilterOptions.map((option) => {
            const count =
              option.id === "ALL"
                ? accounts.length
                : accounts.filter((account) => account.category === option.id).length;
            const selected = categoryFilter === option.id;
            return (
              <Button
                key={option.id}
                role="tab"
                aria-selected={selected}
                size="sm"
                variant={selected ? "primary" : "secondary"}
                onClick={() => setCategoryFilter(option.id)}
              >
                <span>{option.label}</span>
                <span className={selected ? "opacity-80" : "text-ink-muted"}>{count}</span>
              </Button>
            );
          })}
        </div>

        {accounts.length === 0 ? (
          <div className="flex items-center justify-between border-y border-line py-6">
            <span className="text-sm text-ink-secondary">还没有绑定任何平台账号。</span>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setAddPlatformId(catalog[0]?.id ?? null);
                setAddAlias("");
              }}
            >
              接入平台账号
            </Button>
          </div>
        ) : (
          <div className="space-y-8">
            {visibleGroups.map((group) => (
              <section key={group.id} className="space-y-3">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-md font-medium text-ink">{group.label}</h2>
                  <span className="text-xs text-ink-muted">{group.accounts.length}</span>
                </div>

                <div className="divide-y divide-line border-y border-line">
                  {group.accounts.map((account) => {
                    const status = ACCOUNT_STATUS_META[account.status];
                    const disabled = account.enabled === false;
                    const busy = busyAccountId === account.id;
                    const verifiedIdentity = account.nickname || account.uid;
                    const menuOpen = openMenuId === account.id;

                    return (
                      <div
                        key={account.id}
                        className="group relative flex flex-wrap items-center gap-4 px-3 py-3 transition-colors hover:bg-hover/40"
                      >
                        {/* Icon + Platform & Alias */}
                        <div className="flex min-w-[200px] flex-1 items-center gap-3">
                          <PlatformLogo
                            platformId={account.platformId}
                            platformName={account.platformName}
                            size={24}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium text-ink">
                                {account.platformName} · {account.alias}
                              </span>
                              {account.isDefault && (
                                <span className="text-xs text-accent-deep">默认</span>
                              )}
                            </div>
                            {account.lastError && (
                              <p className="mt-1 truncate text-xs text-err">{account.lastError}</p>
                            )}
                          </div>
                        </div>

                        {/* Identity */}
                        <div className="min-w-[180px] flex-1">
                          <div className="truncate text-sm text-ink-secondary">
                            {account.nickname && account.uid
                              ? `${account.nickname} · ${account.uid}`
                              : verifiedIdentity || "未验证身份"}
                          </div>
                          <div className="text-xs text-ink-muted">
                            {AUTH_METHOD_LABEL[account.authMode] ?? account.authMode} ·{" "}
                            {formatCheckedAt(account.lastCheckedAt)}
                          </div>
                        </div>

                        {/* Capabilities Summary */}
                        <div className="hidden min-w-[160px] text-xs text-ink-muted xl:block">
                          {capabilitySummary(account)}
                        </div>

                        {/* Status */}
                        <div className="w-28 shrink-0">
                          <StatusText tone={status.tone}>{status.label}</StatusText>
                        </div>

                        {/* Actions */}
                        <div className="relative flex shrink-0 items-center gap-1">
                          {!disabled && account.status !== "ACTIVE" ? (
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleBeginAuth(account)}
                            >
                              {account.status === "UNAUTHORIZED" ? "验证身份" : "重新授权"}
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy || disabled}
                              onClick={() => void handleCheck(account)}
                            >
                              检测状态
                            </Button>
                          )}

                          <button
                            type="button"
                            aria-label={`更多操作 ${account.platformName} ${account.alias}`}
                            aria-expanded={menuOpen}
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenMenuId(menuOpen ? null : account.id);
                            }}
                            className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
                          >
                            <MoreHorizontal size={15} />
                          </button>

                          {menuOpen && (
                            <div
                              onClick={(event) => event.stopPropagation()}
                              className="absolute top-full right-0 z-30 mt-1 w-36 border border-line-strong bg-surface p-1 shadow-overlay"
                            >
                              <button
                                type="button"
                                disabled={busy || disabled}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void handleCheck(account);
                                }}
                                className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-45"
                              >
                                检测状态
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  openEdit(account);
                                }}
                                className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-ink-secondary hover:bg-hover hover:text-ink"
                              >
                                编辑设置
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void handlePreviewDelete(account);
                                }}
                                className="flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-sm text-err hover:bg-hover disabled:opacity-45"
                              >
                                删除账号
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        <section className="space-y-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-md font-medium text-ink">支持平台目录</h2>
            <span className="text-xs text-ink-muted">{visibleCatalog.length}</span>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {visibleCatalog.map((platform) => {
              const availableMethods = platform.authMethods.filter((method) => method.available);
              return (
                <div
                  key={platform.id}
                  className="flex flex-wrap items-center gap-4 px-3 py-3 transition-colors hover:bg-hover/40"
                >
                  <div className="flex min-w-[200px] flex-1 items-center gap-3">
                    <PlatformLogo platformId={platform.id} platformName={platform.name} size={20} />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">{platform.name}</div>
                      <div className="text-xs text-ink-muted">
                        {platform.categoryLabel} · {platform.contentFormats}
                      </div>
                    </div>
                  </div>
                  <div className="min-w-[220px] flex-1 text-xs text-ink-secondary">
                    {availableMethods.length > 0
                      ? availableMethods.map((method) => method.label).join("、")
                      : "暂无可用自动认证方式"}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setAddPlatformId(platform.id);
                      setAddAlias("");
                    }}
                  >
                    添加
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      {showCreatorCenters && <CreatorCentersPanel />}

      {addPlatformId && selectedPlatform && (
        <ModalShell label="添加平台账号" onClose={() => setAddPlatformId(null)}>
          <CloseButton onClick={() => setAddPlatformId(null)} />
          <h2 className="text-md font-medium text-ink">添加平台账号</h2>
          <form className="mt-4 space-y-4" onSubmit={handleCreate}>
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="add-platform" className="text-sm text-ink-secondary">
                平台
              </label>
              <Select
                id="add-platform"
                size="md"
                value={addPlatformId}
                onChange={(event) => setAddPlatformId(event.target.value)}
                className="w-full"
              >
                {catalog.map((platform) => (
                  <option key={platform.id} value={platform.id}>
                    {platform.name} · {platform.categoryLabel}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="add-alias" className="text-sm text-ink-secondary">
                账号别名
              </label>
              <TextInput
                id="add-alias"
                size="md"
                autoFocus
                value={addAlias}
                maxLength={80}
                onChange={(event) => setAddAlias(event.target.value)}
                placeholder="例如：技术主号"
                className="w-full"
              />
            </div>
            <div className="border-t border-line pt-3">
              <span className="text-xs text-ink-muted">可用认证方式</span>
              <div className="mt-2 space-y-1">
                {selectedPlatform.authMethods.map((method) => (
                  <p key={method.method} className="text-xs text-ink-secondary">
                    {method.available ? "可用" : "未开放"} · {method.label}
                    {!method.available && method.reason ? `：${method.reason}` : ""}
                  </p>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="md" onClick={() => setAddPlatformId(null)}>
                取消
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={!addAlias.trim()}>
                添加账号
              </Button>
            </div>
          </form>
        </ModalShell>
      )}

      {editState && (
        <ModalShell label="编辑平台账号" onClose={() => setEditState(null)} width="460px">
          <CloseButton onClick={() => setEditState(null)} />
          <h2 className="text-md font-medium text-ink">编辑账号设置</h2>
          <form className="mt-4 space-y-4" onSubmit={handleUpdate}>
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="edit-alias" className="text-sm text-ink-secondary">
                账号别名
              </label>
              <TextInput
                id="edit-alias"
                size="md"
                autoFocus
                value={editState.alias}
                maxLength={80}
                onChange={(event) => setEditState({ ...editState, alias: event.target.value })}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <span className="text-sm text-ink-secondary">会话容器</span>
              <span className="truncate text-xs text-ink-muted">
                {editState.profileId ?? "独立容器"}
              </span>
            </div>

            <div className="divide-y divide-line border-y border-line">
              <label className="flex cursor-pointer items-center justify-between py-3">
                <span>
                  <span className="block text-sm font-medium text-ink">启用账号</span>
                  <span className="text-xs text-ink-muted">禁用会暂停依赖该账号的任务</span>
                </span>
                <input
                  type="checkbox"
                  checked={editState.enabled}
                  onChange={(event) => setEditState({ ...editState, enabled: event.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between py-3">
                <span>
                  <span className="block text-sm font-medium text-ink">设为该平台默认账号</span>
                  <span className="text-xs text-ink-muted">同一平台只保留一个默认账号</span>
                </span>
                <input
                  type="checkbox"
                  disabled={!editState.enabled}
                  checked={editState.isDefault}
                  onChange={(event) =>
                    setEditState({ ...editState, isDefault: event.target.checked })
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setEditState(null)}>
                取消
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!editState.alias.trim() || busyAccountId === editState.accountId}
              >
                保存设置
              </Button>
            </div>
          </form>
        </ModalShell>
      )}

      {authState && authAccount && (
        <ModalShell label="验证平台身份" onClose={() => void closeAuth()} width="540px">
          <CloseButton onClick={() => void closeAuth()} />
          <h2 className="text-md font-medium text-ink">
            验证 {authAccount.platformName} · {authAccount.alias}
          </h2>
          <ol className="mt-4 space-y-2 border-y border-line py-3">
            {authState.challenge.manualSteps.map((step, index) => (
              <li key={step} className="flex gap-2 text-xs text-ink-secondary">
                <span className="text-ink-muted">{index + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleOpenExternal(authState.challenge.loginUrl)}
            >
              打开平台登录页
            </Button>
          </div>
          <form className="mt-4 space-y-4" onSubmit={handleCompleteAuth}>
            <div>
              <label
                htmlFor="auth-credential"
                className="mb-2 block text-xs font-medium text-ink-secondary"
              >
                {authState.challenge.credentialLabel}
              </label>
              <TextInput
                id="auth-credential"
                size="md"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={credential}
                onChange={(event) => setCredential(event.target.value)}
                placeholder="粘贴完整 Cookie，例如 SESSDATA=..."
                className="w-full"
              />
              <p className="mt-2 text-xs text-ink-muted">{authState.challenge.credentialHelp}</p>
            </div>
            {authError && <p className="text-xs text-err">{authError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => void closeAuth()}>
                取消
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!credential.trim() || authBusy}
              >
                {authBusy ? "正在校验..." : "校验身份并保存会话"}
              </Button>
            </div>
          </form>
        </ModalShell>
      )}

      {manualPrompt && (
        <ModalShell label="平台人工流程" onClose={() => setManualPrompt(null)} width="500px">
          <CloseButton onClick={() => setManualPrompt(null)} />
          <h2 className="text-md font-medium text-ink">{manualPrompt.title}</h2>
          <ol className="mt-4 space-y-2 border-y border-line py-3">
            {manualPrompt.steps.map((step, index) => (
              <li key={step} className="flex gap-2 text-xs text-ink-secondary">
                <span className="text-ink-muted">{index + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex justify-end gap-2">
            {manualPrompt.loginUrl && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => void handleOpenExternal(manualPrompt.loginUrl)}
              >
                打开平台页面
              </Button>
            )}
            <Button variant="primary" size="md" onClick={() => setManualPrompt(null)}>
              我知道了
            </Button>
          </div>
        </ModalShell>
      )}

      {deleteState && (
        <ModalShell label="删除平台账号" onClose={() => setDeleteState(null)} width="520px">
          <CloseButton onClick={() => setDeleteState(null)} />
          <h2 className="text-md font-medium text-ink">
            删除 {deleteState.preview.platformName} · {deleteState.preview.alias}
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            删除前请逐项确认删除范围；历史作品和本地主稿保留。
          </p>
          <div className="mt-4 divide-y divide-line border-y border-line">
            <label className="flex cursor-pointer items-start gap-3 py-3">
              <input
                type="checkbox"
                checked={deleteState.credentials}
                onChange={(event) =>
                  setDeleteState({ ...deleteState, credentials: event.target.checked })
                }
                className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>
                <span className="block text-sm font-medium text-ink">
                  删除系统 Keychain 中的会话凭据
                </span>
                <span className="text-xs text-ink-muted">不会影响同平台其他账号</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 py-3">
              <input
                type="checkbox"
                checked={deleteState.sessions}
                onChange={(event) =>
                  setDeleteState({ ...deleteState, sessions: event.target.checked })
                }
                className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">删除该账号的隔离会话容器</span>
                <span className="block break-all text-xs text-ink-muted">
                  {deleteState.preview.willDeleteSessionProfile}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 py-3">
              <input
                type="checkbox"
                checked={deleteState.historyRetainedUnderstood}
                onChange={(event) =>
                  setDeleteState({
                    ...deleteState,
                    historyRetainedUnderstood: event.target.checked,
                  })
                }
                className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>
                <span className="block text-sm font-medium text-ink">保留历史作品记录</span>
                <span className="text-xs text-ink-muted">
                  将保留 {deleteState.preview.retainedHistoryCount} 条作品记录并解除账号关联
                </span>
              </span>
            </label>
          </div>
          {deleteState.preview.retainedData.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-ink-muted">
              {deleteState.preview.retainedData.map((item) => (
                <li key={item}>保留：{item}</li>
              ))}
            </ul>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setDeleteState(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={
                !deleteState.credentials ||
                !deleteState.sessions ||
                !deleteState.historyRetainedUnderstood ||
                busyAccountId === deleteState.accountId
              }
              onClick={() => void handleDelete()}
            >
              确认删除账号
            </Button>
          </div>
        </ModalShell>
      )}
    </main>
  );
}
