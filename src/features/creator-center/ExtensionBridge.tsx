import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { Copy } from "@/components/Icons";
import { Select } from "@/components/Select";
import { StatusText } from "@/components/StatusText";
import { usePlatformStore } from "@/stores";
import type { PlatformAccountItem } from "@/types/platform";
import { type ExtensionBridgeStatus, useExtensionBridge } from "./extensionBridgeClient";

function statusMeta(state?: ExtensionBridgeStatus): {
  tone: "ok" | "warn" | "muted";
  label: string;
} {
  if (!state) return { tone: "muted", label: "检测中" };
  if (!state.paired) return { tone: "muted", label: "未配对" };
  if (!state.online) return { tone: "warn", label: "离线" };
  if (state.pending) return { tone: "warn", label: "等待回传" };
  if (state.expired) return { tone: "warn", label: "验证超时，请重试" };
  if (state.verified) return { tone: "ok", label: "页面已验证" };
  return { tone: "ok", label: "已连接" };
}

export function ExtensionBridge() {
  const navigate = useNavigate();
  const accounts = usePlatformStore((state) => state.accounts);
  const initializeAccounts = usePlatformStore((state) => state.initialize);
  const xhsAccounts = accounts.filter(
    (account: PlatformAccountItem) => account.platformId === "xiaohongshu",
  );
  const { status: state, error, setError, runAction } = useExtensionBridge(3000);
  const [accountId, setAccountId] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const boundAccount = state?.identity?.uid
    ? xhsAccounts.find((account) => account.uid === state.identity?.uid)
    : undefined;
  const readyToCollapse = Boolean(
    state?.paired &&
    state.online &&
    state.verified &&
    state.identity?.confirmed &&
    boundAccount &&
    !code,
  );
  const showDetails = expanded || !readyToCollapse;
  const badge = statusMeta(state);

  useEffect(() => {
    if (boundAccount && !accountId) setAccountId(boundAccount.id);
  }, [accountId, boundAccount]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("复制失败，请手动选择配对码复制");
    }
  }

  async function run(action: string) {
    const result = await runAction(action);
    if (!result) return;
    if (action === "pair" && "code" in result) {
      setCode(result.code);
      setExpanded(true);
      return;
    }
    if ("paired" in result) {
      if (action.startsWith("bind_identity:")) await initializeAccounts(true);
      if (result.paired || action === "revoke") setCode("");
    }
  }

  useEffect(() => {
    if (code) {
      const timer = setTimeout(() => setCode(""), 180000);
      return () => clearTimeout(timer);
    }
  }, [code]);

  return (
    <section id="extension-bridge" className="scroll-mt-4 space-y-3 border-b border-line pb-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-[220px]">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">浏览器插件连接</h2>
          {readyToCollapse && !showDetails ? (
            <p className="mt-1 text-xs leading-5 text-ink-secondary">
              已绑定 {boundAccount?.alias}（{state?.identity?.nickname || "小红书"} · ID{" "}
              {state?.identity?.uid}）
              {state?.verified
                ? ` · 最近验证 ${new Date(state.verified * 1000).toLocaleString()}`
                : ""}
              {!state?.operations && (
                <span className="text-warn"> · 身份确认已超过 5 分钟，操作前需在扩展重新识别</span>
              )}
            </p>
          ) : (
            <p className="mt-1 max-w-xl text-xs leading-5 text-ink-secondary">
              将 Chrome 或 Edge 扩展连接到 CreatorRelay；小红书暂无法通过 OS
              获取登录状态，需通过浏览器插件配对并确认账号。
            </p>
          )}
        </div>

        <StatusText tone={badge.tone} variant="plain">
          {badge.label}
        </StatusText>

        {readyToCollapse && (
          <Button variant="secondary" size="sm" onClick={() => setExpanded((open) => !open)}>
            {expanded ? "收起" : "管理连接"}
          </Button>
        )}

        {showDetails &&
          (code || (state?.paired && state.online) ? (
            <Button size="sm" onClick={() => void run("revoke")}>
              撤销配对
            </Button>
          ) : state?.paired ? (
            <Button size="sm" onClick={() => void run("pair")}>
              重新配对
            </Button>
          ) : (
            <Button size="sm" onClick={() => void run("pair")}>
              生成配对码
            </Button>
          ))}
      </div>

      {showDetails && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-secondary">
              验证按钮会打开扩展自带测试页，确认回传链路正常。
              {state?.verified && " 最近验证 " + new Date(state.verified * 1000).toLocaleString()}
            </p>
            <Button
              size="sm"
              disabled={!state?.online || state.pending}
              onClick={() => void run("probe")}
            >
              验证测试页
            </Button>
          </div>

          {code && (
            <div className="flex flex-wrap items-center gap-2 border-l-2 border-accent bg-surface-soft/50 px-4 py-3">
              <code className="min-w-0 flex-1 select-text break-all text-sm">{code}</code>
              <Button size="sm" onClick={() => void copyCode()}>
                {!copied && <Copy size={14} />}
                {copied ? "已复制" : "复制配对码"}
              </Button>
              <p className="w-full text-xs text-ink-secondary">
                在 Chrome 或 Edge 的 CreatorRelay Bridge 弹窗粘贴此码。3 分钟内有效。
              </p>
            </div>
          )}

          {state?.identity && (
            <div className="border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-ink">识别到的小红书账号</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    {state.identity.nickname || "未读取昵称"} · ID {state.identity.uid}
                    {boundAccount ? ` · 已绑定「${boundAccount.alias}」` : ""}
                  </p>
                </div>
                {!state.identity.confirmed ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      void run(`confirm_identity:${state.identity?.uid}:${state.identity?.seen}`)
                    }
                  >
                    确认是当前账号
                  </Button>
                ) : (
                  <StatusText tone="ok" variant="plain">
                    已确认
                  </StatusText>
                )}
              </div>

              {state.identity.confirmed && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Select
                    size="sm"
                    className="min-w-48"
                    value={accountId}
                    onChange={(event) => setAccountId(event.target.value)}
                    aria-label="选择要绑定的小红书账号记录"
                  >
                    <option value="">选择 CreatorRelay 账号记录</option>
                    {xhsAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.alias}
                        {account.uid ? ` · ${account.uid}` : ""}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    disabled={!accountId}
                    onClick={() => void run(`bind_identity:${state.identity?.uid}:${accountId}`)}
                  >
                    {boundAccount && boundAccount.id === accountId ? "重新绑定" : "绑定账号 ID"}
                  </Button>
                </div>
              )}

              <p className="mt-2 text-xs text-ink-secondary">
                切换小红书账号后请重新识别并确认。绑定允许在本工作区逐次确认只读回传，不开通官方接口或自动发布。
              </p>
            </div>
          )}

          {state?.identity?.confirmed && !state?.operations && (
            <p className="text-xs text-ink-secondary">
              请验证测试页，并在五分钟内识别、确认和绑定已启用的小红书记录。
            </p>
          )}
        </>
      )}

      {boundAccount && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          <span>扩展操作已按职责拆分：</span>
          <button
            type="button"
            className="cursor-pointer font-medium text-accent hover:underline"
            onClick={() => navigate("/publishing")}
          >
            前往发布中心填稿与核对
          </button>
          <button
            type="button"
            className="cursor-pointer font-medium text-accent hover:underline"
            onClick={() => navigate("/content")}
          >
            前往内容中心同步笔记
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-err">
          {error}
        </p>
      )}
    </section>
  );
}
