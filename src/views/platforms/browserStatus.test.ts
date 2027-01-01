import { expect, it } from "vitest";
import { browserStatus } from "./browserStatus";

const account = { platformId: "xiaohongshu", uid: "" };
const page = { uid: "123456", nickname: "测试号" };
const bound = { ...account, uid: page.uid };

it("区分网页登录与本地绑定", () => {
  expect(browserStatus(account, page)).toMatchObject({
    label: "已登录 · 待绑定",
    identity: "测试号 · 123456",
    ready: false,
  });
  expect(browserStatus(bound, page)).toMatchObject({ label: "已登录", ready: true });
  expect(browserStatus(bound, { ...page, uid: "987654" })).toMatchObject({
    label: "账号不匹配",
    ready: false,
  });
});
it("未打开首页时不推断登录，禁用和其他平台保持原状态", () => {
  expect(browserStatus(bound, null)).toMatchObject({ label: "已绑定", ready: false });
  expect(browserStatus(account, null)?.label).toBe("待核对");
  expect(browserStatus(bound, { loginRequired: true })?.label).toBe("未登录");
  expect(browserStatus({ ...account, enabled: false }, page)).toBeNull();
  expect(browserStatus({ ...account, platformId: "zhihu" }, page)).toBeNull();
});
