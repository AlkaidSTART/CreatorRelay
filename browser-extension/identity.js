function readVisibleIdentity() {
  const text = document.body?.innerText || "";
  const ids = new Set(
    Array.from(text.matchAll(/小红书账号\s*[:：]\s*(\d{5,24})(?![\w-])/g), (m) => m[1]),
  );
  const uid = ids.size === 1 ? [...ids][0] : null;
  if (!uid) return null;

  const lines = text
    .split(/\n+/)
    .map((line) =>
      line
        .normalize("NFKC")
        .replace(/[\u200B-\u200F\uFEFF]/g, "")
        .trim(),
    )
    .filter(Boolean);
  const uidLine = lines.findIndex((line) => /小红书账号\s*[:：]\s*\d{5,24}/.test(line));
  const metricLabel = /关注数|粉丝数|获赞与收藏/;
  const metricCount = /^\d[\d,.]*$/;
  const nickname =
    lines
      .slice(0, Math.max(0, uidLine))
      .reverse()
      .find(
        (line) =>
          line.length <= 40 &&
          !metricLabel.test(line) &&
          !metricCount.test(line) &&
          !/创作服务平台/.test(line),
      ) || "";
  return { platform: "xiaohongshu", uid, nickname };
}

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message?.type !== "creatorrelay:read-identity") return;
  respond(readVisibleIdentity());
});
