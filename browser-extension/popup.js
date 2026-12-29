chrome.runtime.sendMessage({ wake: true }).catch(() => {});

const THEME_KEY = "creatorrelay:bridge-theme";
function applyBridgeTheme(next) {
  if (next === "light" || next === "dark") {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
  }
}
try {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme === "light" || savedTheme === "dark") applyBridgeTheme(savedTheme);
} catch {
  // Ignore storage access errors.
}
const themeToggle = document.querySelector("#theme-toggle");
if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const current =
      document.documentElement.dataset.theme ||
      (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    applyBridgeTheme(current === "dark" ? "light" : "dark");
  });
}

const statusText = document.querySelector("#status");
const detailText = document.querySelector("#detail");
const statusDot = document.querySelector("#dot");
const codeInput = document.querySelector("#pair-code");
const connectButton = document.querySelector("#connect");
const identityResult = document.querySelector("#identity-result");

function renderIdentityTransfer(transfer) {
  if (!transfer) return;
  if (Date.now() - transfer.updatedAt > 300000) {
    identityResult.textContent = "";
    return;
  }
  if (transfer.status === "pending") {
    identityResult.textContent = `账号 ${transfer.uid} 已读取，等待桌面端接收…`;
  } else if (transfer.status === "received") {
    identityResult.textContent = `CreatorRelay 已收到账号 ${transfer.uid}，请在桌面端核对`;
  } else if (transfer.status === "rejected") {
    identityResult.textContent =
      transfer.reason === "identity_stale"
        ? "账号信息已过期或已有更新，请重新识别"
        : transfer.reason === "identity_invalid"
          ? "桌面端无法验证此账号信息，请重新识别"
          : "桌面端未确认账号回传，请更新 CreatorRelay 后重试";
  }
}

document.querySelector("#identify").addEventListener("click", async () => {
  identityResult.textContent = "正在读取当前创作者页…";
  const result = await chrome.runtime.sendMessage({ readIdentity: true });
  identityResult.textContent = result?.queued
    ? `账号 ${result.identity.uid} 已读取，等待桌面端接收…`
    : result?.error || "读取失败，请确认页面已登录并重试";
  if (result?.queued)
    renderIdentityTransfer({ ...result.identity, status: "pending", updatedAt: Date.now() });
});

connectButton.addEventListener("click", async () => {
  connectButton.disabled = true;
  const connected = await chrome.runtime.sendMessage({ pair: codeInput.value.trim() });
  statusText.textContent = connected ? "正在连接桌面端" : "配对码无效";
  detailText.textContent = connected
    ? "连接成功后会自动保持在线"
    : "请检查配对码并确认桌面端正在运行";
  if (connected) codeInput.value = "";
  connectButton.disabled = false;
});

async function refresh() {
  const data = await chrome.storage.local.get(null);
  const progress = await chrome.runtime.sendMessage({ progress: true }).catch(() => null);
  const upload = document.querySelector("#upload");
  upload.hidden = !progress;
  jobResult.hidden = Boolean(progress);
  if (progress) {
    upload.querySelector("strong").textContent = "小红书 · " + progress.title;
    const seconds = Math.max(0, progress.expires - Math.floor(Date.now()/1000));
    upload.querySelector("p").textContent = progress.stage + " · 剩余 " + seconds + " 秒";
  }
  const transfer = data.identityTransfer;
  const rejectedEvent = transfer && data["rejected:" + transfer.id];
  if (!transfer && data.revoked) identityResult.textContent = "";
  renderIdentityTransfer(
    rejectedEvent ? { ...transfer, status: "rejected", reason: rejectedEvent.reason } : transfer,
  );
  const online = Date.now() - (data.seen || 0) < 15000;
  const pending = Object.keys(data).filter((key) => key.startsWith("event:")).length;
  const rejected = Object.keys(data).filter((key) => key.startsWith("rejected:")).length;

  statusText.textContent = online
    ? "已连接"
    : data.revoked
      ? "配对已撤销"
      : data.secret
        ? "暂时离线"
        : "尚未配对";
  detailText.textContent = online
    ? data.paused || data.identityPaused
      ? "有回传内容等待切回原工作区"
      : "桌面端已连接，扩展会自动重连"
    : data.revoked
      ? "如需重新连接，请在桌面端生成新配对码"
      : data.secret
        ? "请确认桌面端正在运行"
        : "在桌面端生成配对码后粘贴到下方";
  statusDot.classList.toggle("online", online);
  statusDot.classList.toggle("warn", !online && Boolean(data.revoked || data.secret));
  document.querySelector("#pending").textContent = pending;
  const rejectedEl = document.querySelector("#rejected");
  rejectedEl.textContent = rejected;
  rejectedEl.dataset.nonzero = rejected > 0 ? "true" : "false";
  connectButton.disabled = online;
  renderJob(data, online);
  const reasons = {
    identity_stale: "账号观察已过期",
    identity_invalid: "配对或账号无效",
    observation_invalid: "任务已变化或页面信息无法验证",
  };
  document.querySelector("#reasons").textContent =
    Object.keys(data)
      .filter((k) => k.startsWith("rejected:"))
      .slice(-5)
      .map((k) => k.slice(9, 17) + " · " + (reasons[data[k].reason] || "请求无效或已过期"))
      .join(" / ") || "暂无隔离事件";
}

const observe = document.querySelector("#observe");
const jobResult = document.querySelector("#job-result");
let busy = false,
  lastTransfer;
function renderJob(data, online) {
  const job = data.activeJob;
  const visible =
    online &&
    job &&
    job.operation !== "compose" &&
    job.expires * 1000 > Date.now() &&
    !data["event:" + job.request];
  document.querySelector("#observation").hidden = !visible;
  if (visible && !busy) {
    observe.dataset.request = job.request;
    document.querySelector("#job-safety").textContent =
      job.operation === "fill"
        ? "确认后会写入此任务的标题和正文，不上传素材、不提交。"
        : "确认后会复核当前账号并读取可见页面，不提交或发布。";
    const label =
      job.operation === "sync"
        ? "同步笔记管理第 " + job.page + " 页"
        : job.operation === "fill"
          ? "填入任务标题和正文（不会提交）"
          : job.operation === "draft"
            ? "检查标题和正文是否已填写"
            : "核对作品 " + job.noteId;
    document.querySelector("#job-label").textContent =
      "小红书 " + job.uid + " · " + label + " · 请求 " + job.request.slice(0, 8);
    document.querySelector("#observe").textContent =
      job.operation === "fill" ? "确认填入标题和正文" : "确认读取当前页";
  }
  const transfer = data.jobTransfer;
  if (!busy && transfer && lastTransfer !== transfer.request + transfer.status) {
    lastTransfer = transfer.request + transfer.status;
    jobResult.textContent = {
      pending: "已入队，等待桌面端",
      received: transfer.error ? "准备失败 · " + transfer.error : "桌面端已保存，请回到任务核对结果",
      rejected: "已隔离，请重新核对账号、任务和页面",
    }[transfer.status];
  }
}
observe.addEventListener("click", async () => {
  busy = observe.disabled = true;
  jobResult.textContent = "正在复核首页账号…";
  try {
    const r = await chrome.runtime.sendMessage({ observe: observe.dataset.request });
    jobResult.textContent = r?.queued ? "已加入回传队列" : r?.error || "未能读取页面";
  } finally {
    busy = observe.disabled = false;
    void refresh();
  }
});
void refresh();
setInterval(refresh, 2000);
