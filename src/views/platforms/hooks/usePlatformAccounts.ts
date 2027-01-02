import { browserStatus, type BrowserIdentity } from "../browserStatus";
import { ask } from "@tauri-apps/plugin-dialog";
import { invoke, isTauri } from "@tauri-apps/api/core";

import { useEffect, useMemo, useState } from "react";
import { PLATFORM_CATEGORIES } from "@/data/demoData";
import { usePlatformStore, useUiStore } from "@/stores";
import type { PlatformAccountItem } from "@/types/platform";
import {
  type EditState,
  type AuthState,
  type ManualPrompt,
  type DeleteState,
  errorMessage,
  usableAuthMethod,
} from "../model";

function scrollToSection(sectionId: string) {
  document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function usePlatformAccounts() {
  const showToast = useUiStore((state) => state.showToast);
  const catalog = usePlatformStore((state) => state.catalog);
  const accounts = usePlatformStore((state) => state.accounts);
  const categoryFilter = usePlatformStore((state) => state.categoryFilter);
  const setCategoryFilter = usePlatformStore((state) => state.setCategoryFilter);
  const initialize = usePlatformStore((state) => state.initialize);
  const createAccount = usePlatformStore((state) => state.createAccount);
  const updateAccount = usePlatformStore((state) => state.updateAccount);
  const beginAuthentication = usePlatformStore((state) => state.beginAuthentication);
  const cancelAuthentication = usePlatformStore((state) => state.cancelAuthentication);
  const completeAuthentication = usePlatformStore((state) => state.completeAuthentication);
  const checkStatus = usePlatformStore((state) => state.checkStatus);
  const previewDeletion = usePlatformStore((state) => state.previewDeletion);
  const deleteAccount = usePlatformStore((state) => state.deleteAccount);

  const [addPlatformId, setAddPlatformId] = useState<string | null>(null);
  const [addAlias, setAddAlias] = useState("");
  const [editState, setEditState] = useState<EditState | null>(null);
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [credential, setCredential] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [manualPrompt, setManualPrompt] = useState<ManualPrompt | null>(null);
  const [deleteState, setDeleteState] = useState<DeleteState | null>(null);
  const [busyAccountId, setBusyAccountId] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const [sessions, setSessions] = useState<Record<string, BrowserIdentity>>({});
  const [revision, recheck] = useState(0);
  useEffect(() => {
    const targets = accounts.filter((a) => a.platformId === "xiaohongshu" && a.enabled !== false);
    if (!isTauri() || !targets.length) return;
    let disposed = false;
    let timer: number;
    async function refresh() {
      const entries = await Promise.all(
        targets.map(
          async (a) =>
            [
              a.id,
              await invoke<BrowserIdentity>("xhs_browser_status", { accountId: a.id }).catch(
                () => null,
              ),
            ] as const,
        ),
      );
      if (disposed) return;
      setSessions(Object.fromEntries(entries));
      timer = window.setTimeout(refresh, 5000);
    }
    void refresh();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [accounts, revision]);
  const browserStates = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, browserStatus(a, sessions[a.id])])),
    [accounts, sessions],
  );

  async function handleBrowserAccount(account: PlatformAccountItem) {
    setBusyAccountId(account.id);
    try {
      const command = account.platformId === "xiaohongshu" ? "xhs_identity" : "platform_identity";
      const identity = await invoke<{ uid: string; nickname: string } | null>(command, {
        accountId: account.id,
      });
      if (!identity) {
        showToast("请在 Moltskin 登录，保持首页账号 ID 可见，再点一次核对或绑定");
        return;
      }
      if (
        !(await ask(
          "确认将" +
            account.platformName +
            " " +
            identity.nickname +
            "（" +
            identity.uid +
            "）绑定到 " +
            account.alias +
            "？",
        ))
      )
        return;
      await invoke(command, { accountId: account.id, expected: identity.uid });
      await initialize(true);
      recheck((n) => n + 1);
      showToast("已核对并绑定" + account.platformName + "账号");
    } catch (error) {
      showToast(String(error));
    } finally {
      setBusyAccountId("");
    }
  }

  const visibleGroups = useMemo(
    () =>
      PLATFORM_CATEGORIES.filter(
        (category) => categoryFilter === "ALL" || category.id === categoryFilter,
      )
        .map((category) => ({
          ...category,
          accounts: accounts.filter((account) => account.category === category.id),
        }))
        .filter((group) => group.accounts.length > 0),
    [accounts, categoryFilter],
  );

  const visibleCatalog = useMemo(
    () =>
      catalog.filter(
        (platform) => categoryFilter === "ALL" || platform.category === categoryFilter,
      ),
    [catalog, categoryFilter],
  );

  const selectedPlatform = catalog.find((platform) => platform.id === addPlatformId);
  const authAccount = accounts.find((account) => account.id === authState?.accountId);

  async function handleOpenExternal(url?: string | null) {
    if (!url) return;
    try {
      if (!isTauri()) throw Error("请在桌面版中打开 Moltskin");
      if (manualPrompt?.loginUrl === url)
        await invoke("open_platform", {
          accountId: manualPrompt.accountId,
          platformId: manualPrompt.platformId,
        });
      else if (authAccount)
        await invoke("browser_link", {
          accountId: authAccount.id,
          platformId: authAccount.platformId,
          url,
        });
      else throw Error("未找到对应平台账号");
      showToast("已请求打开，请手动核对");
    } catch (error) {
      showToast(`无法打开登录页：${errorMessage(error)}`);
    }
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedPlatform || !addAlias.trim()) return;
    try {
      await createAccount(selectedPlatform.id, addAlias);
      showToast(`已添加 ${selectedPlatform.name} 账号，请完成身份校验`);
      setAddPlatformId(null);
      setAddAlias("");
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  function openEdit(account: PlatformAccountItem) {
    setEditState({
      accountId: account.id,
      alias: account.alias,
      enabled: account.enabled !== false,
      isDefault: account.isDefault === true,
      profileId: account.profileId,
    });
  }

  async function handleUpdate(event: React.FormEvent) {
    event.preventDefault();
    if (!editState) return;
    setBusyAccountId(editState.accountId);
    try {
      await updateAccount(editState.accountId, {
        alias: editState.alias,
        enabled: editState.enabled,
        isDefault: editState.isDefault,
      });
      showToast("账号设置已更新");
      setEditState(null);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleCheck(account: PlatformAccountItem) {
    if (account.platformId === "xiaohongshu") {
      recheck((n) => n + 1);
      return;
    }
    setBusyAccountId(account.id);
    try {
      const result = await checkStatus(account.id);
      showToast(result.message);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleBeginAuth(account: PlatformAccountItem) {
    const platform = catalog.find((item) => item.id === account.platformId);
    const method = usableAuthMethod(platform);
    if (!method) {
      const manual = platform?.authMethods.find(
        (item) => item.available && item.method === "manual",
      );
      setManualPrompt({
        accountId: account.id,
        platformId: account.platformId,
        title: `${account.platformName} · 人工流程`,
        steps: manual?.manualSteps ??
          platform?.authMethods.flatMap((item) => item.manualSteps) ?? [
            "该平台尚未提供可用的会话流程。",
          ],
        loginUrl: manual?.loginUrl,
      });
      return;
    }
    setBusyAccountId(account.id);
    try {
      const challenge = await beginAuthentication(account.id);
      setCredential("");
      setAuthError("");
      setAuthState({ accountId: account.id, challenge });
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function closeAuth() {
    const current = authState;
    setAuthState(null);
    setCredential("");
    setAuthError("");
    if (!current) return;
    try {
      await cancelAuthentication(current.accountId);
    } catch {
      await initialize(true);
    }
  }

  async function handleCompleteAuth(event: React.FormEvent) {
    event.preventDefault();
    if (!authState || !credential.trim()) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      const result = await completeAuthentication(
        authState.accountId,
        authState.challenge.challengeId,
        credential,
      );
      setCredential("");
      setAuthState(null);
      showToast(result.message);
    } catch (error) {
      setCredential("");
      setAuthError(errorMessage(error));
      await initialize(true);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handlePreviewDelete(account: PlatformAccountItem) {
    setBusyAccountId(account.id);
    try {
      const preview = await previewDeletion(account.id);
      setDeleteState({
        accountId: account.id,
        preview,
        credentials: false,
        sessions: false,
        historyRetainedUnderstood: false,
      });
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleDelete() {
    if (!deleteState) return;
    setBusyAccountId(deleteState.accountId);
    try {
      const result = await deleteAccount(deleteState.accountId, {
        credentials: deleteState.credentials,
        sessions: deleteState.sessions,
        historyRetainedUnderstood: deleteState.historyRetainedUnderstood,
      });
      showToast(result.message);
      setDeleteState(null);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      setBusyAccountId("");
    }
  }

  return {
    catalog,
    setAddPlatformId,
    setAddAlias,
    scrollToCreatorCenters: () => scrollToSection("creator-centers-section"),
    categoryFilters: { accounts, categoryFilter, setCategoryFilter },
    accountList: {
      browserStates,
      catalog,
      accounts,
      setAddPlatformId,
      setAddAlias,
      busyAccountId,
      openMenuId,
      setOpenMenuId,
      visibleGroups,
      openEdit,
      handleCheck,
      handleBeginAuth,
      handleBrowserAccount,
      handlePreviewDelete,
    },
    platformCatalog: { setAddPlatformId, setAddAlias, visibleCatalog },
    addAccountModal: {
      catalog,
      addPlatformId,
      setAddPlatformId,
      addAlias,
      setAddAlias,
      selectedPlatform,
      handleCreate,
    },
    editAccountModal: { editState, setEditState, busyAccountId, handleUpdate },
    authModal: {
      authState,
      credential,
      setCredential,
      authError,
      authBusy,
      authAccount,
      handleOpenExternal,
      closeAuth,
      handleCompleteAuth,
    },
    manualPromptModal: { manualPrompt, setManualPrompt, handleOpenExternal },
    deleteAccountModal: { deleteState, setDeleteState, busyAccountId, handleDelete },
  };
}
