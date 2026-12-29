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
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setShowCreatorCenters((value) => !value)}
            >
              {showCreatorCenters ? "返回账号" : "创作者中心与浏览器"}
            </Button>
            {!showCreatorCenters && (
              <Button
                variant="primary"
                size="md"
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
        className={`${showCreatorCenters ? "hidden " : ""}min-h-0 flex-1 space-y-6 overflow-y-auto px-7 pt-2 pb-7`}
      >
        <CategoryFilters {...categoryFilters} />

        <AccountList {...accountList} />

        <PlatformCatalog {...platformCatalog} />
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
