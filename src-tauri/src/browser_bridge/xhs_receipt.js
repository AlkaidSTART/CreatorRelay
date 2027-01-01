() => {
  // Never infer a receipt from a redirect, a draft toast or an unrelated work list.
  const success = /^(?:笔记|图文)?发布成功[！!]?$/;
  const visible = el => el.checkVisibility({visibilityProperty:true,opacityProperty:true}) && el.getClientRects().length;
  const ids = new Set();
  const add = id => { if (/^[0-9a-f]{24}$/i.test(id || "")) ids.add(id); };
  const resultPage = /^\/publish\/(success|publish-success|result)\/?$/.test(location.pathname);
  const containers = [...document.querySelectorAll(".publish-success,.success-container,[role=status],[role=alert],[role=dialog]")];
  if (resultPage) containers.push(document.body);
  for (const el of containers) {
    if (!visible(el) || !el.innerText.split("\n").some(line=>success.test(line.trim()))) continue;
    if (resultPage) {
      const query = new URLSearchParams(location.search);
      add(query.get("noteId")); add(query.get("note_id"));
    }
    for (const link of el.querySelectorAll("a[href]")) {
      if (!visible(link)) continue;
      const url = new URL(link.href);
      if (url.origin === "https://www.xiaohongshu.com")
        add(url.pathname.match(/^\/(?:explore|discovery\/item)\/([0-9a-f]{24})\/?$/i)?.[1]);
    }
  }
  return ids.size===1 ? [...ids][0] : null;
}
