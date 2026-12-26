chrome.runtime.sendMessage({ wake: true }).catch(() => {});
const statusText = document.querySelector("p");
document.querySelector("button").onclick = async () => {
  const input = document.querySelector("input");
  const ok = await chrome.runtime.sendMessage({ pair: input.value.trim() });
  statusText.textContent = ok ? "正在连接…" : "请检查配对码";
  if (ok) input.value = "";
};
async function refresh() {
  const data = await chrome.storage.local.get(null);
  const count = (prefix) => Object.keys(data).filter((k) => k.startsWith(prefix)).length;
  statusText.textContent =
    (Date.now() - data.seen < 15000
      ? "已连接"
      : data.secret
        ? "离线，请检查桌面端和配对码"
        : "未配对") +
    " · 待回传 " +
    count("event:") +
    " · 已隔离 " +
    count("rejected:") +
    (data.paused ? " · 请切回原工作区" : "");
}
refresh();
setInterval(refresh, 2000);
