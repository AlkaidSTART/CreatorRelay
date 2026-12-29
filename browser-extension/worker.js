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
const creator = "https://creator.xiaohongshu.com";
let job,
  observing = false;

function clientName() {
  if (!navigator.userAgent.includes("Macintosh")) return null;
  const brands = navigator.userAgentData?.brands || [];
  if (brands.some((b) => b.brand === "Microsoft Edge")) return "mac-edge";
  if (brands.some((b) => b.brand === "Google Chrome")) return "mac-chrome";
  return null;
}

async function invalidate(target) {
  const id = uuid();
  await store.set({
    ["event:" + id]: {
      id,
      type: "identity",
      ...target,
      platform: "xiaohongshu",
      uid: "",
      nickname: "",
      unavailable: true,
      origin: self.location.origin,
      pageOrigin: creator,
      version: 1,
      observed: Date.now(),
    },
    identityTransfer: null,
    activeJob: null,
  });
  job = null;
  return { error: "当前账号无法核验或已切换，已暂停。请回到创作者首页重新识别。" };
}

// A fresh same-profile homepage is needed because the management view often omits the UID.
async function currentIdentity(tab) {
  const home = await chrome.tabs.create({
    url: creator + "/new/home",
    active: false,
    windowId: tab.windowId,
  });
  try {
    for (let i = 0; i < 100; i++) {
      const current = await chrome.tabs.get(home.id);
      if (current.incognito !== tab.incognito || current.active) break;
      if (current.url?.split("?")[0] === creator + "/new/home" && current.status === "complete") {
        const identity = await chrome.tabs
          .sendMessage(home.id, { type: "creatorrelay:read-identity" }, { frameId: 0 })
          .catch(() => null);
        if (identity?.uid) return identity;
        if ((current.title || "").includes("创作服务平台")) {
          const check = await chrome.tabs
            .sendMessage(tab.id, {
              type: "creatorrelay:observe",
              job: { operation: "accountCheck", uid: "" },
              identity: { uid: "", nickname: "" },
            })
            .catch(() => null);
          void check;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    return null;
  } finally {
    const current = await chrome.tabs.get(home.id).catch(() => null);
    if (current && !current.active && current.url?.startsWith(creator + "/"))
      await chrome.tabs.remove(home.id).catch(() => {});
  }
}

async function observe(request) {
  const target = context;
  const selected = job;
  let tabId = null;
  const client = clientName();
  if (!client) return { error: "本轮实验仅支持 macOS Chrome 和 Edge" };
  if (!target || !selected || request !== selected.request || selected.expires * 1000 <= Date.now())
    return { error: "请求已失效，请重新预览" };
  const key = "event:" + request;
  if ((await store.get(key))[key]) return { error: "已入队，请等待确认" };
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.url?.startsWith(creator + "/") || tab.incognito)
    return { error: "请使用普通窗口中已登录的小红书创作者页" };
  tabId = tab.id;
  const identity = await currentIdentity(tab);
  if (!identity || identity.uid !== selected.uid) return invalidate(target);
  const answer = await chrome.tabs.sendMessage(
    tab.id,
    { type: "creatorrelay:observe", job: selected, identity },
    { frameId: 0 },
  );
  if (answer?.unavailable) return invalidate(target);
  if (!answer?.result) return { error: answer?.error || "页面无法读取" };
  const check = await chrome.tabs.get(tab.id);
  if (
    check.url !== tab.url ||
    check.pendingUrl ||
    new URL(check.url).pathname !== answer.path ||
    tabId !== tab.id ||
    job?.request !== request ||
    context?.scope !== target.scope ||
    context?.device !== target.device
  )
    return { error: "页面、账号或请求已变化，请重新核对" };
  const event = {
    type: "observation",
    version: 1,
    id: request,
    request,
    ...target,
    client,
    uid: identity.uid,
    platform: "xiaohongshu",
    pageOrigin: creator,
    origin: self.location.origin,
    path: answer.path,
    result: answer.result,
    observed: Date.now(),
  };
  if (encode(JSON.stringify(event)).length > 60000)
    return { error: "本页数据过多，请缩小分页后再试" };
  await store.set({ [key]: event, jobTransfer: { request, status: "pending" } });
  return { queued: true };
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
      if (item.type !== "identity" && item.type !== "observation") {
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
      const pull =
        run && current(run) && !run.busy && !run.done && run.index != null
          ? {
              type: "image",
              index: run.index,
              scope: run.scope,
              device,
              version: 1,
              origin: self.location.origin,
              id: uuid(),
              request: run.request,
            }
          : undefined;
      ws.send(JSON.stringify({ ...heartbeat(), event: event || pull }));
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
      ws.send(JSON.stringify(heartbeat()));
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
        activeJob: null,
        jobTransfer: null,
        identityTransfer: null,
        paused: null,
        identityPaused: null,
      });
      return ws.close();
    }
    if (msg.error) return ws.close();
    if (msg.poll) return poll();
    context = msg.scope ? { device, scope: msg.scope } : null;
    job = msg.job || null;
    const selected = job?.request;
    advanceCompose(msg).catch((error) => {
      if (run && run.request === selected)
        return report(run, { state: run.clicked ? "unknown" : "failed", reason: error.message });
    });
    if (msg.ack || msg.reject) {
      const key = "event:" + (msg.ack || msg.reject);
      const event = (await store.get(key))[key];
      if (event) {
        if (event.type === "observation") {
          await store.set({
            jobTransfer: { request: event.request, error: event.result?.reason, status: msg.ack ? "received" : "rejected" },
          });
        }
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
    await store.set({
      seen: Date.now(),
      paused: msg.paused || null,
      activeJob: job?.operation === "compose" ? null : job,
    });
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
    if (sender.url === chrome.runtime.getURL("popup.html") && msg.progress) {
      const progress = heartbeat().progress;
      return progress ? { ...progress, title: run.post.title, expires: run.expires } : null;
    }
    if (msg.composeClick || msg.composeReceipt || msg.writing) {
      const r = run;
      if (
        !r ||
        !current(r) ||
        sender.tab?.id !== r.tab ||
        sender.frameId !== 0 ||
        sender.url?.split("?")[0] !== creator + "/publish/publish" ||
        (msg.composeClick || msg.composeReceipt || msg.writing) !== r.request
      )
        return false;
      if (msg.writing) r.stage = "填写标题、正文和话题";
      else if (msg.composeClick) r.clicked = Date.now();
      else await confirmReceipt(r, msg.result);
      return true;
    }
    if (sender.url === chrome.runtime.getURL("popup.html") && msg.wake) {
      await connect();
      return true;
    }
    if (sender.url === chrome.runtime.getURL("popup.html") && msg.observe) {
      if (observing) return { error: "正在复核账号" };
      observing = true;
      try {
        return await observe(msg.observe);
      } catch {
        return { error: "页面已关闭或扩展未加载，请刷新后再试" };
      } finally {
        observing = false;
      }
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
      if (!identity?.uid) return invalidate(target);
      if ((await chrome.tabs.get(tab.id)).url !== tab.url) return invalidate(target);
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
        activeJob: null,
        jobTransfer: null,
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

// One fresh editor per desktop request. Heartbeats pull one ordered image at
// a time. Never persist image data or replay a file input after a reconnect.
let run;
function heartbeat() {
  if (!clientName()) return {};
  const progress = run && current(run) ? {
    request: run.request, stage: run.done ? "正在回传结果" : run.clicked ? "等待平台回执" : run.stage,
  } : undefined;
  return { composeProtocol: 1, progress };
}
function current(r) {
  return (
    run === r &&
    job?.request === r.request &&
    context?.scope === r.scope &&
    context.device === r.device &&
    Date.now() < r.expires * 1000
  );
}
async function sendEditor(r, type, extra = {}) {
  if (!current(r)) throw Error("任务失效");
  const reply = await chrome.tabs.sendMessage(
    r.tab,
    { compose: true, type, request: r.request, ...extra },
    { frameId: 0 },
  );
  if (!reply?.ok) throw Error(reply?.error || "请重新加载扩展");
}
async function report(r, result) {
  if (!current(r) || r.done) return;
  r.done = true;
  const event = {
    type: "observation",
    version: 1,
    id: r.request,
    request: r.request,
    device: r.device,
    scope: r.scope,
    client: clientName(),
    uid: r.uid,
    platform: "xiaohongshu",
    pageOrigin: creator,
    origin: self.location.origin,
    path: r.path || "/publish/publish",
    result: { ...result, title: r.post.title, userClick: !!r.clicked },
    observed: Date.now(),
  };
  await store.set({
    ["event:" + r.request]: event,
    jobTransfer: { request: r.request, status: "pending" },
  });
}
async function startEditor(r) {
  const tab = await chrome.tabs.create({ url: creator + "/publish/publish?target=image" });
  r.tab = tab.id;
  r.stage = "核对小红书账号";
  if (tab.incognito || (await currentIdentity(tab))?.uid !== r.uid) throw Error("账号不匹配或未识别，请在创作者首页重新识别账号");
  r.stage = "等待发布页加载";
  for (let i = 0; i < 80 && current(r); i++) {
    const editor = await chrome.tabs.get(tab.id);
    if (
      editor.status === "complete" &&
      editor.url?.split("?")[0] === creator + "/publish/publish"
    ) {
      await sendEditor(r, "start", {
        job: { request: r.request, uid: r.uid, expires: r.expires, post: r.post },
      });
      r.index = 0;
      r.stage = "接收图片 0/" + r.post.count;
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw Error("发布页未加载");
}
async function confirmReceipt(r, result) {
  if (
    !current(r) ||
    !r.clicked ||
    r.checking ||
    r.done ||
    !["success", "review"].includes(result?.state)
  )
    return;
  r.checking = true;
  const tab = await chrome.tabs.get(r.tab);
  if ((await currentIdentity(tab))?.uid !== r.uid) return report(r, { state: "unknown" });
  await report(r, result);
}
async function advanceCompose(msg) {
  if (job?.operation !== "compose" || !context || !clientName()) {
    run = null;
    return;
  }
  if (run?.request !== job.request) {
    const r = (run = { ...job, ...context, stage: "打开小红书发布页" });
    const data = await store.get(["composeStarted", "event:" + r.request]);
    if (!current(r) || data["event:" + r.request]) return;
    if (data.composeStarted === r.request) return report(r, { state: "unknown" });
    await store.set({ composeStarted: r.request });
    await startEditor(r);
    return;
  }
  const r = run;
  if (!current(r) || r.done || r.busy) return;
  if (r.clicked) {
    if (Date.now() - r.clicked > 60000) return report(r, { state: "unknown" });
    const tab = await chrome.tabs.get(r.tab);
    if (tab.url?.startsWith(creator + "/publish/success") && tab.status === "complete") {
      r.path = new URL(tab.url).pathname;
      const result = await chrome.tabs
        .sendMessage(r.tab, { compose: true, type: "receipt" }, { frameId: 0 })
        .catch(() => null);
      await confirmReceipt(r, result);
    }
    return;
  }
  if (!Object.hasOwn(msg, "image") || r.index == null) return;
  r.busy = true;
  if (msg.image?.index !== r.index) throw Error("图片读取失败");
  await sendEditor(r, "image", { image: msg.image });
  r.stage = "接收图片 " + (++r.index) + "/" + r.post.count;
  if (r.index === r.post.count) {
    r.index = null;
    if ((await currentIdentity(await chrome.tabs.get(r.tab)))?.uid !== r.uid)
      throw Error("账号已变化");
    r.stage = "上传图片，共 " + r.post.count + " 张";
    await sendEditor(r, "prepare");
    r.stage = "图文已填写，请在小红书核对并亲自发布";
  }
  r.busy = false;
}
