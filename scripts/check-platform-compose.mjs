import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const script = (name) =>
  readFileSync(
    new URL("../src-tauri/src/browser_bridge/platform_" + name + ".js", import.meta.url),
    "utf8",
  );
const compose = script("compose");
const identity = script("identity");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) => route.abort());
  for (const [id, kind, button] of [
    ["csdn", "article", "发布文章"],
    ["juejin", "article", "确定并发布"],
    ["zhihu", "article", "发布"],
    ["weibo", "imageText", "发送"],
    ["wechat", "article", "发表"],
    ["douyin", "imageText", "发布"],
    ["kuaishou", "video", "发布"],
    ["youtube", "video", "Publish"],
    ["bilibili", "video", "立即投稿"],
  ]) {
    const count = Number(kind !== "article");
    const job = {
      id,
      kind,
      title: "测试标题",
      body: "测试正文",
      tags: ["测试"],
      count,
      cover: false,
    };
    const run = (mode, review = null) =>
      page.evaluate(
        "(" +
          compose +
          ")(" +
          JSON.stringify(job) +
          ',"' +
          mode +
          '",' +
          JSON.stringify(review) +
          ")",
      );
    await page.setContent(`<header>UID：123456</header><input placeholder="标题"><textarea placeholder="正文"></textarea>
      <input type=file accept="${kind === "video" ? "video" : "image"}/*"><button onclick="this.dataset.clicked='yes'">${button}</button>`);
    assert.equal((await page.evaluate("(" + identity + ')("' + id + '")')).uid, "123456");
    await page.locator("header").evaluate((el) => (el.innerText += " UID:654321"));
    assert.equal(await page.evaluate("(" + identity + ')("' + id + '")'), null);
    assert.equal(await run("editor"), true);
    await run("empty");
    if (count) {
      const input = await page.evaluateHandle(
        "(" + compose + ")(" + JSON.stringify(job) + ',"media",null)',
      );
      assert.equal(await input.evaluate((el) => el.type), "file");
      await page.evaluate(() =>
        document.body.insertAdjacentHTML(
          "beforeend",
          '<div class="preview"><img width=20 height=20 src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></div>',
        ),
      );
    }
    await run("fill");
    await assert.rejects(run("empty"), /已有草稿/);
    const state = await run("inspect");
    assert.equal(state.label, button);
    await assert.rejects(run("submit", { ...state, url: "changed" }), /页面已变化/);
    assert.equal(await page.locator("button").getAttribute("data-clicked"), null);
    await run("submit", state);
    assert.equal(await page.locator("button").getAttribute("data-clicked"), "yes");
    assert.equal(await run("receipt"), null);
    await page.evaluate(() =>
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div role="alert">发布成功 测试标题 <a href="https://example.org/post">查看</a></div>',
      ),
    );
    assert.equal(await run("receipt"), "https://example.org/post");
    console.log("PASS", id);
  }
} finally {
  await browser.close();
}
