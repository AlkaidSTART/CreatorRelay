export interface PlatformVisual {
  mark: string;
  color: string;
  badgeClass: string;
  avatarClass: string;
  barColor: string;
}

const NEUTRAL_BADGE = "border-line bg-subtle text-ink-secondary";
const NEUTRAL_AVATAR = "bg-subtle text-ink-secondary";

/* Refined editorial mineral palette for charts and platform accents */
const PLATFORM_VISUALS: Record<string, PlatformVisual> = {
  掘金: {
    mark: "稀",
    color: "#6C849A",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#6C849A",
  },
  Bilibili: {
    mark: "B",
    color: "#B4838D",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#B4838D",
  },
  知乎: {
    mark: "知",
    color: "#7E839F",
    badgeClass: "border-accent-border bg-accent-soft text-accent-deep",
    avatarClass: "bg-accent-soft text-accent-deep",
    barColor: "#7E839F",
  },
  CSDN: {
    mark: "C",
    color: "#B08268",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#B08268",
  },
  微信公众号: {
    mark: "微",
    color: "#638470",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#638470",
  },
  YouTube: {
    mark: "Y",
    color: "#A86C6A",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#A86C6A",
  },
  小红书: {
    mark: "红",
    color: "#B87A7C",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#B87A7C",
  },
  抖音: {
    mark: "抖",
    color: "#807A85",
    badgeClass: "border-accent-border bg-accent-soft text-accent-deep",
    avatarClass: "bg-accent-soft text-accent-deep",
    barColor: "#807A85",
  },
  快手: {
    mark: "快",
    color: "#B8936A",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#B8936A",
  },
  微博: {
    mark: "博",
    color: "#B59A62",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#B59A62",
  },
};

export function getPlatformVisual(platformName: string): PlatformVisual {
  return (
    PLATFORM_VISUALS[platformName] ?? {
      mark: platformName.slice(0, 1).toUpperCase() || "P",
      color: "#8B8175",
      badgeClass: "border-accent-border bg-accent-soft text-accent-deep",
      avatarClass: "bg-accent-soft text-accent-deep",
      barColor: "#8B8175",
    }
  );
}
