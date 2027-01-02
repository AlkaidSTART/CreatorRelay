import { Button } from "@/components/Button";
import { MoreHorizontal } from "@/components/Icons";
import { PlatformLogo } from "@/features/platform/PlatformLogo";
import { StatusText } from "@/components/StatusText";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ACCOUNT_STATUS_META,
  AUTH_METHOD_LABEL,
  formatCheckedAt,
  capabilitySummary,
} from "../model";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["accountList"];

export function AccountList({
  browserStates,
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
  handleBrowserAccount,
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
    <div className="space-y-9">
      {visibleGroups.map((group) => (
        <section key={group.id} className="space-y-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
              {group.label}
            </h2>
            <span className="text-xs font-medium tabular-nums text-ink-muted">
              {group.accounts.length}
            </span>
          </div>

          <div className="divide-y divide-line border-t border-b border-line">
            {group.accounts.map((account) => {
              const session = browserStates[account.id];
              const status = session ?? ACCOUNT_STATUS_META[account.status];
              const disabled = account.enabled === false;
              const busy = busyAccountId === account.id;
              const verifiedIdentity = account.nickname || account.uid;
              const menuOpen = openMenuId === account.id;
              const isXhsMissingOsCred =
                account.platformId === "xiaohongshu" &&
                account.authMode === "manual" &&
                Boolean(account.lastError?.includes("未找到安全的平台会话凭据"));
              const hasIssue = Boolean(account.lastError) && !isXhsMissingOsCred;

              return (
                <div
                  key={account.id}
                  className={`group relative flex flex-wrap items-center gap-4 py-4 transition-colors hover:bg-hover/35 ${
                    hasIssue ? "border-l-2 border-err bg-err-container/15 pl-3.5 pr-2" : "px-2"
                  }`}
                >
                  {/* Icon + Platform & Alias */}
                  <div className="flex min-w-[200px] flex-1 items-center gap-3.5">
                    <PlatformLogo
                      platformId={account.platformId}
                      platformName={account.platformName}
                      size={22}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">
                          {account.platformName} · {account.alias}
                        </span>
                        {account.isDefault && (
                          <span className="text-xs font-medium text-accent">默认</span>
                        )}
                      </div>
                      {hasIssue && (
                        <p className="mt-1 truncate text-xs text-err">{account.lastError}</p>
                      )}
                    </div>
                  </div>

                  {/* Identity */}
                  <div className="min-w-[180px] flex-1">
                    <div className="truncate text-sm text-ink-secondary">
                      {session && "identity" in session
                        ? session.identity
                        : account.nickname && account.uid
                          ? `${account.nickname} · ${account.uid}`
                          : verifiedIdentity || "未验证身份"}
                    </div>
                    <div className="text-xs text-ink-muted">
                      {session?.detail ?? (
                        <>
                          {AUTH_METHOD_LABEL[account.authMode] ?? account.authMode} ·{" "}
                          {formatCheckedAt(account.lastCheckedAt)}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Capabilities Summary */}
                  <div className="hidden min-w-[160px] text-xs text-ink-muted xl:block">
                    {capabilitySummary(account)}
                  </div>

                  {/* Status */}
                  <div className="min-w-24 shrink-0">
                    <StatusText tone={status.tone} variant="plain">
                      {status.label}
                    </StatusText>
                  </div>

                  {/* Actions */}
                  <div className="relative flex shrink-0 items-center gap-1">
                    {!disabled && (session || account.status !== "ACTIVE") ? (
                      account.platformId === "xiaohongshu" ? (
                        <Button
                          variant={account.uid ? "secondary" : "primary"}
                          size="sm"
                          disabled={busy}
                          onClick={() => handleBrowserAccount(account)}
                        >
                          {account.uid
                            ? "核对账号"
                            : session && "identity" in session
                              ? "确认绑定"
                              : "登录与绑定"}
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleBeginAuth(account)}
                        >
                          {account.status === "UNAUTHORIZED" ? "验证身份" : "重新授权"}
                        </Button>
                      )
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

                    <DropdownMenu
                      open={menuOpen}
                      onOpenChange={(open) => setOpenMenuId(open ? account.id : null)}
                    >
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`更多操作 ${account.platformName} ${account.alias}`}
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink"
                        >
                          <MoreHorizontal size={16} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-40">
                        {account.platformId !== "xiaohongshu" && (
                          <DropdownMenuItem
                            disabled={busy || disabled}
                            onSelect={() => void handleBrowserAccount(account)}
                          >
                            {account.uid ? "核对浏览器账号" : "绑定浏览器账号"}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          disabled={busy || disabled}
                          onSelect={() => void handleCheck(account)}
                        >
                          检测状态
                        </DropdownMenuItem>
                        {account.platformId === "xiaohongshu" && (
                          <DropdownMenuItem
                            disabled={busy}
                            onSelect={() => void handleBeginAuth(account)}
                          >
                            人工流程说明
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => openEdit(account)}>
                          编辑设置
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          disabled={busy}
                          onSelect={() => void handlePreviewDelete(account)}
                          className="text-err data-[highlighted]:bg-err-container/70 data-[highlighted]:text-err"
                        >
                          删除账号
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
