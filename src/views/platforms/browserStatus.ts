import type { PlatformAccountItem } from "@/types/platform";

export type BrowserIdentity = { uid: string; nickname: string } | { loginRequired: true } | null;

export function browserStatus(
  account: Pick<PlatformAccountItem, "platformId" | "enabled" | "uid">,
  page: BrowserIdentity | undefined,
) {
  if (account.platformId !== "xiaohongshu" || account.enabled === false) return null;
  if (page && "loginRequired" in page)
    return { label: "未登录", tone: "muted", detail: "请在内置浏览器登录", ready: false } as const;
  if (!page?.uid)
    return {
      label: account.uid ? "已绑定" : "待核对",
      tone: "muted",
      detail: "打开创作首页核对登录状态",
      ready: false,
    } as const;
  if (account.uid && account.uid !== page.uid)
    return {
      label: "账号不匹配",
      tone: "err",
      detail: "当前网页与绑定账号不一致",
      ready: false,
    } as const;
  return {
    label: account.uid ? "已登录" : "已登录 · 待绑定",
    tone: "ok",
    detail: "内置浏览器 · " + (account.uid ? "身份一致" : "请确认绑定"),
    identity: [page.nickname, page.uid].filter(Boolean).join(" · "),
    ready: Boolean(account.uid),
  } as const;
}
