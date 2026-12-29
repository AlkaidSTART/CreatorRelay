import { Button } from "@/components/Button";
import { Film, Images, Newspaper, FileText } from "lucide-react";
import { AlertTriangle, ArrowRight } from "@/components/Icons";
import { SopGuideBar } from "@/components/SopGuideBar";
import { StudioWorkspaceOnboarding } from "./components/StudioWorkspaceEmpty";
import { ContentEditor } from "./components/ContentEditor";
import { CONTENT_KIND_META } from "@/types/content";
import { PackageList } from "./components/PackageList";
import { StudioToolbar } from "./components/StudioToolbar";
import { StudioInspector } from "./components/StudioInspector";
import { useContentStudio } from "./hooks/useContentStudio";

export function ContentStudioPage() {
  const {
    navigate,
    workspace,
    chooseWorkspace,
    editor,
    drafts,
    draftEditor,
    draftSaveState,
    saveState,
    saveError,
    save,
    viewMode,
    openCreation,
    openDraftsPanel,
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

  const studioSopHint = !editor
    ? "第 2 步：先选择一种内容形态新建主稿。保存主稿后，再点击右上角「平台稿」派生多平台版本。"
    : saveState !== "saved"
      ? "主稿有未保存修改：先填写标题、正文与素材，等待右上角显示「已保存」再生成平台稿。"
      : drafts.length === 0
        ? "主稿已保存！下一步点击「打开平台稿」，勾选目标账号并生成独立平台稿。"
        : draftEditor && draftSaveState === "saved"
          ? "平台稿已就绪：点击右侧面板底部的「创建发布任务」，随后去发布中心预览并发布。"
          : `已有 ${drafts.length} 份平台稿：在「平台稿」面板逐份打开核对、保存，再点「创建发布任务」。`;

  const studioSopAction = !editor
    ? undefined
    : draftEditor && draftSaveState === "saved"
      ? { label: "前往发布中心", onClick: () => navigate("/publishing"), variant: "primary" as const }
      : {
          label: "打开平台稿",
          onClick: openDraftsPanel,
          variant: saveState === "saved" ? ("primary" as const) : ("secondary" as const),
        };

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

        {/* SOP Step Guide */}
        <SopGuideBar
          currentStep={2}
          completedSteps={drafts.length > 0 ? [1, 2] : [1]}
          hint={studioSopHint}
          action={studioSopAction}
          className="mx-6 mt-3 shrink-0"
        />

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
