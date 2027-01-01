import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

// Exercise native pointer and keyboard defaults against the real workspace component.
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [
    {
      name: "browser-input-fixture",
      configureServer(server) {
        server.middlewares.use("/check.html", async (_, res) => {
          res.setHeader("Content-Type", "text/html");
          res.end(
            await server.transformIndexHtml(
              "/check.html",
              `<!doctype html><div id="root" style="height:600px"></div>
<script type="module">
import "/src/index.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { BrowserRouteListener, BrowserWorkspace } from "/src/features/creator-center/BrowserWorkspace.tsx";
const canvas = document.createElement("canvas");
const data = canvas.toDataURL("image/jpeg").split(",")[1];
window.events = [];
window.isTauri = true;
window.__TAURI_INTERNALS__ = {
  transformCallback: () => 1,
  invoke: async (cmd,args) => {
    if (cmd==="browser_view") return {generation:"1",preferred:"A",current:args.selected||"A",
      tabs:(window.testTabs||["A","B"]).map(id=>({id,accountId:id,alias:id,title:"Test",platformId:"xiaohongshu",origin:"https://example.test"}))};
    if (cmd==="browser_stream") { args.frames.onmessage(data); return "stream"; }
    if (cmd==="browser_input") window.events.push(args);
  }
};
createRoot(document.querySelector("#root")).render(React.createElement(MemoryRouter,{initialEntries:["/browser"]},React.createElement(BrowserRouteListener),React.createElement(BrowserWorkspace)));
</script>`,
            ),
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(server.resolvedUrls.local[0] + "check.html");
  const image = page.getByAltText("Moltskin 当前网页");
  async function type(account, text) {
    await page.waitForFunction(
      () => document.querySelector('img[alt="Moltskin 当前网页"]')?.naturalWidth,
    );
    await image.click();
    assert.equal(await page.evaluate(() => document.activeElement.tagName), "TEXTAREA");
    await page.keyboard.type(text);
    await page.keyboard.press("Backspace");
    await page.keyboard.insertText("中文");
    const result = await page.evaluate(
      (id) => ({
        focus: document.activeElement.tagName,
        inputs: window.events.filter((e) => e.accountId === id).map((e) => e.input),
      }),
      account,
    );

    assert.equal(result.focus, "TEXTAREA");
    assert.equal(
      result.inputs
        .filter((i) => i.kind === "text")
        .map((i) => i.text)
        .join(""),
      text + "中文",
    );
    assert.ok(result.inputs.some((i) => i.key === "Backspace" && i.down));
  }
  await type("A", "13800138000");
  const tabs = page.getByRole("group", { name: "切换网页" }).getByRole("button");
  assert.equal(await tabs.count(), 2);
  const [a, b] = await Promise.all([tabs.first().boundingBox(), tabs.last().boundingBox()]);
  assert.ok(a.y === b.y && a.x + a.width <= b.x);
  assert.equal(await tabs.first().getAttribute("aria-pressed"), "true");
  await tabs.last().click();
  assert.equal(await tabs.last().getAttribute("aria-pressed"), "true");
  await type("B", "012345");
  await page.evaluate(() => {
    window.testTabs = ["A", "B", ...Array.from({ length: 10 }, (_, i) => "运营账号" + i)];
  });
  await tabs.nth(11).waitFor();
  const group = page.getByRole("group", { name: "切换网页" });
  assert.ok(await group.evaluate((el) => el.scrollWidth > el.clientWidth));
  await tabs.last().click();
  assert.equal(await tabs.last().getAttribute("aria-pressed"), "true");
  assert.ok(await group.evaluate((el) => el.scrollLeft > 0));
  await type("运营账号9", "002");
  console.log("PASS: click focus, phone, code, Backspace, text and account switch");
} finally {
  await browser?.close();
  await server.close();
}
