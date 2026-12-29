export type ThemeId = "peach" | "matcha" | "espresso";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  description: string;
  isDark: boolean;
  /** [sidebar, secondary container, accent gold/pine/brass] */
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
    id: "peach",
    name: "素瓷香槟",
    subtitle: "Porcelain Champagne",
    description: "暖瓷素白与曜黑墨色，点缀哑光香槟金",
    isDark: false,
    swatches: ["#F2EFE9", "#EEE7DB", "#8F6F3E"],
    surfaceColor: "#FDFCFA",
    buttonColor: "#211E1A",
    inkColor: "#1C1916",
    themeColor: "#f2efe9",
  },
  {
    id: "matcha",
    name: "青釉墨松",
    subtitle: "Celadon Pine",
    description: "宣纸青灰基底与松烟墨绿，宁静雅致",
    isDark: false,
    swatches: ["#EEF0EC", "#E4E9DF", "#4C5D43"],
    surfaceColor: "#FCFDFB",
    buttonColor: "#273024",
    inkColor: "#181D17",
    themeColor: "#eef0ec",
  },
  {
    id: "espresso",
    name: "曜石古金",
    subtitle: "Obsidian Brass",
    description: "丝绒暖黑炭灰与拉丝古铜金，沉稳内敛",
    isDark: true,
    swatches: ["#11100E", "#2A2621", "#C9A86C"],
    surfaceColor: "#1D1A17",
    buttonColor: "#C9A86C",
    inkColor: "#F2EDE4",
    themeColor: "#11100e",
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
