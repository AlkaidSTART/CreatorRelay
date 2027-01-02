(platform) => {
  const profiles = {
    bilibili: [/^space\.bilibili\.com$/, /^\/(\d+)/],
    zhihu: [/^www\.zhihu\.com$/, /^\/people\/([^/?]+)/],
    juejin: [/^juejin\.cn$/, /^\/user\/(\d+)/],
    csdn: [/^blog\.csdn\.net$/, /^\/([\w-]+)\/?$/],
    weibo: [/^(www\.)?weibo\.com$/, /^\/u\/(\d+)/],
    douyin: [/^(www\.)?douyin\.com$/, /^\/user\/([\w-]+)/],
    kuaishou: [/^(www\.)?kuaishou\.com$/, /^\/profile\/([\w-]+)/],
    youtube: [/^(studio|www)\.youtube\.com$/, /^\/channel\/(UC[\w-]+)/],
  };
  const ids = new Set();
  if (platform === "youtube") {
    const channel = location.pathname.match(/^\/channel\/(UC[\w-]+)/);
    if (channel) ids.add(channel[1]);
  }
  const panels = document.querySelectorAll(
    'header,nav,[class*="user-info"],[class*="userInfo"],[class*="account-info"],[class*="profile-info"],.weui-desktop-account',
  );
  for (const panel of panels) {
    if (!panel.getClientRects().length) continue;
    const text = (panel.innerText || "").normalize("NFKC");
    for (const m of text.matchAll(
      /(?:抖音号|快手号|微信号|原始ID|用户ID|UID|账号ID|微博ID)\s*:\s*([\w.-]{3,128})/gi,
    ))
      ids.add(m[1]);
    const profile = profiles[platform];
    if (!profile) continue;
    for (const link of panel.querySelectorAll("a[href]")) {
      if (!profile[0].test(link.hostname) || !link.getClientRects().length) continue;
      const id = link.pathname.match(profile[1])?.[1];
      if (id) ids.add(id);
    }
  }
  if (ids.size !== 1) return null;
  return { uid: [...ids][0], nickname: "" };
}
