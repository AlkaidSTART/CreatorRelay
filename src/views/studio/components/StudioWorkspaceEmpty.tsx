import { Button } from "../../../components/Button";

type WorkspaceOnboardingProps = {
  onChooseWorkspace: () => void;
};

export function StudioWorkspaceOnboarding({ onChooseWorkspace }: WorkspaceOnboardingProps) {
  return (
    <div className="flex min-h-full w-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-[460px] space-y-4">
        <h2 className="text-lg font-semibold text-ink">选择本地写作文件夹</h2>
        <p className="text-sm text-ink-secondary">
          主稿以 Markdown 文件保存在本地目录中，支持自动版本快照与多平台分发。
        </p>
        <div className="flex items-center gap-3 pt-2">
          <Button variant="primary" size="md" onClick={onChooseWorkspace}>
            选择本地工作区
          </Button>
          <span className="text-xs text-ink-muted">支持已有目录或新建空文件夹</span>
        </div>
      </div>
    </div>
  );
}

type NoDocumentSelectedProps = {
  onCreateDocument: () => void;
};

export function StudioNoDocumentState({ onCreateDocument }: NoDocumentSelectedProps) {
  return (
    <div className="flex min-h-full w-full items-center justify-center px-6 py-8">
      <div className="space-y-4 text-center">
        <p className="text-sm text-ink-secondary">
          从左侧列表打开已有文章，或直接创建一篇新的主稿。
        </p>
        <Button variant="primary" size="md" title="新建文章 (⌘N)" onClick={onCreateDocument}>
          新建文章
        </Button>
      </div>
    </div>
  );
}
