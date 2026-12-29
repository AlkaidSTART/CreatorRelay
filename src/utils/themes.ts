export type BackgroundThemeId = "light" | "dark";

export type AccentThemeId = "neutral" | "cobalt" | "emerald" | "crimson";

export type ThemeId =
  | "light"
  | "cobalt"
  | "emerald"
  | "crimson"
  | "dark"
  | "cobalt-dark"
  | "emerald-dark"
  | "crimson-dark";

export interface BackgroundThemeDefinition {
  id: BackgroundThemeId;
  name: string;
  subtitle: string;
  description: string;
  isDark: boolean;
  sidebarColor: string;
  canvasColor: string;
  surfaceColor: string;
  inkColor: string;
  themeColor: string;
}

export interface AccentThemeDefinition {
  id: AccentThemeId;
  name: string;
  subtitle: string;
  description: string;
  /** Primary accent / icon tint in light and dark modes */
  lightAccent: string;
  darkAccent: string;
  /** Soft active pill / container fill in light and dark modes */
  lightSoft: string;
  darkSoft: string;
  /** Primary button background in light and dark modes */
  lightButton: string;
  darkButton: string;
  /** High-contrast checkmark / glyph ink inside the swatch dot */
  lightOnAccent: string;
  darkOnAccent: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  description: string;
  isDark: boolean;
  background: BackgroundThemeId;
  accent: AccentThemeId;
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

export const BACKGROUND_THEMES: BackgroundThemeDefinition[] = [
  {
    id: "light",
    name: "纯白",
    subtitle: "Pure White",
    description: "纯白底与纯黑字，极简零色偏",
    isDark: false,
    sidebarColor: "#F5F5F5",
    canvasColor: "#FAFAFA",
    surfaceColor: "#FFFFFF",
    inkColor: "#0A0A0A",
    themeColor: "#f5f5f5",
  },
  {
    id: "dark",
    name: "纯黑",
    subtitle: "Pure Black",
    description: "纯黑底与纯白字，极简零色偏",
    isDark: true,
    sidebarColor: "#000000",
    canvasColor: "#0A0A0A",
    surfaceColor: "#141414",
    inkColor: "#FAFAFA",
    themeColor: "#000000",
  },
];

export const ACCENT_THEMES: AccentThemeDefinition[] = [
  {
    id: "neutral",
    name: "极简",
    subtitle: "Monochrome",
    description: "零色偏黑白灰，专注内容本身",
    lightAccent: "#0A0A0A",
    darkAccent: "#FFFFFF",
    lightSoft: "#F0F0F0",
    darkSoft: "#1F1F1F",
    lightButton: "#0A0A0A",
    darkButton: "#FFFFFF",
    lightOnAccent: "#FFFFFF",
    darkOnAccent: "#0A0A0A",
  },
  {
    id: "cobalt",
    name: "宝蓝",
    subtitle: "Cobalt",
    description: "低饱和雾蓝，克制点睛图标与控件",
    lightAccent: "#355586",
    darkAccent: "#8EA8D0",
    lightSoft: "#E9EDF2",
    darkSoft: "#19202B",
    lightButton: "#355586",
    darkButton: "#355586",
    lightOnAccent: "#FFFFFF",
    darkOnAccent: "#0A0A0A",
  },
  {
    id: "emerald",
    name: "翡翠",
    subtitle: "Emerald",
    description: "低饱和青玉，克制点睛图标与控件",
    lightAccent: "#2D5A4C",
    darkAccent: "#7FB0A0",
    lightSoft: "#E9EFEC",
    darkSoft: "#16211E",
    lightButton: "#2D5A4C",
    darkButton: "#2D5A4C",
    lightOnAccent: "#FFFFFF",
    darkOnAccent: "#0A0A0A",
  },
  {
    id: "crimson",
    name: "绯红",
    subtitle: "Crimson",
    description: "低饱和绯褐，克制点睛图标与控件",
    lightAccent: "#8C3B3D",
    darkAccent: "#CF9395",
    lightSoft: "#F1EAEB",
    darkSoft: "#261A1B",
    lightButton: "#8C3B3D",
    darkButton: "#8C3B3D",
    lightOnAccent: "#FFFFFF",
    darkOnAccent: "#0A0A0A",
  },
];

export function resolveThemeId(background: BackgroundThemeId, accent: AccentThemeId): ThemeId {
  if (background === "light") {
    return accent === "neutral" ? "light" : accent;
  }
  return accent === "neutral" ? "dark" : `${accent}-dark`;
}

export function splitThemeId(theme: ThemeId): {
  background: BackgroundThemeId;
  accent: AccentThemeId;
} {
  switch (theme) {
    case "light":
      return { background: "light", accent: "neutral" };
    case "dark":
      return { background: "dark", accent: "neutral" };
    case "cobalt":
      return { background: "light", accent: "cobalt" };
    case "emerald":
      return { background: "light", accent: "emerald" };
    case "crimson":
      return { background: "light", accent: "crimson" };
    case "cobalt-dark":
      return { background: "dark", accent: "cobalt" };
    case "emerald-dark":
      return { background: "dark", accent: "emerald" };
    case "crimson-dark":
      return { background: "dark", accent: "crimson" };
  }
}

export function getBackgroundTheme(id: BackgroundThemeId): BackgroundThemeDefinition {
  return BACKGROUND_THEMES.find((item) => item.id === id) ?? BACKGROUND_THEMES[0];
}

export function getAccentTheme(id: AccentThemeId): AccentThemeDefinition {
  return ACCENT_THEMES.find((item) => item.id === id) ?? ACCENT_THEMES[0];
}

export const THEMES: ThemeDefinition[] = BACKGROUND_THEMES.flatMap((bg) =>
  ACCENT_THEMES.map((accent) => {
    const id = resolveThemeId(bg.id, accent.id);
    const isNeutral = accent.id === "neutral";
    const soft = bg.isDark ? accent.darkSoft : accent.lightSoft;
    const primary = bg.isDark ? accent.darkAccent : accent.lightAccent;
    const button = bg.isDark ? accent.darkButton : accent.lightButton;
    return {
      id,
      name: isNeutral ? bg.name : bg.isDark ? `${accent.name}·夜` : accent.name,
      subtitle: isNeutral ? bg.subtitle : bg.isDark ? `${accent.subtitle} Night` : accent.subtitle,
      description: isNeutral
        ? bg.description
        : `${bg.name}底，低饱和${accent.name === "宝蓝" ? "雾蓝" : accent.name === "翡翠" ? "青玉" : "绯褐"}克制点睛`,
      isDark: bg.isDark,
      background: bg.id,
      accent: accent.id,
      swatches: [bg.sidebarColor, soft, primary] as [string, string, string],
      surfaceColor: bg.surfaceColor,
      buttonColor: button,
      inkColor: bg.inkColor,
      themeColor: bg.themeColor,
    };
  }),
);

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
