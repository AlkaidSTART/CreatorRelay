import { Button } from "../../../components/Button";
import { ModalShell, CloseButton } from "../../../components/ModalShell";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["deleteAccountModal"];

export function DeleteAccountModal({
  deleteState,
  setDeleteState,
  busyAccountId,
  handleDelete,
}: Props) {
  return (
    deleteState && (
      <ModalShell label="删除平台账号" onClose={() => setDeleteState(null)} width="520px">
        <CloseButton onClick={() => setDeleteState(null)} />
        <h2 className="text-md font-medium text-ink">
          删除 {deleteState.preview.platformName} · {deleteState.preview.alias}
        </h2>
        <p className="mt-1 text-xs text-ink-secondary">
          删除前请逐项确认删除范围；历史作品和本地主稿保留。
        </p>
        <div className="mt-4 divide-y divide-line border-y border-line">
          <label className="flex cursor-pointer items-start gap-3 py-3">
            <input
              type="checkbox"
              checked={deleteState.credentials}
              onChange={(event) =>
                setDeleteState({ ...deleteState, credentials: event.target.checked })
              }
              className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>
              <span className="block text-sm font-medium text-ink">
                删除系统 Keychain 中的会话凭据
              </span>
              <span className="text-xs text-ink-muted">不会影响同平台其他账号</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 py-3">
            <input
              type="checkbox"
              checked={deleteState.sessions}
              onChange={(event) =>
                setDeleteState({ ...deleteState, sessions: event.target.checked })
              }
              className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink">删除该账号的隔离会话容器</span>
              <span className="block break-all text-xs text-ink-muted">
                {deleteState.preview.willDeleteSessionProfile}
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 py-3">
            <input
              type="checkbox"
              checked={deleteState.historyRetainedUnderstood}
              onChange={(event) =>
                setDeleteState({
                  ...deleteState,
                  historyRetainedUnderstood: event.target.checked,
                })
              }
              className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>
              <span className="block text-sm font-medium text-ink">保留历史作品记录</span>
              <span className="text-xs text-ink-muted">
                将保留 {deleteState.preview.retainedHistoryCount} 条作品记录并解除账号关联
              </span>
            </span>
          </label>
        </div>
        {deleteState.preview.retainedData.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-ink-muted">
            {deleteState.preview.retainedData.map((item) => (
              <li key={item}>保留：{item}</li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" size="md" onClick={() => setDeleteState(null)}>
            取消
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={
              !deleteState.credentials ||
              !deleteState.sessions ||
              !deleteState.historyRetainedUnderstood ||
              busyAccountId === deleteState.accountId
            }
            onClick={() => void handleDelete()}
          >
            确认删除账号
          </Button>
        </div>
      </ModalShell>
    )
  );
}
