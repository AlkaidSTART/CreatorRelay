import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const run = new (async () => {}).constructor(
  "input",
  "document",
  "location",
  "setTimeout",
  readFileSync(new URL("../src-tauri/src/browser_bridge/xhs_engage.js", import.meta.url), "utf8"),
);
function fixture({
  uid = "12345",
  liked = false,
  receipt = true,
  keyword = "旅行",
  input = {},
} = {}) {
  const actions = [];
  const owner = "/user/profile/abc";
  const location = { pathname: input.selected?.path ?? "/explore" };
  const el = (props) => ({ getClientRects: () => [1], ...props });
  const editor = el({ innerText: "", focus() {} });
  const item = {
    querySelector: (s) => (s === ".author a" ? { pathname: owner } : { innerText: "评论" }),
  };
  const elements = {
    "#detail-desc": el({ innerText: "沿海骑行" }),
    "#detail-title": el({ innerText: "旅行" }),
    ".interact-container .like-wrapper": el({
      querySelector: () => ({ href: { baseVal: liked ? "#liked" : "#like" } }),
      click() {
        actions.push("like");
        liked = true;
      },
    }),
    '#content-textarea[contenteditable="true"]': editor,
    "button.submit:not([disabled])": el({
      innerText: "发送",
      click() {
        actions.push("send");
        if (receipt) elements[".comment-item"] = item;
      },
    }),
  };
  const note = el({ querySelectorAll: (s) => (elements[s] ? [elements[s]] : []) });
  const card = {
    querySelector: () => null,
    querySelectorAll: (s) =>
      s === ".title"
        ? [elements["#detail-title"]]
        : [
            {
              pathname: "/explore/abc",
              getClientRects: () => [1],
              click() {
                location.pathname = this.pathname;
              },
            },
          ],
  };
  const document = {
    querySelectorAll: (s) =>
      s.includes(".side-bar")
        ? [{ pathname: owner }]
        : s === "section.note-item"
          ? [card]
          : s === "section.note-item .title"
            ? [el()]
            : s === "#noteContainer"
              ? [note]
              : [],
    createElement: () => ({
      style: {},
      contentDocument: { querySelector: () => ({ textContent: "小红书号：12345" }) },
      remove() {},
    }),
    body: { append() {} },
    execCommand(_, __, text) {
      editor.innerText = text;
      return true;
    },
  };
  return {
    actions,
    result: run({ uid, keyword, comment: "评论", ...input }, document, location, (cb) => cb()),
  };
}
test("one like and comment with receipt", async () => {
  const f = fixture();
  assert.match((await f.result).status, /本人评论/);
  assert.deepEqual(f.actions, ["like", "send"]);
});
test("wrong identity", async () => {
  const f = fixture({ uid: "9" });
  await assert.rejects(f.result, /不一致/);
  assert.deepEqual(f.actions, []);
});
test("skip liked and unrelated content", async () => {
  for (const opts of [{ liked: true }, { keyword: "其他" }]) {
    const f = fixture(opts);
    await f.result;
    assert.deepEqual(f.actions, []);
  }
});
test("no retry without receipt", async () => {
  const f = fixture({ receipt: false });
  assert.equal((await f.result).uncertain, true);
  assert.deepEqual(f.actions, ["like", "send"]);
});
test("read note before writing and recheck when resuming", async () => {
  const first = fixture({ input: { inspect: true } });
  const selected = await first.result;
  assert.equal(selected.text, "沿海骑行");
  assert.deepEqual(first.actions, []);
  const resumed = fixture({ input: { selected } });
  assert.equal((await resumed.result).sent, true);
  const changed = fixture({ input: { selected: { ...selected, text: "其他" } } });
  await assert.rejects(changed.result, /变化/);
  assert.deepEqual(changed.actions, []);
});
test("skip historical notes", async () => {
  const f = fixture({ input: { seen: ["/explore/abc"] } });
  assert.match((await f.result).status, /没有/);
  assert.deepEqual(f.actions, []);
});
