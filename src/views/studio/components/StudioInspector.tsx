import { WorkspaceDialog } from "../../../components/WorkspaceDialog";
import { X } from "../../../components/Icons";
import { AiAssistantPanel } from "./AiAssistantPanel";
import { ContentChecksPanel } from "./ContentChecksPanel";
import { PlatformDraftPanel } from "./PlatformDraftPanel";
import type { useContentStudio } from "../hooks/useContentStudio";

type Props = ReturnType<typeof useContentStudio>["studioInspector"];

export function StudioInspector({ rightTab, setRightTab }: Props) {
  return (
    rightTab && (
      <WorkspaceDialog label="主稿工具" onDismiss={() => setRightTab(null)}>
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-3">
          <span className="text-sm font-medium text-ink">
            {rightTab === "drafts"
              ? "平台适配稿"
              : rightTab === "ai"
                ? "AI 创作辅助"
                : "发布前内容检查"}
          </span>
          <button
            type="button"
            onClick={() => setRightTab(null)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted transition-colors hover:bg-hover hover:text-ink"
            aria-label="关闭右侧面板"
            title="收起工作栏"
          >
            <X size={14} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          {rightTab === "drafts" && (
            <PlatformDraftPanel onShowChecks={() => setRightTab("checks")} />
          )}
          {rightTab === "ai" && <AiAssistantPanel />}
          {rightTab === "checks" && <ContentChecksPanel />}
        </div>
      </WorkspaceDialog>
    )
  );
}
