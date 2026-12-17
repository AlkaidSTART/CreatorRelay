import { Button } from "../../../components/Button";
import { TextInput } from "../../../components/TextInput";
import type { usePublishing } from "../hooks/usePublishing";

type Props = ReturnType<typeof usePublishing>["manualCompleteModal"];

export function ManualCompleteModal({
  manualTask,
  setManualTask,
  externalId,
  setExternalId,
  externalUrl,
  setExternalUrl,
  handleManualComplete,
}: Props) {
  return (
    manualTask && (
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setManualTask(null);
        }}
      >
        <form
          className="w-full max-w-md border border-line-strong bg-surface p-6 shadow-overlay"
          onSubmit={handleManualComplete}
        >
          <h2 className="text-md font-medium text-ink">记录人工发布结果</h2>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="manual-ext-id" className="text-sm text-ink-secondary">
                外部作品 ID
              </label>
              <TextInput
                id="manual-ext-id"
                size="md"
                value={externalId}
                onChange={(event) => setExternalId(event.target.value)}
                placeholder="可留空，例如 bv1xx..."
                className="w-full"
              />
            </div>
            <div className="grid grid-cols-[100px_1fr] items-center gap-4">
              <label htmlFor="manual-ext-url" className="text-sm text-ink-secondary">
                外部作品 URL
              </label>
              <TextInput
                id="manual-ext-url"
                size="md"
                value={externalUrl}
                onChange={(event) => setExternalUrl(event.target.value)}
                placeholder="https://..."
                className="w-full"
              />
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setManualTask(null)}>
              取消
            </Button>
            <Button type="submit" variant="primary" size="md">
              标记为已发布
            </Button>
          </div>
        </form>
      </div>
    )
  );
}
