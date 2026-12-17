import { Button } from "../../../components/Button";
import { Select } from "../../../components/Select";
import { TextInput } from "../../../components/TextInput";
import { ModalShell, CloseButton } from "../../../components/ModalShell";
import type { usePlatformAccounts } from "../hooks/usePlatformAccounts";

type Props = ReturnType<typeof usePlatformAccounts>["addAccountModal"];

export function AddAccountModal({
  catalog,
  addPlatformId,
  setAddPlatformId,
  addAlias,
  setAddAlias,
  selectedPlatform,
  handleCreate,
}: Props) {
  return (
    addPlatformId &&
    selectedPlatform && (
      <ModalShell label="添加平台账号" onClose={() => setAddPlatformId(null)}>
        <CloseButton onClick={() => setAddPlatformId(null)} />
        <h2 className="text-md font-medium text-ink">添加平台账号</h2>
        <form className="mt-4 space-y-4" onSubmit={handleCreate}>
          <div className="grid grid-cols-[100px_1fr] items-center gap-4">
            <label htmlFor="add-platform" className="text-sm text-ink-secondary">
              平台
            </label>
            <Select
              id="add-platform"
              size="md"
              value={addPlatformId}
              onChange={(event) => setAddPlatformId(event.target.value)}
              className="w-full"
            >
              {catalog.map((platform) => (
                <option key={platform.id} value={platform.id}>
                  {platform.name} · {platform.categoryLabel}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-[100px_1fr] items-center gap-4">
            <label htmlFor="add-alias" className="text-sm text-ink-secondary">
              账号别名
            </label>
            <TextInput
              id="add-alias"
              size="md"
              autoFocus
              value={addAlias}
              maxLength={80}
              onChange={(event) => setAddAlias(event.target.value)}
              placeholder="例如：技术主号"
              className="w-full"
            />
          </div>
          <div className="border-t border-line pt-3">
            <span className="text-xs text-ink-muted">可用认证方式</span>
            <div className="mt-2 space-y-1">
              {selectedPlatform.authMethods.map((method) => (
                <p key={method.method} className="text-xs text-ink-secondary">
                  {method.available ? "可用" : "未开放"} · {method.label}
                  {!method.available && method.reason ? `：${method.reason}` : ""}
                </p>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="md" onClick={() => setAddPlatformId(null)}>
              取消
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={!addAlias.trim()}>
              添加账号
            </Button>
          </div>
        </form>
      </ModalShell>
    )
  );
}
