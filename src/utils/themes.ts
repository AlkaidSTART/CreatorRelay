export type ThemeId =
  | "light"
  | "cobalt"
  | "emerald"
  | "crimson"
  | "dark"
  | "cobalt-dark"
  | "emerald-dark"
  | "crimson-dark";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  description: string;
  isDark: boolean;
  /** [sidebar, secondary container, accent] */
  swatches: [string, string, string];
  /** Card surface color used in theme preview */
  surfaceColor: string;
  /** Primary button color used in theme preview */
  buttonColor: string;
  /** Primary ink color used in theme preview */
  inkColor: string;
  themeColor: string;
}

export const THEME_STORAGE_KEY = "creatorrelay:theme";

export const THEMES: ThemeDefinition[] = [
  {
    id: "light",
    name: "纯白",
    subtitle: "Pure White",
    description: "纯白底与纯黑字，零色偏的极简黑白",
    isDark: false,
    swatches: ["#F5F5F5", "#E5E5E5", "#0A0A0A"],
    surfaceColor: "#FFFFFF",
    buttonColor: "#0A0A0A",
    inkColor: "#0A0A0A",
    themeColor: "#f5f5f5",
  },
  {
    id: "cobalt",
    name: "宝蓝",
    subtitle: "Cobalt",
    description: "纯白底，仅以单一宝蓝点睛",
    isDark: false,
    swatches: ["#F5F5F5", "#EFF6FF", "#1D4ED8"],
    surfaceColor: "#FFFFFF",
    buttonColor: "#1D4ED8",
    inkColor: "#0A0A0A",
    themeColor: "#f5f5f5",
  },
  {
    id: "emerald",
    name: "翡翠",
    subtitle: "Emerald",
    description: "纯白底，仅以单一翡翠绿点睛",
    isDark: false,
    swatches: ["#F5F5F5", "#ECFDF5", "#047857"],
    surfaceColor: "#FFFFFF",
    buttonColor: "#047857",
    inkColor: "#0A0A0A",
    themeColor: "#f5f5f5",
  },
  {
    id: "crimson",
    name: "绯红",
    subtitle: "Crimson",
    description: "纯白底，仅以单一绯红点睛",
    isDark: false,
    swatches: ["#F5F5F5", "#FEF2F2", "#B91C1C"],
    surfaceColor: "#FFFFFF",
    buttonColor: "#B91C1C",
    inkColor: "#0A0A0A",
    themeColor: "#f5f5f5",
  },
  {
    id: "dark",
    name: "纯黑",
    subtitle: "Pure Black",
    description: "纯黑底与纯白字，沉静克制的深色",
    isDark: true,
    swatches: ["#000000", "#2A2A2A", "#FFFFFF"],
    surfaceColor: "#141414",
    buttonColor: "#FFFFFF",
    inkColor: "#FAFAFA",
    themeColor: "#000000",
  },
  {
    id: "cobalt-dark",
    name: "宝蓝·夜",
    subtitle: "Cobalt Night",
    description: "纯黑底，仅以单一宝蓝点睛",
    isDark: true,
    swatches: ["#000000", "#172554", "#3B82F6"],
    surfaceColor: "#141414",
    buttonColor: "#1D4ED8",
    inkColor: "#FAFAFA",
    themeColor: "#000000",
  },
  {
    id: "emerald-dark",
    name: "翡翠·夜",
    subtitle: "Emerald Night",
    description: "纯黑底，仅以单一翡翠绿点睛",
    isDark: true,
    swatches: ["#000000", "#022C22", "#10B981"],
    surfaceColor: "#141414",
    buttonColor: "#047857",
    inkColor: "#FAFAFA",
    themeColor: "#000000",
  },
  {
    id: "crimson-dark",
    name: "绯红·夜",
    subtitle: "Crimson Night",
    description: "纯黑底，仅以单一绯红点睛",
    isDark: true,
    swatches: ["#000000", "#450A0A", "#EF4444"],
    surfaceColor: "#141414",
    buttonColor: "#B91C1C",
    inkColor: "#FAFAFA",
    themeColor: "#000000",
  },
];

/** Map retired theme ids from earlier releases onto the current pure themes. */
const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  peach: "light",
  matcha: "light",
  espresso: "dark",
};

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function getInitialTheme(): ThemeId {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeId(saved)) return saved;
    if (saved && saved in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[saved];
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return "light";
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
