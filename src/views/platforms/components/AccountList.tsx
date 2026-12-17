import { Button } from "../../../components/Button";
import { MoreHorizontal } from "../../../components/Icons";
import { PlatformLogo } from "../../../features/platform/PlatformLogo";
import { StatusText } from "../../../components/StatusText";
import {
  ACCOUNT_STATUS_META,
  AUTH_METHOD_LABEL,
  formatCheckedAt,
  capabilitySummary,
} from "../model";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["accountList"];

export function AccountList({
  catalog,
  accounts,
  setAddPlatformId,
  setAddAlias,
  busyAccountId,
  openMenuId,
  setOpenMenuId,
  visibleGroups,
  openEdit,
  handleCheck,
  handleBeginAuth,
  handlePreviewDelete,
}: Props) {
  return accounts.length === 0 ? (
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
  );
}
