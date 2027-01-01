import { Select } from "@/components/Select";
import { useLocation, useNavigate } from "react-router";
import { create } from "zustand";
import { useCreatorCenterStore } from "@/stores/creatorCenterStore";
import { PlatformLogo } from "@/features/platform/PlatformLogo";
import { usePlatformStore } from "@/stores/platformStore";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { ArrowLeft, ArrowRight, LockKeyhole, Plus, Upload, RotateCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { createInputQueue } from "./browserInput";

type Tab = {
  id: string;
  accountId: string;
  alias: string;
  platformId: string;
  title: string;
  origin: string;
};

export function EnvironmentCheck({ tab }: { tab: Tab }) {
  const [report, setReport] = useState("");
  const [busy, setBusy] = useState(false);
  async function check(network: boolean) {
    setBusy(true);
    try {
      const { id, origin, accountId } = tab;
      const result = await invoke<{ session: string; ip: string | null }>("browser_health", {
        id,
        origin,
        accountId,
        network,
      });
      setReport(
        "账号目录与标签匹配 · " + result.session + (result.ip ? " · 出口 IP " + result.ip : ""),
      );
    } catch (e) {
      setReport(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="relative text-xs">
      <button
        className="rounded-lg px-2 py-2 hover:bg-surface-soft"
        disabled={busy}
        onClick={() => (report ? setReport("") : void check(false))}
      >
        {busy ? "检查中…" : report ? "收起检查" : "环境检查"}
      </button>
      {report && (
        <div className="absolute right-0 top-full z-30 w-72 rounded-xl border border-line bg-surface p-4 leading-5 shadow-lg">
          <strong>{tab.alias} · 本次检查</strong>
          <p className="my-2 break-words" role="status">
            {report}
          </p>
          <p className="text-ink-muted">
            未设置账号独立代理。检测出口会让此浏览器访问 api64.ipify.org，服务方可见公网 IP。
          </p>
          <button className="mt-2 underline" disabled={busy} onClick={() => void check(true)}>
            检测出口 IP
          </button>
        </div>
      )}
    </div>
  );
}

type View = { generation: string; preferred: string; tabs?: Tab[]; current?: string };
const tool =
  "flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-soft disabled:opacity-40 cursor-pointer";

// Keep the target across route changes, but discard pixel data as soon as the user leaves.
const useBrowser = create<{
  selected: string;
  generation: string;
  view: View | null;
  error: string;
  picker: boolean;
}>(() => ({
  selected: "",
  generation: "",
  view: null,
  error: "",
  picker: false,
}));
const setError = (error: string) => useBrowser.setState({ error });

export function BrowserRouteListener() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [overlay, setOverlay] = useState(false);
  const inDesk = pathname === "/workbench";
  const visible = pathname === "/browser" || (inDesk && overlay);
  useEffect(() => {
    if (!inDesk) setOverlay(false);
  }, [inDesk]);
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false,
      timeout = 0;
    if (!visible) useBrowser.setState({ view: null, picker: false, error: "" });
    async function poll() {
      const { selected, generation, picker } = useBrowser.getState();
      let immediate = false;
      try {
        const next = await invoke<View | null>("browser_view", {
          selected: selected || null,
          visible: visible && !picker,
        });
        if (disposed || selected !== useBrowser.getState().selected) return;
        if (!next) {
          if (generation)
            useBrowser.setState({ selected: "", generation: "", view: null, picker: false });
        } else if (next.generation !== generation) {
          const ready = next.tabs?.some((tab) => tab.id === next.preferred);
          immediate = visible && !ready;
          useBrowser.setState({
            generation: next.generation,
            selected: next.preferred,
            view: ready ? { ...next, current: next.preferred } : null,
            picker: false,
            error: "",
          });
          if (inDesk) {
            if (next.generation !== "1") setOverlay(true);
          } else if (!visible) void navigate("/browser");
        } else if (visible && !picker) {
          useBrowser.setState((state) => ({
            view: next,
            selected: next.current || selected,
            error: state.error.startsWith("连接中") ? "" : state.error,
          }));
        }
      } catch (e) {
        if (!disposed && visible) setError("连接中 · " + String(e));
      } finally {
        if (!disposed)
          timeout = window.setTimeout(
            poll,
            immediate ? 0 : visible && useBrowser.getState().generation && !picker ? 400 : 300,
          );
      }
    }
    void poll();
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
    };
  }, [navigate, visible, inDesk]);
  return inDesk && overlay ? (
    <div className="fixed inset-0 z-[100] flex flex-col bg-surface p-3">
      <button
        className="flex items-center gap-2 self-start px-3 py-2 text-sm text-ink"
        onClick={() => setOverlay(false)}
      >
        <ArrowLeft size={16} /> 返回 AI 工作台
      </button>
      <div className="min-h-0 flex-1">
        <BrowserWorkspace />
      </div>
    </div>
  ) : null;
}

