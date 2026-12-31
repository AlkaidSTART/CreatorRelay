import { useLocation, useNavigate } from "react-router";
import { create } from "zustand";
import { useCreatorCenterStore } from "@/stores/creatorCenterStore";
import { PlatformLogo } from "@/features/platform/PlatformLogo";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { ArrowLeft, ArrowRight, Globe, LockKeyhole, Plus, Upload, RotateCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Tab = { id: string; title: string; origin: string };
type Frame = { id: string; data: string; width: number; height: number };
type View = { generation: string; preferred: string; tabs?: Tab[]; frame?: Frame };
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
  const visible = pathname === "/browser";
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false,
      timeout = 0;
    if (!visible) useBrowser.setState({ view: null, picker: false, error: "" });
    async function poll() {
      const { selected, generation, picker } = useBrowser.getState();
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
          useBrowser.setState({
            generation: next.generation,
            selected: next.preferred,
            view: null,
            picker: false,
            error: "",
          });
          if (!visible) void navigate("/browser");
        } else if (visible && !picker) {
          useBrowser.setState((state) => ({
            view: next,
            selected: next.frame?.id || selected,
            error: state.error.startsWith("连接中") ? "" : state.error,
          }));
        }
      } catch (e) {
        if (!disposed && visible) setError("连接中 · " + String(e));
      } finally {
        if (!disposed)
          timeout = window.setTimeout(
            poll,
            visible && useBrowser.getState().generation && !picker ? 75 : 350,
          );
      }
    }
    void poll();
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
    };
  }, [navigate, visible]);
  return null;
}

function PlatformPicker() {
  const { links, initialize, error } = useCreatorCenterStore();
  const [busy, setBusy] = useState("");
  useEffect(() => {
    void initialize();
  }, [initialize]);
  async function open(platformId: string) {
    if (!isTauri()) return setError("请在 CreatorRelay 桌面版中使用内置浏览器");
    setBusy(platformId);
    setError("");
    try {
      await invoke("open_platform", { platformId });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="flex min-h-0 flex-1 overflow-auto px-8 py-10">
      <div className="m-auto w-full max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">打开平台后台</h1>
        <p className="mt-2 mb-7 text-sm text-ink-secondary">
          选择平台在这里登录或操作。切换到其他页面时，浏览器会保留已打开的标签页。
        </p>
        {error && <p className="mb-3 text-err">{error}</p>}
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
  const keyboard = useRef<HTMLTextAreaElement>(null);
  const { view, error, picker, generation } = useBrowser();
  const queue = useRef(Promise.resolve());
  const lastMove = useRef(0);
  const composing = useRef(false);
  const active = view?.tabs?.find((t) => t.id === view.frame?.id);
  const frame = view?.frame;
  function send(input: Record<string, unknown>, tab = active) {
    if (!tab) return;
    queue.current = queue.current
      .then(() => invoke<void>("browser_input", { id: tab.id, origin: tab.origin, input }))
      .catch((e) => setError(String(e)));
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
    if (!frame || !w || !h || x < 0 || x > w || y < 0 || y > h) return;
    return { x: (x * frame.width) / w, y: (y * frame.height) / h };
  }
  function mouse(e: React.PointerEvent<HTMLImageElement>, phase: string) {
    if (phase === "mouseMoved") {
      if (performance.now() - lastMove.current < 65) return;
      lastMove.current = performance.now();
    } else if (e.button !== 0) return;
    const pos = point(e);
    if (!pos) return;
    if (phase === "mousePressed") {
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
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
        <Globe size={17} />
        <strong className="mr-3 text-sm">Moltskin</strong>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {view?.tabs?.map((t) => (
            <button
              key={t.id}
              title={t.origin}
              className={`max-w-60 min-w-24 truncate rounded-lg px-3 py-2 text-left text-xs ${active?.id === t.id ? "bg-secondary-container text-on-secondary-container" : "text-ink-secondary hover:bg-surface-soft"}`}
              onClick={() => {
                useBrowser.setState({
                  selected: t.id,
                  view: { ...view, frame: undefined },
                  picker: false,
                  error: "",
                });
                send({ kind: "activate" }, t);
              }}
            >
              {t.title || t.origin}
            </button>
          ))}
        </div>
        {generation && (
          <button
            className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs hover:bg-surface-soft"
            onClick={() => useBrowser.setState({ picker: !picker, error: "" })}
          >
            {picker ? (
              <>
                <ArrowLeft size={16} />
                返回网页
              </>
            ) : (
              <>
                <Plus size={16} />
                打开平台
              </>
            )}
          </button>
        )}
      </div>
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
            <div className="mx-2 flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-surface-soft px-3 py-1.5 text-xs">
              {active && <LockKeyhole size={13} />}
              <span className="truncate">{active?.origin || "等待平台页面"}</span>
            </div>
            <button
              className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg hover:bg-surface-soft"
              disabled={!active}
              onClick={() => {
                if (active) {
                  setError("");
                  void invoke("browser_pick_files", { id: active.id, origin: active.origin }).catch(
                    (e) => setError(String(e)),
                  );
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
                if ((view?.tabs?.length ?? 0) <= 1) {
                  void invoke("creator_browser_stop")
                    .then(() =>
                      useBrowser.setState({ generation: "", selected: "", view: null, error: "" }),
                    )
                    .catch((e) => setError(String(e)));
                } else send({ kind: "close" });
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
            {frame ? (
              <img
                alt="Moltskin 当前网页"
                draggable={false}
                className="h-full w-full touch-none select-none object-contain"
                src={"data:image/jpeg;base64," + frame.data}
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
