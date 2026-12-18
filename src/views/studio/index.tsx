import { Button } from "../../components/Button";
import { Film, Images, Newspaper, FileText } from "lucide-react";
import { AlertTriangle } from "../../components/Icons";
import { StudioWorkspaceOnboarding } from "./components/StudioWorkspaceEmpty";
import { ContentEditor } from "./components/ContentEditor";
import { CONTENT_KIND_META } from "../../types/content";
import { PackageList } from "./components/PackageList";
import { StudioToolbar } from "./components/StudioToolbar";
import { StudioInspector } from "./components/StudioInspector";
import { useContentStudio } from "./hooks/useContentStudio";

export function ContentStudioPage() {
  const {
    workspace,
    chooseWorkspace,
    editor,
    saveState,
    saveError,
    save,
    viewMode,
    openCreation,
    packageList,
    studioToolbar,
    studioInspector,
  } = useContentStudio();
  if (!workspace) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas p-8">
        <StudioWorkspaceOnboarding onChooseWorkspace={() => void chooseWorkspace()} />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas">
      {saveState === "error" && (
        <div className="fixed top-4 left-1/2 z-40 flex max-w-[640px] -translate-x-1/2 items-center gap-3 border border-line-strong bg-surface px-4 py-3 text-xs text-err shadow-overlay">
          <AlertTriangle size={14} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-medium">保存失败：</span>
            <span className="break-words">{saveError}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void save()}>
            重试保存
          </Button>
        </div>
      )}

      {/* Left Pane: Package List */}
      <PackageList {...packageList} />

      {/* Center Stage: Unified Document Editor */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
        {/* Toolbar */}
        <StudioToolbar {...studioToolbar} />

        {/* Document area or format picker */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {editor ? (
            <ContentEditor preview={viewMode === "preview"} />
          ) : (
            <div className="grid h-full overflow-auto place-items-center bg-canvas p-6">
              <div className="space-y-4 text-center">
                <p className="text-lg font-semibold">选择内容形态开始创建主稿</p>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {CONTENT_KIND_META.map((item) => {
                    const Icon = {
                      video: Film,
                      imageText: Images,
                      imageArticle: Newspaper,
                      article: FileText,
                    }[item.kind];
                    return (
                      <button
                        type="button"
                        key={item.kind}
                        className="panel flex min-w-28 cursor-pointer flex-col items-center gap-3 px-5 py-6 text-sm font-medium hover:border-accent hover:bg-accent-soft focus-visible:outline-accent"
                        onClick={() => openCreation(item.kind)}
                      >
                        <Icon size={26} className="text-accent" strokeWidth={1.5} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Right On-Demand Inspector Drawer */}
      <StudioInspector {...studioInspector} />
    </div>
  );
}
