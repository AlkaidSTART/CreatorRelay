import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  StudioNoDocumentState,
  StudioWorkspaceOnboarding,
} from "@/views/studio/components/StudioWorkspaceEmpty";

import type { useClassicStudio } from "../hooks/useClassicStudio";

type Props = ReturnType<typeof useClassicStudio>["writingCanvas"];

export function WritingCanvas({
  textareaRef,
  showFrontmatter,
  setShowFrontmatter,
  chooseWorkspace,
  viewMode,
  isMissingWorkspace,
  selected,
  frontmatter,
  editableBody,
  body,
  handleBodyChange,
  handleCreateDocument,
}: Props) {
  return (
    <div
      className={`min-h-0 flex-1 overflow-y-auto ${
        isMissingWorkspace || !selected ? "" : "px-8 py-9 sm:px-14"
      }`}
    >
      {isMissingWorkspace ? (
        <StudioWorkspaceOnboarding onChooseWorkspace={() => void chooseWorkspace()} />
      ) : selected ? (
        <div className="mx-auto flex min-h-full w-full max-w-[720px] flex-col">
          {/* Clean Document Meta Strip */}
          <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-line pb-3 text-[11px] text-ink-muted">
            <span className="font-mono text-[10.5px] text-ink-muted">{selected.path}</span>
            {selected.tags.length > 0 && (
              <>
                <span className="text-ink-faint">·</span>
                <div className="flex items-center gap-1.5">
                  {selected.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-accent-soft px-2 py-0.5 text-[10.5px] text-accent-deep"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </>
            )}
            {frontmatter && (
              <button
                type="button"
                onClick={() => setShowFrontmatter((prev) => !prev)}
                className="ml-auto cursor-pointer rounded-md border border-line bg-canvas px-2 py-0.5 text-[10.5px] text-ink-secondary hover:text-ink"
              >
                {showFrontmatter ? "隐藏 Frontmatter" : "查看 Frontmatter"}
              </button>
            )}
          </div>

          {showFrontmatter && frontmatter && (
            <pre className="mb-5 overflow-x-auto rounded-xl border border-line bg-canvas px-4 py-3 font-mono text-[11.5px] leading-relaxed text-ink-secondary">
              {frontmatter}
            </pre>
          )}

          {viewMode === "write" ? (
            <textarea
              ref={textareaRef}
              aria-label="Markdown 正文"
              spellCheck={false}
              value={editableBody}
              onChange={(event) => handleBodyChange(event.target.value)}
              placeholder="开始写下你的想法..."
              className="min-h-[calc(100vh-280px)] w-full flex-1 resize-none border-0 bg-transparent text-editor leading-[1.85] text-ink placeholder:text-ink-faint focus:outline-none"
            />
          ) : (
            <article className="studio-markdown-preview pb-12">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
            </article>
          )}
        </div>
      ) : (
        <StudioNoDocumentState onCreateDocument={() => void handleCreateDocument()} />
      )}
    </div>
  );
}
