import { type StatusTone } from "@/components/StatusText";
import { PLATFORM_CATEGORIES } from "@/data/demoData";
import type {
  AccountStatus,
  AuthChallenge,
  DeletionPreview,
  PlatformAccountItem,
  PlatformAuthMethod,
  PlatformCatalogEntry,
  PlatformCategory,
} from "@/types/platform";

export const ACCOUNT_STATUS_META: Record<AccountStatus, { label: string; tone: StatusTone }> = {
  ACTIVE: { label: "会话有效", tone: "ok" },
  AUTHENTICATING: { label: "验证中", tone: "warn" },
  EXPIRED: { label: "会话已过期", tone: "err" },
  NEEDS_REAUTH: { label: "需重新授权", tone: "warn" },
  UNAUTHORIZED: { label: "未登录", tone: "muted" },
  ERROR: { label: "校验失败", tone: "err" },
  DISABLED: { label: "已禁用", tone: "muted" },
};

export const CAPABILITY_LABEL: Record<string, string> = {
  supported: "可用",
  restricted: "受限",
  experimental: "实验",
  unsupported: "不支持",
};

export const AUTH_METHOD_LABEL: Record<string, string> = {
  browser: "系统浏览器",
  oauth: "官方 OAuth",
  manual: "人工流程",
  embeddedWebView: "内置 WebView",
};

export const categoryFilterOptions: Array<{ id: "ALL" | PlatformCategory; label: string }> = [
  { id: "ALL", label: "全部类型" },
  ...PLATFORM_CATEGORIES.map((category) => ({ id: category.id, label: category.label })),
];

export type EditState = {
  accountId: string;
  alias: string;
  enabled: boolean;
  isDefault: boolean;
  profileId?: string | null;
};

export type AuthState = {
  accountId: string;
  challenge: AuthChallenge;
};

export type ManualPrompt = {
  accountId: string;
  platformId: string;
  title: string;
  steps: string[];
  loginUrl?: string | null;
};

export type DeleteState = {
  accountId: string;
  preview: DeletionPreview;
  credentials: boolean;
  sessions: boolean;
  historyRetainedUnderstood: boolean;
};

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function formatCheckedAt(value?: string | null) {
  if (!value) return "尚未检测";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function usableAuthMethod(platform?: PlatformCatalogEntry): PlatformAuthMethod | undefined {
  return platform?.authMethods.find((method) => method.available && method.method === "browser");
}

export function capabilitySummary(account: PlatformAccountItem): string {
  const { contentRead, contentPublish, analytics } = account.capabilities;
  const restricted: string[] = [];
  if (contentRead !== "supported")
    restricted.push(`读取:${CAPABILITY_LABEL[contentRead] ?? contentRead}`);
  if (contentPublish !== "supported")
    restricted.push(`发布:${CAPABILITY_LABEL[contentPublish] ?? contentPublish}`);
  if (analytics !== "supported")
    restricted.push(`分析:${CAPABILITY_LABEL[analytics] ?? analytics}`);
  if (restricted.length === 0) return "读 / 发 / 分析可用";
  return restricted.join(" · ");
}
