import { Button } from "../../components/Button";
import { CreatorCentersPanel } from "../../features/creator-center/CreatorCentersPanel";
import { Plus } from "../../components/Icons";
import { PageHeader } from "../../components/PageHeader";
import { CategoryFilters } from "./components/CategoryFilters";
import { AccountList } from "./components/AccountList";
import { PlatformCatalog } from "./components/PlatformCatalog";
import { AddAccountModal } from "./components/AddAccountModal";
import { EditAccountModal } from "./components/EditAccountModal";
import { AuthModal } from "./components/AuthModal";
import { ManualPromptModal } from "./components/ManualPromptModal";
import { DeleteAccountModal } from "./components/DeleteAccountModal";
import { usePlatformAccounts } from "./hooks/usePlatformAccounts";

export function PlatformsPage() {
  const {
    catalog,
    setAddPlatformId,
    setAddAlias,
    showCreatorCenters,
    setShowCreatorCenters,
    categoryFilters,
    accountList,
    platformCatalog,
    addAccountModal,
    editAccountModal,
    authModal,
    manualPromptModal,
    deleteAccountModal,
  } = usePlatformAccounts();
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="平台账号"
        description="管理已绑定账号会话、授权验证及支持平台目录"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowCreatorCenters((value) => !value)}
            >
              {showCreatorCenters ? "返回账号" : "创作者中心与浏览器"}
            </Button>
            {!showCreatorCenters && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setAddPlatformId(catalog[0]?.id ?? null);
                  setAddAlias("");
                }}
              >
                <Plus size={14} />
                接入平台账号
              </Button>
            )}
          </>
        }
      />

      <div
        className={`${showCreatorCenters ? "hidden " : ""}min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10`}
      >
        <div className="mx-auto max-w-[1320px] space-y-8">
          <CategoryFilters {...categoryFilters} />

          <AccountList {...accountList} />

          <PlatformCatalog {...platformCatalog} />
        </div>
      </div>
      {showCreatorCenters && <CreatorCentersPanel />}

      <AddAccountModal {...addAccountModal} />

      <EditAccountModal {...editAccountModal} />

      <AuthModal {...authModal} />

      <ManualPromptModal {...manualPromptModal} />

      <DeleteAccountModal {...deleteAccountModal} />
    </main>
  );
}
