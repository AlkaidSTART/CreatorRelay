import { EditorToolbar } from "./components/EditorToolbar";
import { PlatformStrip } from "./components/PlatformStrip";
import { WritingCanvas } from "./components/WritingCanvas";
import { EditorFooter } from "./components/EditorFooter";
import { DocumentDrawer } from "./components/DocumentDrawer";
import "./StudioPage.css";
import { useClassicStudio } from "./hooks/useClassicStudio";

export function StudioPage() {
  const {
    saveState,
    recentExternalChange,
    resolveExternalChange,
    editorToolbar,
    platformStrip,
    writingCanvas,
    editorFooter,
    documentDrawer,
  } = useClassicStudio();
  return (
    <div className="flex h-full w-full overflow-hidden bg-surface-soft">
      {recentExternalChange && (
        <div className="fixed top-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-warn/30 bg-warn-container px-4 py-2.5 text-xs text-warn shadow-overlay">
          <span>检测到外部修改：{recentExternalChange}</span>
          <button
            type="button"
            onClick={() => void resolveExternalChange("reload")}
            className="rounded-lg bg-warn/15 px-2.5 py-1 font-medium hover:bg-warn/25"
          >
            载入磁盘版本
          </button>
          <button
            type="button"
            disabled={saveState === "saving" || saveState === "error"}
            onClick={() => void resolveExternalChange("keep")}
            className="rounded-lg border border-warn/35 bg-surface/60 px-2.5 py-1 font-medium hover:bg-surface disabled:opacity-50"
          >
            保留我的草稿
          </button>
        </div>
      )}
      {/* Center Distraction-Free Writing Area */}
      <main className="flex min-w-0 flex-1 flex-col bg-surface-soft">
        {/* Single Unified Header Toolbar */}
        <EditorToolbar {...editorToolbar} />

        {/* Subtle Multi-Platform Relay Strip */}
        <PlatformStrip {...platformStrip} />

        {/* Writing Canvas */}
        <WritingCanvas {...writingCanvas} />

        {/* Minimal Footer Status Bar */}
        <EditorFooter {...editorFooter} />
      </main>

      {/* Right On-Demand Slide-Over Drawer (Info / History) */}
      <DocumentDrawer {...documentDrawer} />
    </div>
  );
}
