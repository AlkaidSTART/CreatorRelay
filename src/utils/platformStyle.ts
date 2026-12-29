export interface PlatformVisual {
  mark: string;
  color: string;
  badgeClass: string;
  avatarClass: string;
  barColor: string;
}

const NEUTRAL_BADGE = "border-line bg-subtle text-ink-secondary";
const NEUTRAL_AVATAR = "bg-subtle text-ink-secondary";

/* Pure neutral palette: platforms are distinguished by mark, not hue */
const PLATFORM_VISUALS: Record<string, PlatformVisual> = {
  掘金: {
    mark: "稀",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  Bilibili: {
    mark: "B",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  知乎: {
    mark: "知",
    color: "#737373",
    badgeClass: "border-accent-border bg-accent-soft text-accent-deep",
    avatarClass: "bg-accent-soft text-accent-deep",
    barColor: "#737373",
  },
  CSDN: {
    mark: "C",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  微信公众号: {
    mark: "微",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  YouTube: {
    mark: "Y",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  小红书: {
    mark: "红",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  抖音: {
    mark: "抖",
    color: "#737373",
    badgeClass: "border-accent-border bg-accent-soft text-accent-deep",
    avatarClass: "bg-accent-soft text-accent-deep",
    barColor: "#737373",
  },
  快手: {
    mark: "快",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
  微博: {
    mark: "博",
    color: "#737373",
    badgeClass: NEUTRAL_BADGE,
    avatarClass: NEUTRAL_AVATAR,
    barColor: "#737373",
  },
};

export function getPlatformVisual(platformName: string): PlatformVisual {
  return (
    PLATFORM_VISUALS[platformName] ?? {
      mark: platformName.slice(0, 1).toUpperCase() || "P",
      color: "#737373",
      badgeClass: "border-accent-border bg-accent-soft text-accent-deep",
      avatarClass: "bg-accent-soft text-accent-deep",
      barColor: "#737373",
    }
  );
}
