const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { webcrypto } = require("node:crypto");
const origin = "https://creator.xiaohongshu.com";
const code = (name) => fs.readFileSync(require.resolve("./" + name + ".js"), "utf8");
const field = (props = {}) => ({
  checkVisibility: () => true,
  getClientRects: () => [1],
  dispatchEvent() {},
  scrollIntoView() {},
  value: "",
  ...props,
});
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
async function simulate({ uid = "12345", existing = false, failed = false } = {}) {
  let editorListener,
    workerListener,
    onClick,
    timer,
    notice,
    uploads = 0,
    chosen = 0;
  const title = field(),
    body = field({ isContentEditable: true, innerText: "", focus() {} });
  const input = {
    files: [],
    multiple: true,
    accept: "image/png",
    dispatchEvent(e) {
      assert.equal(e.type, "change");
      uploads++;
    },
  };
  const document = {
    body: { innerText: "小红书账号：12345" },
    addEventListener(name, cb) {
      if (name === "click") onClick = cb;
    },
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    execCommand(cmd, _, s) {
      assert.equal(cmd, "insertText");
      body.innerText += s;
      return true;
    },
    querySelectorAll(s) {
      if (s.includes(".upload-error") && failed && uploads) return [field()];
      if (s === "input[type=file]") return [input];
      if (s.includes("role=alert")) return notice ? [notice] : [];
      if (s.includes(".topic-item"))
        return [
          field({
            innerText: "#旅行",
            click() {
              chosen++;
            },
          }),
        ];
      if (!uploads && !existing) return [];
      if (s.startsWith("input[placeholder")) return [title];
      if (s.includes(".ProseMirror")) return [body];
      return [];
    },
  };
  const editor = {
    id: 1,
    windowId: 1,
    url: origin + "/publish/publish?target=image",
    active: true,
    status: "complete",
    incognito: false,
  };
  const home = { ...editor, id: 2, url: origin + "/new/home", active: false };
  const sender = { tab: editor, frameId: 0, url: editor.url };
  const page = vm.createContext({
    document,
    location: new URL(editor.url),
    URLSearchParams,
    File,
    Event,
    InputEvent: Event,
    atob,
    DataTransfer: class {
      files = [];
      items = { add: (f) => this.files.push(f) };
    },
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    setTimeout,
    clearInterval() {},
    setInterval(cb) {
      timer = cb;
    },
    chrome: {
      runtime: {
        onMessage: {
          addListener(fn) {
            editorListener = fn;
          },
        },
        sendMessage(msg) {
          workerListener(msg, sender, () => {});
        },
      },
    },
  });
  for (const name of ["identity", "observations", "compose"]) vm.runInContext(code(name), page);
  const data = {};
  const hook = { addListener() {} };
  const worker = vm.createContext({
    crypto: webcrypto,
    TextEncoder,
    URL,
    setTimeout,
    self: { location: { origin: "chrome-extension://test" } },
    navigator: { userAgent: "Macintosh", userAgentData: { brands: [{ brand: "Google Chrome" }] } },
    chrome: {
      storage: {
        local: { get: async () => ({ ...data }), set: async (obj) => Object.assign(data, obj) },
      },
      tabs: {
        create: async (opts) => (opts.url === editor.url ? editor : home),
        get: async (id) => (id === 1 ? editor : home),
        remove: async () => {},
        sendMessage: async (id, msg) =>
          id === 2 ? { uid } : new Promise((resolve) => editorListener(msg, {}, resolve)),
      },
      runtime: {
        getURL: (s) => s,
        onMessage: {
          addListener(fn) {
            workerListener = fn;
          },
        },
        onStartup: hook,
        onInstalled: hook,
      },
      alarms: { onAlarm: hook, create() {} },
    },
  });
  vm.runInContext(code("worker"), worker);
  const advance = vm.runInContext(
    `context={device:"d",scope:"w"};job={request:"abc",uid:"12345",operation:"compose",expires:Date.now()/1000+300,post:{title:"模拟图文",body:"记录 #日常",tags:["日常","旅行","#旅行"],count:2}};advanceCompose`,
    worker,
  );
  const progress = () => vm.runInContext("heartbeat().progress", worker);
  await advance({});
  assert.equal(progress().stage, "接收图片 0/2");
  assert.equal(progress().request, "abc");
  assert.equal(progress().post, undefined);
  for (let index = 0; index < 2; index++)
    await advance({ image: { index, mime: "image/png", data: png } });
  return {
    title,
    body,
    input,
    uploads,
    progress,
    chosen,
    data,
    click(isTrusted) {
      onClick({ isTrusted, target: { closest: () => ({ innerText: "发布" }) } });
    },
    get timer() {
      return timer;
    },
    success() {
      notice = field({
        innerText: "发布成功",
        querySelectorAll: () => [
          field({ href: "https://www.xiaohongshu.com/explore/1234567890abcdef12345678" }),
        ],
      });
      timer();
    },
  };
}
test("local mock: ordered PNGs, editor, exact topic, trusted gesture and receipt", async () => {
  const s = await simulate();
  assert.equal(s.uploads, 1);
  assert.match(s.progress().stage, /亲自发布/);
  assert.equal(s.input.files.map((f) => f.name).join(","), "1.png,2.png");
  assert.equal(Buffer.from(await s.input.files[0].arrayBuffer()).toString("base64"), png);
  assert.equal(s.title.value, "模拟图文");
  assert.equal(s.body.innerText, "记录 #日常 #旅行");
  assert.equal(s.chosen, 1);
  assert.equal(s.data["event:abc"], undefined);
  s.click(false);
  assert.equal(s.timer, undefined);
  s.click(true);
  assert.equal(s.progress().stage, "等待平台回执");
  assert.equal(s.data["event:abc"], undefined);
  s.success();
  await new Promise((resolve) => setImmediate(resolve));
  const result = s.data["event:abc"].result;
  assert.equal(result.userClick, true);
  assert.equal(result.state, "success");
  assert.equal(result.noteId, "1234567890abcdef12345678");
});
test("local mock: refuse wrong account and occupied draft", async () => {
  await assert.rejects(simulate({ uid: "99999" }), /账号不匹配/);
  await assert.rejects(simulate({ failed: true }), /未完整写入|上传失败/);
  await assert.rejects(simulate({ existing: true }), /已有草稿/);
});
