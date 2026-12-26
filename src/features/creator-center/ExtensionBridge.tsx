import { invoke } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";
import { Button } from "../../components/Button";
type Status = {
  paired: boolean;
  online: boolean;
  pending: boolean;
  expired: boolean;
  verified: number | null;
};
export function ExtensionBridge() {
  const [state, setState] = useState<Status>();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  async function run(action: string) {
    try {
      if (action !== "status") setError("");
      if (action === "pair") {
        const result = await invoke<{ code: string }>("extension_control", { action });
        setCode(result.code);
        return run("status");
      }
      const next = await invoke<Status>("extension_control", { action });
      setState(next);
      if (next.paired || action === "revoke") setCode("");
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    void run("status");
    const timer = setInterval(() => void run("status"), 3000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (code) {
      const timer = setTimeout(() => setCode(""), 180000);
      return () => clearTimeout(timer);
    }
  }, [code]);
  return (
    <section className="space-y-2 border-b border-line pb-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-md font-medium text-ink">日常浏览器回传</h2>
        <span className="mr-auto text-xs text-ink-secondary">
          {!state
            ? "检测中"
            : !state.paired
              ? "未配对"
              : !state.online
                ? "离线"
                : state.pending
                  ? "等待回传"
                  : state.expired
                    ? "验证超时，请重试"
                    : state.verified
                      ? "页面已验证"
                      : "已连接"}
        </span>
        {state?.paired || code ? (
          <Button size="sm" onClick={() => void run("revoke")}>
            撤销配对
          </Button>
        ) : (
          <Button size="sm" onClick={() => void run("pair")}>
            生成配对码
          </Button>
        )}
        <Button
          size="sm"
          disabled={!state?.online || state.pending}
          onClick={() => void run("probe")}
        >
          验证测试页
        </Button>
      </div>
      <p className="text-xs text-ink-secondary">
        仅测试 Chrome / Edge 扩展通信，不读取平台账号。
        {state?.verified && "最近验证 " + new Date(state.verified * 1000).toLocaleString()}
      </p>
      {code && (
        <p className="select-text text-sm">
          在 CreatorRelay Bridge 扩展中粘贴此码，3 分钟内有效。<code>{code}</code>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
