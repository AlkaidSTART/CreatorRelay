const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "identity.js"), "utf8");

function readIdentity(innerText) {
  let listener;
  const context = {
    document: { body: { innerText } },
    chrome: { runtime: { onMessage: { addListener: (callback) => (listener = callback) } } },
  };
  vm.runInNewContext(source, context);

  let result;
  listener({ type: "creatorrelay:read-identity" }, {}, (identity) => (result = identity));
  return result;
}

test("reads nickname before separate profile metrics", () => {
  const identity = readIdentity(
    "AlkaidSTART\n5 关注数\n2 粉丝数\n22 获赞与收藏\n小红书账号: 11569759933",
  );

  assert.equal(identity.nickname, "AlkaidSTART");
  assert.equal(identity.uid, "11569759933");
});

test("ignores metric labels containing zero-width characters", () => {
  const identity = readIdentity(
    "AlkaidSTART\n5\u200b 关注数\n2 粉丝数\n22 获赞与收藏\n小红书账号: 11569759933",
  );

  assert.equal(identity.nickname, "AlkaidSTART");
});

test("ignores a compact combined metrics line", () => {
  const identity = readIdentity(
    "AlkaidSTART\n5 关注数 2 粉丝数 22 获赞与收藏\n小红书账号: 11569759933",
  );

  assert.equal(identity.nickname, "AlkaidSTART");
});

test("does not return an identity without a visible account ID", () => {
  assert.equal(readIdentity("AlkaidSTART\n创作服务平台"), null);
});
