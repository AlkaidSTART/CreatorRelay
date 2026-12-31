import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  LockKeyhole,
  Minus,
  Upload,
  RotateCw,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Tab = { id: string; title: string; origin: string };
type Frame = { id: string; data: string; width: number; height: number };
type View = { generation: string; preferred: string; tabs?: Tab[]; frame?: Frame };
const tool =
  "flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-soft disabled:opacity-40 cursor-pointer";

export function BrowserWorkspace() {
  const modal = useRef<HTMLDialogElement>(null);
  const keyboard = useRef<HTMLTextAreaElement>(null);
  const selected = useRef("");
  const visible = useRef(false);
  const generation = useRef("");
  const [opened, setOpened] = useState(false);
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const queue = useRef(Promise.resolve());
  const lastMove = useRef(0);
  const composing = useRef(false);
  const active = view?.tabs?.find((t) => t.id === view.frame?.id);
  const frame = view?.frame;

  function toggle(value: boolean) {
    visible.current = value;
    setOpened(value);
    if (!value) {
      setView(null);
      setError("");
    }
  }
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let timeout = 0;
    async function poll() {
      const requested = selected.current;
      const showing = visible.current;
      try {
        const next = await invoke<View | null>("browser_view", {
          selected: requested || null,
          visible: showing,
        });
        if (disposed) return;
        setRunning(!!next);
        if (!next) {
          if (visible.current) toggle(false);
          generation.current = "";
          selected.current = "";
        } else if (next.generation !== generation.current) {
          generation.current = next.generation;
          selected.current = next.preferred;
          setView(null);
          toggle(true);
        } else if (visible.current && showing && requested === selected.current) {
          if (next.frame) selected.current = next.frame.id;
          setView(next);
          setError((prev) => (prev.startsWith("连接中") ? "" : prev));
        }
      } catch (e) {
        if (!disposed && visible.current) setError("连接中 · " + String(e));
      } finally {
        if (!disposed) timeout = window.setTimeout(poll, visible.current ? 75 : 400);
      }
    }
    void poll();
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
    };
  }, []);
  useEffect(() => {
    if (opened) {
      modal.current?.showModal();
      keyboard.current?.focus();
    } else modal.current?.close();
  }, [opened]);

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
    <>
      {running && !opened && (
        <button
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-ink px-4 py-3 text-sm text-surface shadow-lg"
          onClick={() => toggle(true)}
        >
          <Globe size={16} />
          返回 Moltskin
        </button>
      )}
      <dialog
        ref={modal}
        onCancel={(e) => {
          e.preventDefault();
          toggle(false);
        }}
        aria-label="Moltskin 浏览器"
        className="fixed inset-0 m-auto h-[96vh] max-h-none w-[97vw] max-w-none overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl backdrop:bg-black/30"
      >
        <div className="flex h-full flex-col">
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
                    selected.current = t.id;
                    setView({ ...view, frame: undefined });
                    send({ kind: "activate" }, t);
                  }}
                >
                  {t.title || t.origin}
                </button>
              ))}
            </div>
            <button
              className="flex cursor-pointer items-center gap-1 rounded-lg px-3 py-2 text-xs hover:bg-surface-soft"
              onClick={() => toggle(false)}
            >
              <Minus size={16} />
              收起并保留会话
            </button>
          </div>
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
                    .then(() => toggle(false))
                    .catch((e) => setError(String(e)));
                } else send({ kind: "close" });
              }}
            >
              <X size={16} />
            </button>
          </div>
          {error && (
            <button
              className="bg-warn-container px-4 py-2 text-left text-xs"
              onClick={() => setError("")}
            >
              {error}
            </button>
          )}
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
        </div>
      </dialog>
    </>
  );
}
