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
        <div className="m3-dialog fixed top-5 left-1/2 z-40 flex max-w-[640px] -translate-x-1/2 items-center gap-3 rounded-md bg-err-container px-4 py-3 text-xs text-err">
          <AlertTriangle size={14} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold">保存失败：</span>
            <span className="break-words">{saveError}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void save()}>
            重试保存
          </Button>
        </div>
      )}

      {/* Draft picker */}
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
              <div className="space-y-6 text-center">
                <div className="space-y-1.5">
                  <p className="text-lg font-semibold tracking-[-0.015em] text-ink">
                    选择内容形态开始创建主稿
                  </p>
                  <p className="text-sm text-ink-secondary">
                    一份本地主稿可派生为多平台适配版本
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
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
                        className="panel group flex min-w-36 cursor-pointer flex-col items-center gap-3.5 px-6 py-7 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:bg-surface-soft hover:shadow-elevation-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                        onClick={() => openCreation(item.kind)}
                      >
                        <span className="m3-icon-badge h-12 w-12 rounded-md transition-colors group-hover:bg-accent group-hover:text-accent-on">
                          <Icon size={24} strokeWidth={1.7} />
                        </span>
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Document tools */}
      <StudioInspector {...studioInspector} />
    </div>
  );
}
