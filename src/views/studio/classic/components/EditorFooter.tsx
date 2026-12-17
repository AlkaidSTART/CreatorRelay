import { AlignLeft } from "../../../../components/Icons";

import type { useClassicStudio } from "../hooks/useClassicStudio";

type Props = ReturnType<typeof useClassicStudio>["editorFooter"];

export function EditorFooter({ isMissingWorkspace, chars, readingMinutes }: Props) {
  return (
    <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface-soft px-5 text-[11px] text-ink-muted">
      {isMissingWorkspace ? (
        <>
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-ink-faint" />
            <span>尚未连接本地工作区</span>
          </div>
          <div className="flex items-center gap-3">
            <span>Markdown</span>
            <span>UTF-8</span>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <AlignLeft size={11} />
              Markdown
            </span>
            <span>{chars.toLocaleString()} 字</span>
            <span>预计阅读 {readingMinutes} 分钟</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10.5px]">⌘S 自动保存</span>
            <span>UTF-8</span>
          </div>
        </>
      )}
    </footer>
  );
}
