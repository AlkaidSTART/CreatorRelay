export type ThemeId = "peach" | "taro" | "matcha" | "seasalt" | "espresso";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  swatches: [string, string, string];
  themeColor: string;
}

export const THEME_STORAGE_KEY = "creatorrelay:theme";

export const THEMES: ThemeDefinition[] = [
  {
    id: "peach",
    name: "暖陶素纸",
    description: "温润纸感与赤陶强调色",
    isDark: false,
    swatches: ["#FAF6F1", "#FDE7E1", "#B5452E"],
    themeColor: "#f4eee7",
  },
  {
    id: "taro",
    name: "琉璃靛紫",
    description: "经典 M3 薰衣草紫调色板",
    isDark: false,
    swatches: ["#F8F6FC", "#ECE6FF", "#5E43B8"],
    themeColor: "#f0ecf7",
  },
  {
    id: "matcha",
    name: "松烟青岚",
    description: "清透森系青绿与鼠尾草灰",
    isDark: false,
    swatches: ["#F4F9F6", "#D5F2E4", "#186B4A"],
    themeColor: "#eaf1ec",
  },
  {
    id: "seasalt",
    name: "晴海钴蓝",
    description: "明亮清新的蓝调中性表面",
    isDark: false,
    swatches: ["#F4F8FD", "#DCE8FF", "#1A5FD6"],
    themeColor: "#eaf0f8",
  },
  {
    id: "espresso",
    name: "星夜石墨",
    description: "分层色调深色与柔光靛蓝",
    isDark: true,
    swatches: ["#111318", "#2B325C", "#B8C2FF"],
    themeColor: "#111318",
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
  const def = THEMES.find((item) => item.id === theme) ?? THEMES[0];
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", def.themeColor);
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
}
