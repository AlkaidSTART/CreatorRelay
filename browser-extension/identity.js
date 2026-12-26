function readVisibleIdentity() {
  const text = document.body?.innerText || "";
  const uid = text.match(/小红书账号\s*[:：]\s*(\d{5,24})/)?.[1];
  if (!uid) return null;

  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const uidLine = lines.findIndex((line) => /小红书账号\s*[:：]\s*\d{5,24}/.test(line));
  const nickname =
    lines
      .slice(0, Math.max(0, uidLine))
      .reverse()
      .find(
        (line) =>
          line.length <= 40 &&
          !/^\d[\d.]*\s*(关注数|粉丝数|获赞与收藏)/.test(line) &&
          !/创作服务平台/.test(line),
      ) || "";
  return { platform: "xiaohongshu", uid, nickname };
}

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message?.type !== "creatorrelay:read-identity") return;
  respond(readVisibleIdentity());
});
