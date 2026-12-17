import { Button } from "../../../components/Button";
import { TextInput } from "../../../components/TextInput";
import { ModalShell, CloseButton } from "../../../components/ModalShell";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["authModal"];

export function AuthModal({
  authState,
  credential,
  setCredential,
  authError,
  authBusy,
  authAccount,
  handleOpenExternal,
  closeAuth,
  handleCompleteAuth,
}: Props) {
  return (
    authState &&
    authAccount && (
      <ModalShell label="验证平台身份" onClose={() => void closeAuth()} width="540px">
        <CloseButton onClick={() => void closeAuth()} />
        <h2 className="text-md font-medium text-ink">
          验证 {authAccount.platformName} · {authAccount.alias}
        </h2>
        <ol className="mt-4 space-y-2 border-y border-line py-3">
          {authState.challenge.manualSteps.map((step, index) => (
            <li key={step} className="flex gap-2 text-xs text-ink-secondary">
              <span className="text-ink-muted">{index + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="mt-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleOpenExternal(authState.challenge.loginUrl)}
          >
            打开平台登录页
          </Button>
        </div>
        <form className="mt-4 space-y-4" onSubmit={handleCompleteAuth}>
          <div>
            <label
              htmlFor="auth-credential"
              className="mb-2 block text-xs font-medium text-ink-secondary"
            >
              {authState.challenge.credentialLabel}
            </label>
            <TextInput
              id="auth-credential"
              size="md"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={credential}
              onChange={(event) => setCredential(event.target.value)}
              placeholder="粘贴完整 Cookie，例如 SESSDATA=..."
              className="w-full"
            />
            <p className="mt-2 text-xs text-ink-muted">{authState.challenge.credentialHelp}</p>
          </div>
          {authError && <p className="text-xs text-err">{authError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => void closeAuth()}>
              取消
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!credential.trim() || authBusy}
            >
              {authBusy ? "正在校验..." : "校验身份并保存会话"}
            </Button>
          </div>
        </form>
      </ModalShell>
    )
  );
}
