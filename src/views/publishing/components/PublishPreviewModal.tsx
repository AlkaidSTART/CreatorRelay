import { Button } from "@/components/Button";
import { X } from "@/components/Icons";
import { contentKindText } from "@/utils/operations";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["publishPreviewModal"];

export function PublishPreviewModal({
  showToast,
  preview,
  cancelTask,
  clearPreview,
  confirming,
  handleConfirm,
}: Props) {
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

          <div className="mt-4 divide-y divide-line border-y border-line text-sm">
            <div className="flex items-center justify-between py-2">
              <span className="text-ink-muted">执行方式</span>
              <span className="text-ink">
                {preview.executionMode === "auto" ? "自动发布" : "人工发布"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-ink-muted">运行时能力</span>
              <span className="text-ink">{preview.capability}</span>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <span className="text-ink-muted">内容版本</span>
              <span className="truncate text-xs text-ink-secondary">
                {preview.task.contentVersion}
              </span>
            </div>
          </div>

          {preview.capabilityReason && (
            <p className="mt-3 text-xs text-warn">{preview.capabilityReason}</p>
          )}

          <div className="mt-4">
            <h3 className="text-xs font-medium text-ink-secondary">正文 / 短文案</h3>
            <pre className="mt-2 max-h-40 overflow-y-auto border border-line bg-canvas p-3 font-sans text-xs whitespace-pre-wrap text-ink-secondary">
              {preview.task.body || "该形态无 Markdown 正文，请核对下方媒体文件。"}
            </pre>
            {preview.task.platformId === "xiaohongshu" &&
              preview.task.contentKind === "imageText" && (
                <div className="mt-2 space-y-1 text-xs text-ink-secondary">
                  {preview.task.tags.length > 0 && (
                    <p>话题 {preview.task.tags.map((t) => "#" + t.replace(/^#+/, "")).join(" ")}</p>
                  )}
                  <p>
                    Moltskin
                    将按下方顺序上传图片并填写文案。请在小红书核对封面和话题后点击发布，发布后请手动回传结果。
                  </p>
                </div>
              )}
          </div>

          <div className="mt-4">
            <h3 className="text-xs font-medium text-ink-secondary">媒体顺序与封面</h3>
            {preview.task.media.length > 0 ? (
              <ol className="mt-2 divide-y divide-line border-y border-line">
                {preview.task.media
                  .reduce<typeof preview.task.media>((ordered, asset) => {
                    const index = ordered.findIndex((item) => item.order > asset.order);
                    if (index < 0) ordered.push(asset);
                    else ordered.splice(index, 0, asset);
                    return ordered;
                  }, [])
                  .map((asset) => (
                    <li
                      key={asset.id}
                      className="flex items-center gap-3 py-2 text-xs text-ink-secondary"
                    >
                      <span className="w-4 text-ink-muted">{asset.order}</span>
                      <span className="min-w-0 flex-1 truncate">{asset.originalName}</span>
                      <span className="text-ink-muted">{asset.mimeType}</span>
                      {preview.task.cover?.id === asset.id && (
                        <span className="text-accent-deep">封面</span>
                      )}
                    </li>
                  ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-ink-muted">此形态无媒体文件。</p>
            )}
            {preview.task.cover &&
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

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="md"
              className="text-err"
              onClick={async () => {
                const updated = await cancelTask(preview.taskId, "用户在发布确认界面取消");
                if (updated) showToast("发布任务已取消");
              }}
            >
              取消任务
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {preview.executionMode === "manual" &&
                !preview.task.scheduledAt &&
                preview.task.platformId === "xiaohongshu" &&
                preview.task.contentKind === "imageText" && (
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!preview.validation.ok || !preview.confirmationToken || confirming}
                    onClick={() => void handleConfirm(true)}
                  >
                    上传图文到小红书，留待本人发布
                  </Button>
                )}
              <Button variant="secondary" size="md" onClick={clearPreview}>
                返回检查
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!preview.validation.ok || !preview.confirmationToken || confirming}
                onClick={() => void handleConfirm()}
              >
                {confirming
                  ? "正在执行..."
                  : preview.executionMode === "auto"
                    ? "确认并自动发布"
                    : "确认并进入人工发布"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  );
}
