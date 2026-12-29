import { Button } from "../../components/Button";
import { Film, Images, Newspaper, FileText } from "lucide-react";
import { AlertTriangle, ArrowRight } from "../../components/Icons";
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
      <div className="flex h-full items-center justify-center bg-transparent p-8">
        <StudioWorkspaceOnboarding onChooseWorkspace={() => void chooseWorkspace()} />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-transparent">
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
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface/65">
        {/* Toolbar */}
        <StudioToolbar {...studioToolbar} />

        {/* Document area or format picker */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {editor ? (
            <ContentEditor preview={viewMode === "preview"} />
          ) : (
            <div className="flex h-full overflow-auto items-center justify-center px-8 py-12">
              <div className="w-full max-w-[640px]">
                <div className="mb-8 space-y-1.5">
                  <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-ink">
                    新建一份内容主稿
                  </h1>
                  <p className="text-sm text-ink-secondary">
                    从以下内容形态开始，一次撰写即可派生多平台适配稿
                  </p>
                </div>
                <div className="divide-y divide-line border-t border-b border-line">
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
                        className="group flex w-full cursor-pointer items-center gap-4 px-2 py-4.5 text-left transition-colors hover:bg-hover/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                        onClick={() => openCreation(item.kind)}
                      >
                        <Icon
                          size={20}
                          strokeWidth={1.65}
                          className="shrink-0 text-ink-muted transition-colors group-hover:text-accent"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-semibold text-ink">{item.label}</div>
                          <div className="mt-0.5 text-xs text-ink-muted">{item.description}</div>
                        </div>
                        <ArrowRight
                          size={15}
                          className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        />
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
