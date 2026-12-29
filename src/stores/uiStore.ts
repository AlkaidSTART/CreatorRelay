import { create } from "zustand";
import type { StateCreator } from "zustand";
import { createStore } from "zustand/vanilla";
import type { ContentKind } from "@/types/plugin";
import {
  applyThemeToDocument,
  getInitialTheme,
  resolveThemeId,
  splitThemeId,
  type AccentThemeId,
  type BackgroundThemeId,
  type ThemeId,
} from "@/utils/themes";

export type ViewMode = "write" | "preview";
export type StudioRightPanel = "none" | "info" | "history";

export const SOP_GUIDE_SKIPPED_KEY = "creatorrelay.sop.guide.skipped";

function readSopGuideSkipped(): boolean {
  try {
    return globalThis.localStorage?.getItem(SOP_GUIDE_SKIPPED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSopGuideSkipped(skipped: boolean) {
  try {
    if (skipped) {
      globalThis.localStorage?.setItem(SOP_GUIDE_SKIPPED_KEY, "1");
    } else {
      globalThis.localStorage?.removeItem(SOP_GUIDE_SKIPPED_KEY);
    }
  } catch {
    // Ignore storage access errors.
  }
}

export interface UiStore {
  theme: ThemeId;
  sidebarOpen: boolean;
  showDemoBanner: boolean;
  sopGuideSkipped: boolean;
  isCreating: boolean;
  newTitle: string;
  newKind: ContentKind;
  error: string;
  notice: string;
  viewMode: ViewMode;
  rightPanel: StudioRightPanel;
  setTheme: (theme: ThemeId) => void;
  setBackgroundTheme: (background: BackgroundThemeId) => void;
  setAccentTheme: (accent: AccentThemeId) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setShowDemoBanner: (show: boolean) => void;
  skipSopGuide: () => void;
  restoreSopGuide: () => void;
  setIsCreating: (open: boolean) => void;
  setNewTitle: (title: string) => void;
  setNewKind: (kind: ContentKind) => void;
  setError: (error: string) => void;
  clearError: () => void;
  setNotice: (notice: string) => void;
  showToast: (message: string, durationMs?: number) => void;
  setViewMode: (mode: ViewMode) => void;
  setRightPanel: (panel: StudioRightPanel) => void;
  toggleRightPanel: (panel: Exclude<StudioRightPanel, "none">) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

const createUiStoreState: StateCreator<UiStore> = (set) => ({
  theme: getInitialTheme(),
  sidebarOpen: true,
  showDemoBanner: false,
  sopGuideSkipped: readSopGuideSkipped(),
  isCreating: false,
  newTitle: "",
  newKind: "video",
  error: "",
  notice: "",
  viewMode: "write",
  rightPanel: "none",
  setTheme: (theme) => {
    applyThemeToDocument(theme);
    set({ theme });
  },
  setBackgroundTheme: (background) =>
    set((state) => {
      const { accent } = splitThemeId(state.theme);
      const theme = resolveThemeId(background, accent);
      applyThemeToDocument(theme);
      return { theme };
    }),
  setAccentTheme: (accent) =>
    set((state) => {
      const { background } = splitThemeId(state.theme);
      const theme = resolveThemeId(background, accent);
      applyThemeToDocument(theme);
      return { theme };
    }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setShowDemoBanner: (showDemoBanner) => set({ showDemoBanner }),
  skipSopGuide: () => {
    writeSopGuideSkipped(true);
    set({ sopGuideSkipped: true });
  },
  restoreSopGuide: () => {
    writeSopGuideSkipped(false);
    set({ sopGuideSkipped: false });
  },
  setIsCreating: (isCreating) => set({ isCreating }),
  setNewTitle: (newTitle) => set({ newTitle }),
  setNewKind: (newKind) => set({ newKind }),
  setError: (error) => set({ error }),
  clearError: () => set({ error: "" }),
  setNotice: (notice) => set({ notice }),
  showToast: (message, durationMs = 2200) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ notice: message });
    toastTimer = setTimeout(() => {
      set({ notice: "" });
      toastTimer = null;
    }, durationMs);
  },
  setViewMode: (viewMode) => set({ viewMode }),
  setRightPanel: (rightPanel) => set({ rightPanel }),
  toggleRightPanel: (panel) =>
    set((state) => ({ rightPanel: state.rightPanel === panel ? "none" : panel })),
});

export const useUiStore = create<UiStore>()(createUiStoreState);

/** Creates an isolated vanilla UI store for unit tests. */
export const createUiStore = () => createStore<UiStore>()(createUiStoreState);
