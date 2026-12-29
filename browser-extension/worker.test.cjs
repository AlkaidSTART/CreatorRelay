const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { webcrypto, createHmac, randomUUID } = require("node:crypto");

test("identity delivery waits for matching workspace and isolates old pairings", async () => {
  const device = randomUUID(),
    secret = randomUUID();
  const event = { id: "current", device, scope: "one", type: "identity" };
  const data = {
    device,
    secret,
    "event:current": event,
    "event:old": { ...event, id: "old", device: "old" },
  };
  const local = {
    get: async () => ({ ...data }),
    set: async (values) => Object.assign(data, values),
    remove: async (keys) => [keys].flat().forEach((key) => delete data[key]),
  };
  const hook = { addListener() {} };
  let socket;
  let expectRevocation = false;
  const sent = [];
  class WebSocket {
    constructor() {
      socket = this;
      this.readyState = 1;
    }
    send(value) {
      sent.push(JSON.parse(value));
    }
    close() {
      assert.ok(expectRevocation, "unexpected close");
      this.readyState = 3;
      this.onclose();
    }
  }
  vm.runInNewContext(fs.readFileSync(require.resolve("./worker.js"), "utf8"), {
    navigator: { userAgent: "Macintosh", userAgentData: { brands: [{ brand: "Google Chrome" }] } },
    WebSocket,
    crypto: webcrypto,
    TextEncoder,
    setTimeout() {},
    clearTimeout() {},
    chrome: {
      storage: { local },
      runtime: { getURL: (x) => x, onMessage: hook, onStartup: hook, onInstalled: hook },
      alarms: { onAlarm: hook, create() {} },
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  const receive = (msg) => socket.onmessage({ data: JSON.stringify(msg) });
  const nonce = randomUUID();
  await receive({ nonce });
  const { salt } = sent.shift();
  await receive({
    proof: createHmac("sha256", secret).update(`server:${nonce}:${device}:${salt}`).digest("hex"),
  });
  assert.deepEqual(sent.shift(), { composeProtocol: 1 });
  await receive({ scope: "two" });
  await receive({ poll: true });
  assert.deepEqual(sent.shift(), { composeProtocol: 1 });
  assert.equal(data.identityPaused, "current");
  assert.ok(data["rejected:old"]);
  assert.ok(!data["event:old"]);
  await receive({ scope: "one" });
  await receive({ poll: true });
  assert.deepEqual(sent.shift(), { composeProtocol: 1, event });
  await receive({ scope: "one", ack: event.id });
  assert.ok(!data["event:current"]);
  assert.equal(data.identityPaused, null);

  expectRevocation = true;
  data.identityTransfer = { id: "pending" };
  data["event:pending"] = { ...event, id: "pending" };
  await receive({ error: "revoked" });
  assert.equal(socket.readyState, 3);
  assert.equal(data.revoked, true);
  assert.equal(data.seen, 0);
  assert.equal(data.secret, null);
  assert.equal(data.device, null);
  assert.equal(data.identityTransfer, null);
  assert.ok(data["event:pending"], "revocation must not silently discard queued work");
});
