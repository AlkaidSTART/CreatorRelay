import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { type StatusTone } from "@/components/StatusText";
import { useStudioStore } from "@/stores/studioStore";
import { useUiStore } from "@/stores/uiStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { type ContentKind } from "@/types/content";
import { type RightTab } from "../model";

export function useContentStudio() {
  const navigate = useNavigate();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const chooseWorkspace = useWorkspaceStore((state) => state.chooseWorkspace);
  const packages = useStudioStore((state) => state.packages);
  const drafts = useStudioStore((state) => state.drafts);
  const draftEditor = useStudioStore((state) => state.draftEditor);
  const draftSaveState = useStudioStore((state) => state.draftSaveState);
  const filter = useStudioStore((state) => state.filter);
  const setFilter = useStudioStore((state) => state.setFilter);
  const query = useStudioStore((state) => state.query);
  const setQuery = useStudioStore((state) => state.setQuery);
  const selectedId = useStudioStore((state) => state.selectedId);
  const editor = useStudioStore((state) => state.editor);
  const loading = useStudioStore((state) => state.loading);
  const saveState = useStudioStore((state) => state.saveState);
  const saveError = useStudioStore((state) => state.saveError);
  const initialize = useStudioStore((state) => state.initialize);
  const resetForWorkspace = useStudioStore((state) => state.resetForWorkspace);
  const loadPackages = useStudioStore((state) => state.loadPackages);
  const selectPackage = useStudioStore((state) => state.selectPackage);
  const save = useStudioStore((state) => state.save);
  const derivePackage = useStudioStore((state) => state.derivePackage);
  const setIsCreating = useUiStore((state) => state.setIsCreating);
  const setNewKind = useUiStore((state) => state.setNewKind);
  const viewMode = useUiStore((state) => state.viewMode);
  const setViewMode = useUiStore((state) => state.setViewMode);
  const [docListOpen, setDocListOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const lastWorkspacePathRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!workspace) return;
    if (
      lastWorkspacePathRef.current !== undefined &&
      lastWorkspacePathRef.current !== workspace.path
    ) {
      lastWorkspacePathRef.current = workspace.path;
      setRightTab(null);
      void resetForWorkspace();
      return;
    }
    lastWorkspacePathRef.current = workspace.path;
    void initialize();
  }, [workspace?.path, initialize, resetForWorkspace]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDocListOpen(true);
        window.setTimeout(() => {
          document.querySelector<HTMLInputElement>("[data-studio-search]")?.focus();
        }, 0);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [save]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    }
    window.addEventListener("mousedown", handleOutsideClick);
    return () => window.removeEventListener("mousedown", handleOutsideClick);
  }, [moreMenuOpen]);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return packages.filter((item) => {
      if (filter !== "ALL" && item.kind !== filter) return false;
      if (!term) return true;
      return `${item.title} ${item.summary} ${item.tags.join(" ")}`
        .toLocaleLowerCase()
        .includes(term);
    });
  }, [packages, filter, query]);

  const saveMeta: { label: string; tone: StatusTone } =
    saveState === "saving"
      ? { label: "保存中...", tone: "warn" }
      : saveState === "unsaved"
        ? { label: "未保存", tone: "warn" }
        : saveState === "error"
          ? { label: "保存失败", tone: "err" }
          : { label: "已保存", tone: "ok" };

  function openCreation(kind: ContentKind) {
    setNewKind(kind);
    setIsCreating(true);
  }

  function toggleRightTab(tab: Exclude<RightTab, null>) {
    setRightTab((current) => (current === tab ? null : tab));
  }

  async function handleSimulateFailure() {
    useStudioStore.setState({ simulateNextSaveFailure: true });
    useStudioStore.getState().updateEditor({});
    await save();
  }

  return {
    navigate,
    workspace,
    chooseWorkspace,
    editor,
    drafts,
    draftEditor,
    draftSaveState,
    saveState,
    saveError,
    save,
    viewMode,
    openCreation,
    openDraftsPanel: () => setRightTab("drafts"),
    packageList: {
      packages,
      filter,
      setFilter,
      query,
      setQuery,
      selectedId,
      loading,
      selectPackage,
      setIsCreating,
      docListOpen,
      setDocListOpen,
      filtered,
      openCreation,
    },
    studioToolbar: {
      saveMeta,
      navigate,
      packages,
      drafts,
      editor,
      saveState,
      loadPackages,
      save,
      derivePackage,
      viewMode,
      setViewMode,
      docListOpen,
      setDocListOpen,
      rightTab,
      moreMenuOpen,
      setMoreMenuOpen,
      moreMenuRef,
      toggleRightTab,
      handleSimulateFailure,
    },
    studioInspector: { rightTab, setRightTab },
  };
}
