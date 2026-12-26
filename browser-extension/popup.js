chrome.runtime.sendMessage({ wake: true }).catch(() => {});

const statusText = document.querySelector("#status");
const detailText = document.querySelector("#detail");
const statusDot = document.querySelector("#dot");
const codeInput = document.querySelector("#pair-code");
const connectButton = document.querySelector("#connect");
document.querySelector("#identify").addEventListener("click", async () => {
  const resultText = document.querySelector("#identity-result");
  resultText.textContent = "正在读取当前创作者页…";
  const result = await chrome.runtime.sendMessage({ readIdentity: true });
  resultText.textContent = result?.queued
    ? `已发送账号 ${result.identity.uid}，请在 CreatorRelay 核对`
    : result?.error || "读取失败，请确认页面已登录并重试";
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
  const online = Date.now() - (data.seen || 0) < 15000;
  const pending = Object.keys(data).filter((key) => key.startsWith("event:")).length;
  const rejected = Object.keys(data).filter((key) => key.startsWith("rejected:")).length;

  statusText.textContent = online ? "已连接" : data.secret ? "暂时离线" : "尚未配对";
  detailText.textContent = online
    ? data.paused
      ? "有回传内容等待切回原工作区"
      : "桌面端已连接，扩展会自动重连"
    : data.secret
      ? "请确认桌面端正在运行"
      : "在桌面端生成配对码后粘贴到下方";
  statusDot.classList.toggle("online", online);
  document.querySelector("#pending").textContent = pending;
  document.querySelector("#rejected").textContent = rejected;
  connectButton.disabled = online;
}

void refresh();
setInterval(refresh, 2000);
