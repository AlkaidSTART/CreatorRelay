import { useEffect, useMemo, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { useNavigate } from "react-router";
import {
  useContentStore,
  usePlatformStore,
  useUiStore,
  useWorkspaceStore,
} from "../../../../stores";
import { bodyFromMarkdown } from "../../../../utils/markdown";

function extractFrontmatterBlock(markdown: string): { frontmatter: string; body: string } {
  if (markdown.startsWith("---\n")) {
    const end = markdown.indexOf("\n---", 4);
    if (end >= 0) {
      const prefix = markdown.slice(0, end + 5);
      const rest = markdown.slice(end + 5).replace(/^\n/, "");
      return { frontmatter: prefix, body: rest };
    }
  }
  return { frontmatter: "", body: markdown };
}

export function useClassicStudio() {
  const navigate = useNavigate();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [showFrontmatter, setShowFrontmatter] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedRevisionId, setSelectedRevisionId] = useState("");
  const [revisionLabel, setRevisionLabel] = useState("");
  const [assetPreviewUrl, setAssetPreviewUrl] = useState("");
  const [assetPreviewMime, setAssetPreviewMime] = useState("");
  const [documentAssets, setDocumentAssets] = useState<
    Array<{
      path: string;
      mimeType: string;
      size: number;
      available: boolean;
      warning: string | null;
    }>
  >([]);

  const workspace = useWorkspaceStore((state) => state.workspace);
  const documents = useWorkspaceStore((state) => state.documents);
  const selectedId = useWorkspaceStore((state) => state.selectedId);
  const content = useWorkspaceStore((state) => state.content);
  const updateContent = useWorkspaceStore((state) => state.updateContent);
  const query = useWorkspaceStore((state) => state.query);
  const setQuery = useWorkspaceStore((state) => state.setQuery);
  const saveState = useWorkspaceStore((state) => state.saveState);
  const revisions = useWorkspaceStore((state) => state.revisions);
  const recentExternalChange = useWorkspaceStore((state) => state.recentExternalChange);
  const resolveExternalChange = useWorkspaceStore((state) => state.resolveExternalChange);
  const checkExternalChange = useWorkspaceStore((state) => state.checkExternalChange);
  const chooseWorkspace = useWorkspaceStore((state) => state.chooseWorkspace);
  const selectDocumentSafely = useWorkspaceStore((state) => state.selectDocumentSafely);
  const restoreRevision = useWorkspaceStore((state) => state.restoreRevision);
  const createRevision = useWorkspaceStore((state) => state.createRevision);
  const loadDocumentAssets = useWorkspaceStore((state) => state.loadDocumentAssets);

  const allPlatformAccounts = usePlatformStore((state) => state.accounts);
  const platformAccounts = allPlatformAccounts.filter(
    (account) => account.status === "ACTIVE" && account.enabled !== false,
  );
  const publishTasks = useContentStore((state) => state.publishTasks);
  const createPublishTaskFromDraft = useContentStore((state) => state.createPublishTaskFromDraft);

  const viewMode = useUiStore((state) => state.viewMode);
  const setViewMode = useUiStore((state) => state.setViewMode);
  const rightPanel = useUiStore((state) => state.rightPanel);
  const setRightPanel = useUiStore((state) => state.setRightPanel);
  const toggleRightPanel = useUiStore((state) => state.toggleRightPanel);
  const setIsCreating = useUiStore((state) => state.setIsCreating);
  const showToast = useUiStore((state) => state.showToast);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      } else if (event.key === "Escape") {
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isTauri() || !workspace || !selectedId) return;
    void checkExternalChange();
    const timer = window.setInterval(() => void checkExternalChange(), 2000);
    return () => window.clearInterval(timer);
  }, [workspace?.path, selectedId, checkExternalChange]);

  const clampedActiveIndex = documents.length > 0 ? Math.min(activeIndex, documents.length - 1) : 0;

  const isMissingWorkspace = isTauri() && !workspace;

  const selected = useMemo(
    () => documents.find((doc) => doc.id === selectedId) ?? null,
    [documents, selectedId],
  );

  useEffect(() => {
    if (!selected || !isTauri() || saveState !== "saved") {
      if (!selected) setDocumentAssets([]);
      return;
    }
    void loadDocumentAssets(selected.path).then(setDocumentAssets);
  }, [selected?.path, saveState, loadDocumentAssets]);

  const { frontmatter, body: editableBody } = useMemo(
    () => extractFrontmatterBlock(content),
    [content],
  );
  const body = useMemo(() => bodyFromMarkdown(content), [content]);
  const chars = useMemo(() => body.replace(/\s/gu, "").length, [body]);
  const readingMinutes = Math.max(1, Math.ceil(chars / 400));

  function handleBodyChange(nextBody: string) {
    if (frontmatter) {
      updateContent(`${frontmatter}\n${nextBody}`);
    } else {
      updateContent(nextBody);
    }
  }

  async function ensureCurrentDraftSaved() {
    const store = useWorkspaceStore.getState();
    if (store.saveState === "saving" || store.saveState === "error") {
      showToast("请先完成当前文章的保存，再继续此操作", 2400);
      return false;
    }
    if (store.saveState === "unsaved") {
      const saved = await store.saveCurrentDocument({ silent: true });
      if (!saved) return false;
    }
    return true;
  }

  async function handleExportMarkdown() {
    if (!selected) return;
    if (!isTauri()) {
      showToast("请在桌面端导出 Markdown 文件");
      return;
    }
    if (!(await ensureCurrentDraftSaved())) return;
    try {
      const target = await save({
        defaultPath: `${selected.title.replace(/[\\/:*?"<>|]/gu, "-")}.md`,
        filters: [{ name: "Markdown", extensions: ["md"] }],
      });
      if (!target) return;
      await writeTextFile(target, content);
      showToast("Markdown 已导出");
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleExportBundle() {
    if (!selected || !isTauri()) {
      showToast("请在桌面端选择文章后导出内容包");
      return;
    }
    if (!(await ensureCurrentDraftSaved())) return;
    try {
      const output = await open({
        directory: true,
        multiple: false,
        title: "选择内容包导出父目录",
      });
      if (typeof output !== "string") return;
      const folderName = selected.title.replace(/[\\/:*?"<>|]/gu, "-").slice(0, 80) || "article";
      await invoke("export_document_bundle", {
        documentPath: selected.path,
        destinationPath: `${output}/${folderName}-content-package`,
      });
      showToast("Markdown 与引用素材已导出为内容包");
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleImportBundle() {
    if (!isTauri()) {
      showToast("请在桌面端导入内容包");
      return;
    }
    if (!(await ensureCurrentDraftSaved())) return;
    try {
      const source = await open({
        directory: true,
        multiple: false,
        title: "选择 CreatorRelay 导出的文章内容包",
      });
      if (typeof source !== "string") return;
      const imported = await invoke<{
        id: string;
        title: string;
        path: string;
        updatedAt: string;
        preview: string;
        wordCount: number;
        charCount: number;
        tags: string[];
        contentHash: string;
        assets: Array<{
          path: string;
          mimeType: string;
          size: number;
          available: boolean;
          warning: string | null;
        }>;
      }>("import_document_bundle", { sourcePath: source, title: null });
      await useWorkspaceStore.getState().loadDocuments();
      useWorkspaceStore.setState({ selectedId: imported.id });
      await useWorkspaceStore.getState().loadDocument(imported);
      await useWorkspaceStore.getState().loadRevisions(imported.path);
      showToast("内容包及素材已导入工作区");
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleImportMarkdown() {
    if (!isTauri()) {
      showToast("请在桌面端导入 Markdown 文件");
      return;
    }
    if (!(await ensureCurrentDraftSaved())) return;
    try {
      const source = await open({
        multiple: false,
        filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
      });
      if (typeof source !== "string") return;
      const imported = await invoke<{
        id: string;
        title: string;
        path: string;
        updatedAt: string;
        preview: string;
        wordCount: number;
        charCount: number;
        tags: string[];
        contentHash: string;
      }>("import_markdown", {
        sourceName: source.split(/[\\/]/u).pop() || "import.md",
        content: await readTextFile(source),
      });
      const store = useWorkspaceStore.getState();
      await store.loadDocuments();
      useWorkspaceStore.setState({ selectedId: imported.id });
      await useWorkspaceStore.getState().loadDocument(imported);
      await useWorkspaceStore.getState().loadRevisions(imported.path);
      showToast("Markdown 已导入到工作区");
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleRevealAsset(path: string) {
    if (!selected || !isTauri()) return;
    try {
      const absolutePath = await invoke<string>("reveal_workspace_asset", {
        documentPath: selected.path,
        assetPath: path,
      });
      await revealItemInDir(absolutePath);
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleImportAsset() {
    if (!selected || !isTauri()) {
      showToast("请在桌面工作区选择文章后导入素材");
      return;
    }
    try {
      const source = await open({
        multiple: false,
        filters: [
          {
            name: "图片、视频与附件",
            extensions: [
              "png",
              "jpg",
              "jpeg",
              "gif",
              "webp",
              "svg",
              "mp4",
              "mov",
              "webm",
              "pdf",
              "txt",
            ],
          },
        ],
      });
      if (typeof source !== "string") return;
      const file = await readFile(source);
      if (file.byteLength > 256 * 1024 * 1024) {
        showToast("素材不能超过 256 MiB", 2600);
        return;
      }
      const currentMarkdown = useWorkspaceStore.getState().content;
      const parts = extractFrontmatterBlock(currentMarkdown);
      const currentBody = parts.body;
      const result = await invoke<{ markdown: string; path: string; mimeType: string }>(
        "import_workspace_asset",
        {
          documentPath: selected.path,
          sourceName: source.split(/[\\/]/u).pop() || "asset.bin",
          bytes: Array.from(file),
        },
      );
      const separator = currentBody.trim() ? "\n\n" : "";
      useWorkspaceStore
        .getState()
        .updateContent(
          `${parts.frontmatter}${separator}${currentBody}${separator}${result.markdown}\n`,
        );
      setDocumentAssets(await loadDocumentAssets(selected.path));
      showToast("素材已复制到文章 assets/ 并插入相对引用");
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handlePreviewAsset(path: string) {
    if (!selected || !isTauri()) return;
    try {
      const asset = await invoke<{ bytes: number[]; mimeType: string }>("read_workspace_asset", {
        documentPath: selected.path,
        assetPath: path,
      });
      if (asset.mimeType === "image/svg+xml") {
        setAssetPreviewMime(asset.mimeType);
        setAssetPreviewUrl("svg-asset-located");
        return;
      }
      if (!asset.mimeType.startsWith("image/")) {
        showToast(`已定位素材（${asset.mimeType}）`);
        return;
      }
      const blob = new Blob([new Uint8Array(asset.bytes)], { type: asset.mimeType });
      setAssetPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return URL.createObjectURL(blob);
      });
      setAssetPreviewMime(asset.mimeType);
    } catch (cause) {
      useUiStore.getState().setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleCreateDocument() {
    if (!selected) {
      setIsCreating(true);
      return;
    }
    if (!(await ensureCurrentDraftSaved())) return;
    setIsCreating(true);
  }

  const saveMeta =
    saveState === "saving"
      ? { label: "保存中...", dotClass: "bg-warn" }
      : saveState === "unsaved"
        ? { label: "未保存", dotClass: "bg-warn" }
        : saveState === "error"
          ? { label: "保存失败", dotClass: "bg-err" }
          : { label: "已保存", dotClass: "bg-ok" };

  return {
    saveState,
    recentExternalChange,
    resolveExternalChange,
    editorToolbar: {
      navigate,
      searchBoxRef,
      searchInputRef,
      searchOpen,
      setSearchOpen,
      setActiveIndex,
      workspace,
      documents,
      selectedId,
      query,
      setQuery,
      chooseWorkspace,
      selectDocumentSafely,
      viewMode,
      setViewMode,
      rightPanel,
      toggleRightPanel,
      setIsCreating,
      clampedActiveIndex,
      isMissingWorkspace,
      selected,
      handleExportMarkdown,
      handleExportBundle,
      handleImportBundle,
      handleImportMarkdown,
      saveMeta,
    },
    platformStrip: {
      navigate,
      platformAccounts,
      publishTasks,
      createPublishTaskFromDraft,
      selected,
    },
    writingCanvas: {
      textareaRef,
      showFrontmatter,
      setShowFrontmatter,
      chooseWorkspace,
      viewMode,
      isMissingWorkspace,
      selected,
      frontmatter,
      editableBody,
      body,
      handleBodyChange,
      handleCreateDocument,
    },
    editorFooter: { isMissingWorkspace, chars, readingMinutes },
    documentDrawer: {
      navigate,
      selectedRevisionId,
      setSelectedRevisionId,
      revisionLabel,
      setRevisionLabel,
      assetPreviewUrl,
      setAssetPreviewUrl,
      assetPreviewMime,
      documentAssets,
      saveState,
      revisions,
      restoreRevision,
      createRevision,
      platformAccounts,
      publishTasks,
      createPublishTaskFromDraft,
      rightPanel,
      setRightPanel,
      showToast,
      selected,
      handleExportBundle,
      handleRevealAsset,
      handleImportAsset,
      handlePreviewAsset,
    },
  };
}
