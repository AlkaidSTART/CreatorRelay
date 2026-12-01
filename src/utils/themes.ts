export type ThemeId = "peach" | "taro" | "matcha" | "seasalt" | "espresso";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  isDark: boolean;
  swatches: [string, string, string];
}

export const THEME_STORAGE_KEY = "creatorrelay:theme";

export const THEMES: ThemeDefinition[] = [
  {
    id: "peach",
    name: "暖石素纸",
    isDark: false,
    swatches: ["#F8F6F3", "#FBF0ED", "#B44C37"],
  },
  {
    id: "taro",
    name: "石墨靛蓝",
    isDark: false,
    swatches: ["#F7F7F8", "#EEF2FF", "#4F46E5"],
  },
  {
    id: "matcha",
    name: "松烟墨绿",
    isDark: false,
    swatches: ["#F6F8F7", "#EAF5F0", "#1E6F50"],
  },
  {
    id: "seasalt",
    name: "极地钴蓝",
    isDark: false,
    swatches: ["#F6F8FB", "#EFF6FF", "#2563EB"],
  },
  {
    id: "espresso",
    name: "深空石墨",
    isDark: true,
    swatches: ["#0F1012", "#18191D", "#6E6BF0"],
  },
];

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function getInitialTheme(): ThemeId {
  if (typeof window === "undefined") return "peach";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeId(saved)) return saved;
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return "peach";
}

export function applyThemeToDocument(theme: ThemeId) {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
}