function PlatformPicker() {
  const { links, initialize, error } = useCreatorCenterStore();
  const pickerError = useBrowser((s) => s.error);
  const accounts = usePlatformStore((s) => s.accounts);
  const createAccount = usePlatformStore((s) => s.createAccount);
  const [platform, setPlatform] = useState("xiaohongshu");
  const [alias, setAlias] = useState("");
  const [busy, setBusy] = useState("");
  const [retry, setRetry] = useState<{ platformId: string; accountId: string }>();
  useEffect(() => {
    void initialize();
  }, [initialize]);
  async function open(platformId: string, accountId?: string) {
    if (!isTauri()) return setError("请在 CreatorRelay 桌面版中使用内置浏览器");
    setRetry(undefined);
    setBusy(accountId || platformId);
    setError("");
    try {
      await invoke("open_platform", { platformId, accountId });
    } catch (e) {
      if (accountId) setRetry({ platformId, accountId });
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="flex min-h-0 flex-1 overflow-auto px-8 py-10">
      <div className="m-auto w-full max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">账号浏览器</h1>
        <p className="mt-2 mb-5 text-sm text-ink-secondary">
          每个账号独立保存登录状态。同一平台的多个账号可以同时打开。
        </p>
        {(error || pickerError) && (
          <p className="mb-3 text-err">
            {error || pickerError}
            {!error && pickerError && retry && (
              <button
                type="button"
                className="ml-3 text-ink underline"
                disabled={!!busy}
                onClick={() => void open(retry.platformId, retry.accountId)}
              >
                重新连接
              </button>
            )}
          </p>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!alias.trim() || busy) return;
            if (!isTauri()) return setError("请使用桌面版添加账号");
            setRetry(undefined);
            setBusy("new");
            try {
              const account = await createAccount(platform, alias.trim());
              setAlias("");
              await open(platform, account.id);
            } catch (cause) {
              setError(String(cause));
              setBusy("");
            }
          }}
          className="mb-5 flex items-center gap-3"
        >
          <Select
            size="sm"
            contentClassName="z-[110]"
            aria-label="账号平台"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            {links.map((l) => (
              <option key={l.platformId} value={l.platformId}>
                {l.platformName}
              </option>
            ))}
          </Select>
          <input
            aria-label="账号别名"
            placeholder="账号别名，例如品牌主号"
            maxLength={40}
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2"
          />
          <button
            disabled={!!busy || !alias.trim()}
            className="rounded-lg bg-ink px-4 py-2 text-surface disabled:opacity-50"
          >
            添加账号并打开
          </button>
        </form>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {accounts
            .filter((a) => a.enabled !== false)
            .map((a) => (
              <button
                key={a.id}
                disabled={!!busy}
                onClick={() => void open(a.platformId, a.id)}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-line px-4 py-3 text-left hover:bg-surface-soft"
              >
                <PlatformLogo platformId={a.platformId} size={32} />
                <span className="min-w-0">
                  <strong className="block truncate">{a.alias}</strong>
                  <small className="text-ink-muted">
                    {busy === a.id ? "正在打开…" : a.platformName}
                  </small>
                </span>
              </button>
            ))}
        </div>
        <h2 className="mt-7 mb-3 text-sm font-medium text-ink-secondary">访客环境 · 不关联账号</h2>
        <div className="grid grid-cols-3 gap-3 xl:grid-cols-5">
          {links.map((link) => (
            <button
              key={link.platformId}
              title={link.url}
              disabled={!!busy}
              onClick={() => void open(link.platformId)}
              className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-line bg-surface px-3 py-5 text-sm font-medium transition-colors hover:border-accent hover:bg-surface-soft"
            >
              <PlatformLogo
                platformId={link.platformId}
                platformName={link.platformName}
                size={34}
              />
              {busy === link.platformId ? "正在打开…" : link.platformName}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BrowserWorkspace() {
  const selectedTab = useRef<HTMLButtonElement>(null);
  const keyboard = useRef<HTMLTextAreaElement>(null);
  const { view, error, picker, generation } = useBrowser();
  const [enqueue] = useState(() =>
    createInputQueue(
      (command) => invoke<void>("browser_input", command),
      (cause) => setError(String(cause)),
    ),
  );
  const lastMove = useRef(0);
  const composing = useRef(false);
  const active = view?.tabs?.find((t) => t.id === view.current);
  const image = useRef<HTMLImageElement>(null);
  const id = active?.id,
    accountId = active?.accountId,
    origin = active?.origin;
  useEffect(() => {
    selectedTab.current?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [id, picker, view?.tabs?.length]);
  useEffect(() => {
    if (!id || picker) return;
    const element = image.current;
    if (!element) return;
    let disposed = false,
      raf = 0,
      timer = 0,
      latest = "",
      streamKey = "";
    function detach() {
      if (streamKey) void invoke("browser_detach", { key: streamKey }).catch(() => {});
      streamKey = "";
    }
    function connect() {
      const frames = new Channel<string>();
      // Tauri Channel exposes only the onmessage setter.
      // oxlint-disable-next-line unicorn/prefer-add-event-listener
      frames.onmessage = (data) => {
        if (disposed) return;
        if (!data) {
          detach();
          timer = window.setTimeout(connect, 600);
          return;
        }
        latest = data;
        if (!raf)
          raf = requestAnimationFrame(() => {
            raf = 0;
            if (!disposed && element) element.src = "data:image/jpeg;base64," + latest;
          });
      };
      void invoke<string>("browser_stream", { id, origin, accountId, frames })
        .then((token) => {
          streamKey = token;
          if (disposed) detach();
        })
        .catch((e) => {
          if (!disposed) {
            setError(String(e));
            timer = window.setTimeout(connect, 900);
          }
        });
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      detach();
    };
  }, [id, origin, accountId, picker]);
  function send(input: Record<string, unknown>, tab = active) {
    if (!tab) return;
    void enqueue({ id: tab.id, accountId: tab.accountId, origin: tab.origin, input });
  }
  function point(e: React.MouseEvent<HTMLImageElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(
      r.width / e.currentTarget.naturalWidth,
      r.height / e.currentTarget.naturalHeight,
    );
    const w = scale * e.currentTarget.naturalWidth,
      h = scale * e.currentTarget.naturalHeight;
    const x = e.clientX - r.left - (r.width - w) / 2,
      y = e.clientY - r.top - (r.height - h) / 2;
    if (!active || !w || !h || x < 0 || x > w || y < 0 || y > h) return;
    return {
      x: (x * e.currentTarget.naturalWidth) / w,
      y: (y * e.currentTarget.naturalHeight) / h,
    };
  }
  function mouse(e: React.PointerEvent<HTMLImageElement>, phase: string) {
    if (phase === "mouseMoved") {
      if (performance.now() - lastMove.current < 28) return;
      lastMove.current = performance.now();
    } else if (e.button !== 0) return;
    const pos = point(e);
    if (!pos) return;
    if (phase === "mousePressed") {
      // Suppress the default mousedown that would blur the keyboard proxy.
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      keyboard.current?.focus({ preventScroll: true });
      setError("");
    }
    send({
      kind: "mouse",
      phase,
      ...pos,
      buttons: e.buttons & 1,
      count: phase === "mouseMoved" ? 0 : Math.max(1, e.detail),
    });
  }
  function key(e: React.KeyboardEvent<HTMLTextAreaElement>, down: boolean) {
    e.stopPropagation();
    if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") return;
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") return;
    e.preventDefault();
    send({
      kind: "key",
      key: e.key,
      code: e.code,
      down,
      vk: e.keyCode,
      modifiers: +e.altKey + 2 * Number(e.ctrlKey) + 4 * Number(e.metaKey) + 8 * Number(e.shiftKey),
    });
  }
  return (
    <section
      aria-label="Moltskin 浏览器"
      className="flex h-full min-w-0 flex-col overflow-hidden bg-surface text-ink"
    >
      {generation && picker && (
        <button
          className="m-3 flex items-center gap-1 self-start rounded-lg px-3 py-2 text-xs hover:bg-surface-soft"
          onClick={() => useBrowser.setState({ picker: false, error: "" })}
        >
          <ArrowLeft size={16} />
          返回网页
        </button>
      )}
      {error && (
        <button
          className="bg-warn-container px-4 py-2 text-left text-xs"
          onClick={() => setError("")}
        >
          {error}
        </button>
      )}
      {!generation || picker ? (
        <PlatformPicker />
      ) : (
        <>
          <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line px-3">
            {(
              [
                ["back", "后退", ArrowLeft],
                ["forward", "前进", ArrowRight],
                ["reload", "刷新", RotateCw],
              ] as const
            ).map(([kind, label, Icon]) => (
              <button
                key={kind}
                title={label}
                aria-label={label}
                disabled={!active}
                className={tool}
                onClick={() => send({ kind })}
              >
                <Icon size={16} />
              </button>
            ))}
            <div className="mx-2 flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-soft px-1 py-1 text-xs">
              {view?.tabs && view.tabs.length > 1 ? (
                <div
                  role="group"
                  aria-label="切换网页"
                  className="flex min-w-0 max-w-[70%] items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
                >
                  {view.tabs.map((tab) => {
                    const selected = tab.id === active?.id;
                    const duplicate = view.tabs?.some(
                      (other) => other.id !== tab.id && other.alias === tab.alias,
                    );
                    return (
                      <button
                        key={tab.id}
                        ref={selected ? selectedTab : null}
                        aria-pressed={selected}
                        title={tab.alias + " · " + tab.title + " · " + tab.origin}
                        className={`flex h-7 max-w-40 shrink-0 items-center gap-1.5 rounded-lg px-2.5 focus-visible:outline-offset-[-2px] ${selected ? "bg-surface text-ink font-semibold shadow-sm ring-1 ring-inset ring-line" : "text-ink-secondary hover:bg-hover"}`}
                        onClick={() => {
                          if (selected) return;
                          useBrowser.setState({
                            selected: tab.id,
                            view: { ...view, current: tab.id },
                            error: "",
                          });
                          send({ kind: "activate" }, tab);
                        }}
                      >
                        {tab.platformId && <PlatformLogo platformId={tab.platformId} size={15} />}
                        <span className="truncate">
                          {tab.alias}
                          {duplicate && " · " + (tab.title || tab.origin)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                active && <strong className="max-w-40 truncate px-2">{active.alias}</strong>
              )}
              {active && <LockKeyhole className="shrink-0" size={13} />}
              <span title={active?.origin} className="min-w-0 truncate pr-2">
                {active?.origin || "等待平台页面"}
              </span>
            </div>
            <button
              className="flex items-center gap-1 rounded-lg px-2 py-2 text-xs hover:bg-surface-soft"
              onClick={() => useBrowser.setState({ picker: true, error: "" })}
            >
              <Plus size={16} />
              打开账号
            </button>
            {active?.accountId && (
              <EnvironmentCheck
                key={JSON.stringify([active.accountId, active.id, active.origin])}
                tab={active}
              />
            )}
            <button
              className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg hover:bg-surface-soft"
              disabled={!active}
              onClick={() => {
                if (active) {
                  setError("");
                  void invoke("browser_pick_files", {
                    id: active.id,
                    accountId: active.accountId,
                    origin: active.origin,
                  }).catch((e) => setError(String(e)));
                }
              }}
            >
              <Upload size={15} />
              选择上传文件
            </button>
            <button
              className={tool}
              title="关闭当前标签页"
              aria-label="关闭当前标签页"
              disabled={!active}
              onClick={() => {
                send({ kind: "close" });
              }}
            >
              <X size={16} />
            </button>
          </div>
          <div className="relative min-h-0 flex-1 bg-surface-soft">
            <textarea
              aria-label="网页键盘输入"
              ref={keyboard}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="pointer-events-none absolute left-1/2 top-1/2 h-px w-px opacity-0"
              onKeyDown={(e) => key(e, true)}
              onKeyUp={(e) => key(e, false)}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={(e) => {
                composing.current = false;
                if (e.data) send({ kind: "text", text: e.data });
                e.currentTarget.value = "";
              }}
              onInput={(e) => {
                if (!composing.current && !(e.nativeEvent as InputEvent).isComposing) {
                  const text = e.currentTarget.value;
                  if (text) send({ kind: "text", text });
                  e.currentTarget.value = "";
                }
              }}
            />
            {active ? (
              <img
                alt="Moltskin 当前网页"
                draggable={false}
                className="h-full w-full touch-none select-none object-contain"
                key={active.id + active.origin}
                ref={image}
                onPointerDown={(e) => mouse(e, "mousePressed")}
                onPointerUp={(e) => mouse(e, "mouseReleased")}
                onPointerMove={(e) => mouse(e, "mouseMoved")}
                onContextMenu={(e) => e.preventDefault()}
                onWheel={(e) => {
                  const pos = point(e);
                  if (pos) send({ kind: "wheel", ...pos, dx: e.deltaX, dy: e.deltaY });
                }}
              />
            ) : (
              <div className="grid h-full place-items-center text-sm text-ink-secondary">
                正在连接 Moltskin…
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
