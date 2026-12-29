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
    name: "晨曦珊瑚",
    description: "纯净瓷白基底与鲜活珊瑚橙",
    isDark: false,
    swatches: ["#F4F4F6", "#FFECE7", "#E04A2B"],
    themeColor: "#f4f4f6",
  },
  {
    id: "taro",
    name: "靛紫曜光",
    description: "通透珍珠灰与电光鸢尾紫",
    isDark: false,
    swatches: ["#F4F3F9", "#ECE8FF", "#6347F5"],
    themeColor: "#f4f3f9",
  },
  {
    id: "matcha",
    name: "苔原翡翠",
    description: "清冽冷感白与深邃森系翠",
    isDark: false,
    swatches: ["#F1F6F4", "#E0F3EA", "#0B7A53"],
    themeColor: "#f1f6f4",
  },
  {
    id: "seasalt",
    name: "极光蔚蓝",
    description: "极简冰川白与宝石钴蓝",
    isDark: false,
    swatches: ["#F1F5FB", "#E2ECFF", "#1B64F2"],
    themeColor: "#f1f5fb",
  },
  {
    id: "espresso",
    name: "曜石深空",
    description: "高对比深锌层次与柔光靛蓝",
    isDark: true,
    swatches: ["#090A0D", "#25264A", "#7C7AFF"],
    themeColor: "#090a0d",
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
