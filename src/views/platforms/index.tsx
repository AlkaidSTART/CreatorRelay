import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { CreatorCentersPanel } from "@/features/creator-center/CreatorCentersPanel";
import { Plus } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";
import { SopGuideBar } from "@/components/SopGuideBar";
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
  const navigate = useNavigate();
  const {
    catalog,
    setAddPlatformId,
    setAddAlias,
    scrollToCreatorCenters,
    categoryFilters,
    accountList,
    platformCatalog,
    addAccountModal,
    editAccountModal,
    authModal,
    manualPromptModal,
    deleteAccountModal,
  } = usePlatformAccounts();
  const readyCount = accountList.accounts.filter(
    (account) =>
      account.enabled !== false &&
      (accountList.browserStates[account.id]?.ready ?? account.status === "ACTIVE"),
  ).length;
  const sopHint =
    readyCount > 0
      ? `当前已有 ${readyCount} 个可用账号。确认账号无误后，进入内容工作室撰写主稿。`
      : accountList.accounts.length
        ? "请在内置浏览器打开小红书创作首页并确认绑定，其他平台请核对授权状态。"
        : "第 1 步：点击右上角「接入平台账号」添加目标账号。小红书请在 Moltskin 登录后识别并绑定账号。";
  return (
    <main className="flex h-full min-w-0 flex-col bg-transparent">
      <PageHeader
        title="平台账号"
        description="管理已绑定账号会话、Moltskin 浏览器、创作者中心及支持平台目录"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={scrollToCreatorCenters}>
              创作者中心与浏览器
            </Button>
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
          </>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-10">
        <div className="mx-auto max-w-[1320px] space-y-8">
          <SopGuideBar
            currentStep={1}
            completedSteps={readyCount > 0 ? [1] : []}
            hint={sopHint}
            action={{
              label: "前往内容工作室",
              onClick: () => navigate("/studio"),
              variant: readyCount > 0 ? "primary" : "secondary",
            }}
          />

          <CategoryFilters {...categoryFilters} />

          <AccountList {...accountList} />

          <CreatorCentersPanel embedded />

          <PlatformCatalog {...platformCatalog} />
        </div>
      </div>

      <AddAccountModal {...addAccountModal} />

      <EditAccountModal {...editAccountModal} />

      <AuthModal {...authModal} />

      <ManualPromptModal {...manualPromptModal} />

      <DeleteAccountModal {...deleteAccountModal} />
    </main>
  );
}
