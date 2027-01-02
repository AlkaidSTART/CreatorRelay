import { Button } from "@/components/Button";
import { X } from "@/components/Icons";
import { contentKindText } from "@/utils/operations";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["publishPreviewModal"];

export function PublishPreviewModal({ preview, clearPreview, confirming, handleConfirm }: Props) {
  const action = preview?.actions.find((item) => item.id === "browser_publish");
  const browser = action?.available;
  const firstCover = browser && preview?.task.platformId === "xiaohongshu";
  return (
    preview && (
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-black/32 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) clearPreview();
        }}
      >
        <div className="m3-dialog max-h-[88vh] w-full max-w-2xl overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-md font-medium text-ink">{preview.task.title}</h2>
              <p className="mt-1 text-xs text-ink-muted">
                {contentKindText(preview.task.contentKind)} · {preview.task.platformName} ·{" "}
                {preview.task.accountAlias}
              </p>
            </div>
            <button
              type="button"
              aria-label="关闭确认窗口"
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-sm text-ink-muted hover:bg-hover hover:text-ink"
              onClick={clearPreview}
            >
              <X size={16} />
            </button>
          </div>

          {browser ? (
            <p className="mt-4 border-y border-line py-3 text-xs leading-5 text-ink-secondary">
              {firstCover
                ? "自动上传并填写图文，首图为封面。核对后点击「确认发布」才会公开提交。"
                : "浏览器发布（实验性）会上传素材、填写标题和正文，话题追加到文末。请核对排版和可见范围，确认后才提交。若平台要求分类、验证或额外确认，请在编辑页完成。"}
            </p>
          ) : (
            <div className="mt-4 border-y border-line py-3 text-xs text-ink-secondary">
              {preview.executionMode === "auto" ? "自动发布" : "人工发布"}
              {(action?.reason || preview.capabilityReason) && (
                <span> · {action?.reason ?? preview.capabilityReason}</span>
              )}
            </div>
          )}

          <div className="mt-4">
            <h3 className="text-xs font-medium text-ink-secondary">正文</h3>
            <pre className="mt-2 max-h-40 overflow-y-auto border border-line bg-canvas p-3 font-sans text-xs whitespace-pre-wrap text-ink-secondary">
              {preview.task.body || "该形态无 Markdown 正文，请核对下方媒体文件。"}
            </pre>
            {preview.task.tags.length > 0 && (
              <div className="mt-2 space-y-1 text-xs text-ink-secondary">
                {preview.task.tags.length > 0 && (
                  <p>话题 {preview.task.tags.map((t) => "#" + t.replace(/^#+/, "")).join(" ")}</p>
                )}
              </div>
            )}
          </div>

          <div className="mt-4">
            <h3 className="text-xs font-medium text-ink-secondary">
              媒体 · {preview.task.media.length}
            </h3>
            {preview.task.media.length > 0 ? (
              <ol className="mt-2 divide-y divide-line border-y border-line">
                {preview.task.media
                  .reduce<typeof preview.task.media>((ordered, asset) => {
                    const index = ordered.findIndex((item) => item.order > asset.order);
                    if (index < 0) ordered.push(asset);
                    else ordered.splice(index, 0, asset);
                    return ordered;
                  }, [])
                  .map((asset, index) => (
                    <li
                      key={asset.id}
                      className="flex items-center gap-3 py-2 text-xs text-ink-secondary"
                    >
                      <span className="w-4 text-ink-muted">{asset.order}</span>
                      <span className="min-w-0 flex-1 truncate">{asset.originalName}</span>

                      {(firstCover ? index === 0 : preview.task.cover?.id === asset.id) && (
                        <span className="text-accent-deep">封面</span>
                      )}
                    </li>
                  ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-ink-muted">此形态无媒体文件。</p>
            )}
            {!firstCover &&
              preview.task.cover &&
              !preview.task.media.some((asset) => asset.id === preview.task.cover?.id) && (
                <p className="mt-2 text-xs text-ink-secondary">
                  独立封面：{preview.task.cover.originalName}
                </p>
              )}
          </div>

          {preview.validation.issues.length > 0 && (
            <div className="mt-4 space-y-1 text-xs text-err">
              {preview.validation.issues.map((issue) => (
                <p key={`${issue.field}-${issue.code}`}>· {issue.message}</p>
              ))}
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3">
            <Button variant="secondary" size="md" disabled={confirming} onClick={clearPreview}>
              返回
            </Button>
            {browser && !firstCover && (
              <Button
                variant="secondary"
                size="md"
                disabled={confirming || !preview.confirmationToken}
                onClick={() => void handleConfirm(false)}
              >
                转人工发布
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              disabled={!preview.validation.ok || !preview.confirmationToken || confirming}
              onClick={() => void handleConfirm(Boolean(browser))}
            >
              {confirming
                ? "处理中…"
                : browser
                  ? "上传并核对"
                  : preview.executionMode === "auto"
                    ? "确认并自动发布"
                    : "进入人工发布"}
            </Button>
          </div>
        </div>
      </div>
    )
  );
}
