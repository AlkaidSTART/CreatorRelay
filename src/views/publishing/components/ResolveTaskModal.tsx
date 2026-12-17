import { Button } from "../../../components/Button";
import { TextInput } from "../../../components/TextInput";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["resolveTaskModal"];

export function ResolveTaskModal({
  resolveTask,
  setResolveTask,
  externalId,
  setExternalId,
  externalUrl,
  setExternalUrl,
  handleResolve,
}: Props) {
  return (
    resolveTask && (
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setResolveTask(null);
        }}
      >
        <div className="w-full max-w-lg border border-line-strong bg-surface p-6 shadow-overlay">
          <h2 className="text-md font-medium text-ink">核对平台实际结果</h2>
          <p className="mt-2 text-xs text-warn">
            上次请求超时或返回不一致，请到平台后台确认后记录结果。
          </p>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="resolve-ext-id" className="text-sm text-ink-secondary">
                外部作品 ID
              </label>
              <TextInput
                id="resolve-ext-id"
                size="md"
                value={externalId}
                onChange={(event) => setExternalId(event.target.value)}
                placeholder="已找到时填写外部作品 ID"
                className="w-full"
              />
            </div>
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="resolve-ext-url" className="text-sm text-ink-secondary">
                外部作品 URL
              </label>
              <TextInput
                id="resolve-ext-url"
                size="md"
                value={externalUrl}
                onChange={(event) => setExternalUrl(event.target.value)}
                placeholder="可选"
                className="w-full"
              />
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setResolveTask(null)}>
              稍后处理
            </Button>
            <Button
              variant="secondary"
              size="md"
              className="text-err"
              onClick={() => void handleResolve({ outcome: "failed", note: "平台后台未找到作品" })}
            >
              确认未发布
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() =>
                void handleResolve({
                  outcome: "success",
                  externalId: externalId.trim() || null,
                  externalUrl: externalUrl.trim() || null,
                  note: "平台后台确认作品已发布",
                })
              }
            >
              确认已发布
            </Button>
          </div>
        </div>
      </div>
    )
  );
}
