const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

function runFill(initialTitle = "", initialBody = "") {
  const events = [];
  const field = ({ value = "", contentEditable = false } = {}) => {
    let text = value;
    return {
      value,
      get innerText() {
        return text;
      },
      set textContent(next) {
        text = next;
      },
      isContentEditable: contentEditable,
      disabled: false,
      readOnly: false,
      placeholder: contentEditable ? "" : "标题",
      checkVisibility: () => true,
      getClientRects: () => [1],
      dispatchEvent: (event) => {
        events.push(event.type);
        return true;
      },
    };
  };
  const title = field({ value: initialTitle });
  const body = field({ value: initialBody, contentEditable: true });
  let onMessage;
  const document = {
    body: { innerText: "AlkaidSTART" },
    querySelectorAll(selector) {
      if (selector === "input[placeholder*='标题'],textarea[placeholder*='标题']") return [title];
      if (selector === "[contenteditable=true],textarea:not([placeholder*='标题'])") return [body];
      return [];
    },
    addEventListener() {},
  };
  vm.runInNewContext(fs.readFileSync(require.resolve("./observations.js"), "utf8"), {
    document,
    chrome: { runtime: { onMessage: { addListener: (listener) => (onMessage = listener) } } },
    location: { origin: "https://creator.xiaohongshu.com", pathname: "/publish/publish" },
    readVisibleIdentity: () => ({ uid: "123" }),
    InputEvent: class InputEvent {
      constructor(type) {
        this.type = type;
      }
    },
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    URL,
  });
  let answer;
  onMessage(
    {
      type: "creatorrelay:observe",
      identity: { uid: "123", nickname: "AlkaidSTART" },
      job: { operation: "fill", uid: "123", title: "任务标题", body: "任务正文" },
    },
    {},
    (result) => (answer = result),
  );
  return { answer, title, body, events };
}

test("confirmed fill writes title and body without a submit action", () => {
  const result = runFill();
  assert.deepEqual(JSON.parse(JSON.stringify(result.answer)), {
    path: "/publish/publish",
    result: { state: "filled" },
  });
  assert.equal(result.title.value, "任务标题");
  assert.equal(result.body.innerText, "任务正文");
  assert.deepEqual(result.events, ["input", "change", "input"]);
});

test("fill does not overwrite different content already on the page", () => {
  const result = runFill("已有标题", "已有正文");
  assert.match(result.answer.error, /未覆盖/);
  assert.equal(result.title.value, "已有标题");
  assert.equal(result.body.innerText, "已有正文");
  assert.deepEqual(result.events, []);
});
