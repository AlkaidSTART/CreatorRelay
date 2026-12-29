// Headless isolated profile. Resolve no external hosts, and fulfill every
// permitted document from memory so the unmodified origin guards still run.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const [profile, ext] = process.argv.slice(2);
const origin = "https://creator.xiaohongshu.com";
const note = "1234567890abcdef12345678";
const home = "<meta charset=utf-8><p>本地模拟</p><p>小红书账号：12345</p>";
const editor =
  home +
  `
<main id="offline-xhs">
<input id="images" type="file" accept="image/png" multiple>
<section hidden>
<input placeholder="标题">
<div class="ProseMirror" contenteditable="true"></div>
<div class="topic-item" hidden>#旅行</div>
<button type="button">发布</button>
</section>
</main>
<script>
 const root=document.querySelector("main"), body=root.querySelector(".ProseMirror"),topic=root.querySelector(".topic-item");
 const files=root.querySelector("#images");
 files.onchange=async()=>{
   root.dataset.uploads=String(Number(root.dataset.uploads||0)+1);
   for(const file of files.files){
     const image=new Image();
     image.src=URL.createObjectURL(file);
     await image.decode();
     image.className="img-preview";
     root.append(image);
   }
   root.querySelector("section").hidden=false;
 };
 body.oninput=()=>{topic.hidden=!body.innerText.includes("#旅行")};
 topic.onclick=()=>{root.dataset.topic="旅行";topic.hidden=true};
 root.querySelector("button").onclick=e=>{
   if(!e.isTrusted)throw Error("expected trusted input");
   root.dataset.clicks=String(Number(root.dataset.clicks||0)+1);
   root.insertAdjacentHTML("beforeend",'<div role="status">发布成功！<a href="https://www.xiaohongshu.com/explore/${note}">作品</a></div>');
 };
</script>`;
let homes = 0,
  editors = 0;
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash, X509Certificate } from "node:crypto";
const keyFile = profile + ".key";
const cert = execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=localhost",
    "-keyout",
    keyFile,
  ],
  { stdio: ["ignore", "pipe", "ignore"] },
);
const pin = createHash("sha256")
  .update(new X509Certificate(cert).publicKey.export({ type: "spki", format: "der" }))
  .digest("base64");
const server = createServer({ cert, key: readFileSync(keyFile) }, (req, res) => {
  const path = req.url.split("?")[0];
  if (req.method !== "GET" || !["/new/home", "/publish/publish"].includes(path)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; script-src 'unsafe-inline'; img-src blob:; form-action 'none'",
  });
  if (path === "/new/home") {
    homes++;
    res.end(home);
  } else {
    editors++;
    res.end(editor);
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
server.unref();
const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.BRIDGE_BROWSER,
  headless: true,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [
    "--headless=new",
    "--no-proxy-server",
    "--host-resolver-rules=MAP creator.xiaohongshu.com 127.0.0.1:" +
      server.address().port +
      ", MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--ignore-certificate-errors-spki-list=" + pin,
    "--disable-background-networking",
    "--load-extension=" + ext,
    "--disable-extensions-except=" + ext,
  ],
});
try {
  context.setDefaultTimeout(25000);
  const popup = context.pages()[0];
  popup.on("pageerror", (e) => console.error(e.message));
  await popup.goto("chrome-extension://bbeinblkgohaajkchbhmioakcdchdlfm/popup.html");
  await popup.waitForFunction(() =>
    document.querySelector("#status").innerText.includes("尚未配对"),
  );
  async function until(check) {
    const end = Date.now() + 25000;
    while (Date.now() < end) {
      const result = await check();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw Error("Timed out: " + check.toString());
  }
  await popup.fill("#pair-code", process.env.TEST_PAIR);
  await popup.click("#connect");
  await popup.waitForFunction(() => document.querySelector("#status").innerText.includes("已连接"));
  console.log("connected");
  await until(() => context.pages().find((p) => p.url().includes("probe.html")));
  console.log("probe opened");
  const account = await context.newPage();
  await account.goto(origin + "/new/home");
  await account.bringToFront();
  await popup.evaluate(() => document.querySelector("#identify").click());
  await popup.waitForFunction(
    () => document.querySelector("#identity-result").innerText.includes("已收到"),
    null,
    { polling: 200 },
  );
  console.log("paired and identified local account");
  const page = await until(() => context.pages().find((p) => p.url().includes("/publish/publish")));
  await page.waitForSelector('#offline-xhs[data-topic="旅行"]');
  await page.waitForTimeout(800);
  const state = await page.locator("#offline-xhs").evaluate((el) => ({
    uploads: el.dataset.uploads,
    clicks: el.dataset.clicks || "0",
    widths: [...el.querySelectorAll("img")].map((i) => i.naturalWidth),
    title: el.querySelector("[placeholder]").value,
    body: el.querySelector(".ProseMirror").innerText.replace(/\s+/g, " "),
  }));
  console.log("before local confirmation", state);
  assert.deepEqual(state, {
    uploads: "1",
    clicks: "0",
    widths: [1, 2],
    title: "模拟图文",
    body: "测试正文 #旅行",
  });
  assert.equal(editors, 1);
  const transfer = () =>
    popup.evaluate(async () => (await chrome.storage.local.get("jobTransfer")).jobTransfer);
  assert.equal(await transfer(), null);
  assert.equal(homes, 3);
  await page.locator("#offline-xhs button").click();
  await until(async () => (await transfer())?.status === "received");
  assert.equal(await page.locator("#offline-xhs").getAttribute("data-clicks"), "1");
  assert.equal(homes, 4);
  console.log("local receipt acknowledged", { homes, editors });
} catch (e) {
  for (const p of context.pages())
    console.error(
      p.url().split("#")[0],
      await p
        .locator("body")
        .innerText({ timeout: 1000 })
        .catch(() => "closed"),
    );
  throw e;
} finally {
  await context.close();
  server.close();
}
