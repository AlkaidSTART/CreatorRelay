import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { ArrowLeft } from "lucide-react";
import { useBrowser, setError, type View } from "./browserStore";

export const BrowserWorkspace = lazy(() =>
  import("./BrowserWorkspace").then((m) => ({ default: m.BrowserWorkspace })),
);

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
        <Suspense fallback={<span role="status">正在加载浏览器…</span>}>
          <BrowserWorkspace />
        </Suspense>
      </div>
    </div>
  ) : null;
}
