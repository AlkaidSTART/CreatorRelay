const store = chrome.storage.local;
const page = chrome.runtime.getURL("probe.html");
let socket,
  context,
  retry = 1000,
  connecting = false;
const uuid = () => crypto.randomUUID();
const encode = (s) => new TextEncoder().encode(s);
async function proof(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, encode(text))), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
async function connect() {
  if (socket || connecting) return;
  connecting = true;
  const { secret, device } = await store.get(["secret", "device"]);
  connecting = false;
  if (!secret) return;
  const ws = (socket = new WebSocket("ws://127.0.0.1:47631/bridge"));
  let expected,
    ready = false,
    deadline;
  const watchdog = () => {
    clearTimeout(deadline);
    deadline = setTimeout(() => ws.close(), 10000);
  };
  watchdog();
  ws.onclose = () => {
    clearTimeout(deadline);
    if (socket !== ws) return;
    context = null;
    socket = null;
    setTimeout(connect, retry);
    retry = Math.min(30000, retry * 2);
  };
  async function poll() {
    const data = await store.get(null);
    const events = Object.entries(data)
      .filter(([k]) => k.startsWith("event:"))
      .map(([, v]) => v);
    if (socket !== ws || data.device !== device) return;
    const eligible = [];
    let paused = null;
    for (const item of events) {
      if (item.type !== "identity") {
        eligible.push(item);
      } else if (!item.scope || item.device !== device) {
        await store.set({ ["rejected:" + item.id]: { ...item, reason: "identity_invalid" } });
        await store.remove("event:" + item.id);
      } else if (item.scope !== context?.scope) {
        paused = item.id;
      } else {
        eligible.push(item);
      }
    }
    await store.set({ identityPaused: paused });
    const event = eligible.sort((a, b) => (a.lastTry || 0) - (b.lastTry || 0))[0];
    if (event) await store.set({ ["event:" + event.id]: { ...event, lastTry: Date.now() } });
    if (ws.readyState === 1) {
      ws.send(JSON.stringify({ event }));
      watchdog();
    }
  }
  async function receive({ data }) {
    clearTimeout(deadline);
    const msg = JSON.parse(data);
    if (!ready) {
      if (!expected) {
        if (!/^[a-f0-9-]{36}$/.test(msg.nonce)) return ws.close();
        const salt = uuid(),
          input = [msg.nonce, device, salt].join(":");
        expected = await proof(secret, "server:" + input);
        ws.send(JSON.stringify({ device, salt, proof: await proof(secret, "client:" + input) }));
        watchdog();
        return;
      }
      if (msg.proof !== expected) return ws.close();
      ready = true;
      retry = 1000;
      // Learn the active workspace before replaying any queued identities.
      ws.send("{}");
      watchdog();
      return;
    }
    if (socket !== ws) return;
    // Only an authenticated desktop can invalidate this pairing.
    if (msg.error === "revoked") {
      context = null;
      await store.set({
        secret: null,
        device: null,
        seen: 0,
        revoked: true,
        identityTransfer: null,
        paused: null,
        identityPaused: null,
      });
      return ws.close();
    }
    if (msg.error) return ws.close();
    if (msg.poll) return poll();
    context = msg.scope ? { device, scope: msg.scope } : null;
    if (msg.ack || msg.reject) {
      const key = "event:" + (msg.ack || msg.reject);
      const event = (await store.get(key))[key];
      if (event) {
        if (
          event.type === "identity" &&
          (await store.get("identityTransfer")).identityTransfer?.id === event.id
        ) {
          await store.set({
            identityTransfer: {
              id: event.id,
              uid: event.uid,
              nickname: event.nickname,
              status: msg.ack ? "received" : "rejected",
              reason: msg.reason || null,
              updatedAt: Date.now(),
            },
          });
        }
        if (msg.reject)
          await store.set({
            ["rejected:" + event.id]: { ...event, reason: msg.reason || null },
          });
        await store.remove([key, "tab:" + event.request]);
      }
    }
    await store.set({ seen: Date.now(), paused: msg.paused || null });
    if (msg.probe) {
      const { request, marker } = msg.probe;
      const key = "tab:" + request;
      if (!(await store.get(key))[key]) {
        const tab = await chrome.tabs.create({ url: page + "#" + marker });
        await store.set({ [key]: { request, marker, tab: tab.id } });
      }
    }
    watchdog();
  }
  ws.onmessage = (e) => receive(e).catch(() => ws.close());
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  async function handle() {
    if (sender.url === chrome.runtime.getURL("popup.html") && msg.wake) {
      await connect();
      return true;
    }
    if (sender.url === chrome.runtime.getURL("popup.html") && msg.readIdentity) {
      const target = context;
      if (!target || socket?.readyState !== 1)
        return { error: "请连接新版桌面端并选择工作区后重试" };
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.url?.startsWith("https://creator.xiaohongshu.com/"))
        return { error: "请先打开小红书创作者中心" };
      let identity;
      try {
        identity = await chrome.tabs.sendMessage(tab.id, {
          type: "creatorrelay:read-identity",
        });
      } catch {
        return { error: "扩展刚更新过，请先刷新小红书创作者页，再重新识别" };
      }
      if (!identity?.uid) return { error: "当前页面没有显示可验证的小红书账号 ID" };
      if (target.scope !== context?.scope || target.device !== context?.device)
        return { error: "连接或工作区已变化，请重新识别" };
      const id = uuid();
      await store.set({
        ["event:" + id]: {
          id,
          type: "identity",
          ...target,
          platform: "xiaohongshu",
          uid: identity.uid,
          nickname: identity.nickname,
          origin: self.location.origin,
          pageOrigin: "https://creator.xiaohongshu.com",
          version: 1,
          observed: Date.now(),
        },
        identityTransfer: {
          id,
          uid: identity.uid,
          nickname: identity.nickname,
          status: "pending",
          updatedAt: Date.now(),
        },
      });
      return { queued: true, identity };
    }
    if (sender.url === chrome.runtime.getURL("popup.html") && msg.pair) {
      if (!/^[a-f0-9-]{36}$/.test(msg.pair)) return false;

      context = null;
      socket?.close();
      socket = null;
      await store.set({
        secret: msg.pair,
        device: uuid(),
        seen: 0,
        revoked: false,
        identityTransfer: null,
      });
      await connect();
      return true;
    }
    if (!sender.tab || sender.url !== page + "#" + msg.marker) return false;
    const data = await store.get(null);
    const entry = Object.entries(data).find(
      ([k, v]) => k.startsWith("tab:") && v.tab === sender.tab.id && v.marker === msg.marker,
    );
    if (!entry) return false;
    const { request, marker } = entry[1];
    const id = request;
    await store.set({
      ["event:" + id]: {
        id,
        request,
        marker,
        version: 1,
        origin: self.location.origin,
        observed: Date.now(),
      },
    });
    return true;
  }
  handle().then(reply, () => reply(false));
  return true;
});
chrome.alarms.onAlarm.addListener(connect);
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
chrome.alarms.create("reconnect", { periodInMinutes: 1 });
connect();
