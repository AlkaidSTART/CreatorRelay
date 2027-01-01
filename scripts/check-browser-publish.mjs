import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

// Verify the desktop preview and hook without calling any external platform.
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [
    {
      name: "browser-publish-fixture",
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
import { PublishPreviewModal } from "/src/views/publishing/components/PublishPreviewModal.tsx";
import { usePublishing } from "/src/views/publishing/hooks/usePublishing.ts";
import { useOperationsStore } from "/src/stores/operationsStore.ts";
const task={id:"task-1",platformName:"小红书",accountAlias:"测试号",platformId:"xiaohongshu",contentKind:"imageText", title:"春日图集",body:"第一场春雨",tags:["图集"],media:[{id:"a",order:1,originalName:"spring.jpg"}],contentVersion:"v1",executionMode:"manual",status:"CREATED"};
window.events=[];
window.isTauri=true;
window.__TAURI_INTERNALS__={invoke:async(cmd,args)=>{window.events.push({cmd,args});return "测试完成"}};
const preview={task,taskId:task.id,confirmationToken:"preview",executionMode:"manual",validation:{ok:true,issues:[]},actions:[{id:"browser_publish",available:true}],capability:"unavailable",capabilityReason:"未绑定适配器"};
useOperationsStore.setState({tasks:[task],preview,initialize:async()=>{},loadTasks:async()=>{},confirmTask:async(id,token)=>{
  window.events.push({id,token});
  return {...task,status:"NEEDS_MANUAL_ACTION",nextAction:"browser_publish"};
}});
window.fallback=()=>useOperationsStore.setState({preview:{...preview,actions:[{id:"browser_publish",available:false,reason:"封面不同"}]}});
function Demo(){return React.createElement(PublishPreviewModal,usePublishing().publishPreviewModal)}
createRoot(document.querySelector("#root")).render(React.createElement(MemoryRouter,null,React.createElement(Demo)));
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
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(server.resolvedUrls.local[0] + "check.html");
  const upload = page.getByRole("button", { name: "上传并核对" });
  await upload.waitFor();
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("测试号") && text.includes("spring.jpg") && text.includes("#图集"));
  assert.doesNotMatch(text, /unavailable|未绑定适配器|人工发布|内容版本/);
  await upload.click();
  await page.waitForFunction(() => window.events.some((e) => e.cmd === "xhs_compose"));
  assert.deepEqual(await page.evaluate(() => window.events), [
    { id: "task-1", token: "preview" },
    { cmd: "xhs_compose", args: { publish: true, taskId: "task-1", version: "v1" } },
  ]);
  await page.evaluate(() => window.fallback());
  await page.getByText(/封面不同/).waitFor();
  await page.getByRole("button", { name: "进入人工发布" }).click();
  assert.equal(
    await page.evaluate(() => window.events.filter((e) => e.cmd === "xhs_compose").length),
    1,
  );
  console.log("PASS: preview, confirmation, browser dispatch and manual fallback");
} finally {
  await browser?.close();
  await server.close();
}
