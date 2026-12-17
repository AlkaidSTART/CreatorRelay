import { Button } from "../../../components/Button";
import { ModalShell, CloseButton } from "../../../components/ModalShell";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["manualPromptModal"];

export function ManualPromptModal({ manualPrompt, setManualPrompt, handleOpenExternal }: Props) {
  return (
    manualPrompt && (
      <ModalShell label="平台人工流程" onClose={() => setManualPrompt(null)} width="500px">
        <CloseButton onClick={() => setManualPrompt(null)} />
        <h2 className="text-md font-medium text-ink">{manualPrompt.title}</h2>
        <ol className="mt-4 space-y-2 border-y border-line py-3">
          {manualPrompt.steps.map((step, index) => (
            <li key={step} className="flex gap-2 text-xs text-ink-secondary">
              <span className="text-ink-muted">{index + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex justify-end gap-2">
          {manualPrompt.loginUrl && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleOpenExternal(manualPrompt.loginUrl)}
            >
              打开平台页面
            </Button>
          )}
          <Button variant="primary" size="md" onClick={() => setManualPrompt(null)}>
            我知道了
          </Button>
        </div>
      </ModalShell>
    )
  );
}
