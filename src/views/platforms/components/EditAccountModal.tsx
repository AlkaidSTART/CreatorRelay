import { Button } from "../../../components/Button";
import { TextInput } from "../../../components/TextInput";
import { ModalShell, CloseButton } from "../../../components/ModalShell";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["editAccountModal"];

export function EditAccountModal({ editState, setEditState, busyAccountId, handleUpdate }: Props) {
  return (
    editState && (
      <ModalShell label="编辑平台账号" onClose={() => setEditState(null)} width="460px">
        <CloseButton onClick={() => setEditState(null)} />
        <h2 className="text-md font-medium text-ink">编辑账号设置</h2>
        <form className="mt-4 space-y-4" onSubmit={handleUpdate}>
          <div className="grid grid-cols-[100px_1fr] items-center gap-4">
            <label htmlFor="edit-alias" className="text-sm text-ink-secondary">
              账号别名
            </label>
            <TextInput
              id="edit-alias"
              size="md"
              autoFocus
              value={editState.alias}
              maxLength={80}
              onChange={(event) => setEditState({ ...editState, alias: event.target.value })}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-[100px_1fr] items-center gap-4">
            <span className="text-sm text-ink-secondary">会话容器</span>
            <span className="truncate text-xs text-ink-muted">
              {editState.profileId ?? "独立容器"}
            </span>
          </div>

          <div className="divide-y divide-line border-y border-line">
            <label className="flex cursor-pointer items-center justify-between py-3">
              <span>
                <span className="block text-sm font-medium text-ink">启用账号</span>
                <span className="text-xs text-ink-muted">禁用会暂停依赖该账号的任务</span>
              </span>
              <input
                type="checkbox"
                checked={editState.enabled}
                onChange={(event) => setEditState({ ...editState, enabled: event.target.checked })}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between py-3">
              <span>
                <span className="block text-sm font-medium text-ink">设为该平台默认账号</span>
                <span className="text-xs text-ink-muted">同一平台只保留一个默认账号</span>
              </span>
              <input
                type="checkbox"
                disabled={!editState.enabled}
                checked={editState.isDefault}
                onChange={(event) =>
                  setEditState({ ...editState, isDefault: event.target.checked })
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={() => setEditState(null)}>
              取消
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!editState.alias.trim() || busyAccountId === editState.accountId}
            >
              保存设置
            </Button>
          </div>
        </form>
      </ModalShell>
    )
  );
}
