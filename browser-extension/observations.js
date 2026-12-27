// Isolated content script. Only a user-confirmed fill writes title/body controls;
// all other operations read rendered controls on explicitly supported routes.
const notePaths = new Set(["/new/note-manager", "/creator/notemanage"]);
const editorPaths = new Set(["/publish/publish", "/publish/publish/"]);
const visible = (element) =>
  element?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
  element.getClientRects().length > 0;
const shown = (root, selector) => Array.from(root.querySelectorAll(selector)).filter(visible);
const textOf = (root, selector) => shown(root, selector)[0]?.innerText?.trim();
const labels = {
  观看: "view_count",
  浏览: "view_count",
  点赞: "liked_count",
  收藏: "collected_count",
  评论: "comment_count",
  分享: "share_count",
};
function noteId(row) {
  const ids = new Set();
  const links = shown(row, "a[href]");
  for (const link of links) {
    const url = new URL(link.href);
    if (url.origin !== "https://www.xiaohongshu.com") continue;
    const match = url.pathname.match(/^\/(?:explore|discovery\/item)\/([a-f0-9]{24})\/?$/);
    if (match) ids.add(match[1]);
  }
  for (const m of row.innerText.matchAll(/(?:笔记ID|笔记 ID)\s*[:：]\s*([a-f0-9]{24})\b/g))
    ids.add(m[1]);
  if (ids.size === 0) {
    for (const image of shown(row, "img[src]")) {
      const url = new URL(image.src);
      if (url.origin === "https://www.xiaohongshu.com") {
        const match = url.pathname.match(/^\/explore\/([a-f0-9]{24})\/?$/);
        if (match) ids.add(match[1]);
      }
    }
  }
  return ids.size === 1 ? [...ids][0] : null;
}
function readNote(row) {
  const id = noteId(row);
  const link = shown(row, "a[href]").find(
    (a) => noteId(row) && new URL(a.href).pathname.includes(noteId(row)),
  );
  const title =
    textOf(row, ".title,.note-title,[class*='note-title'],h3") || link?.innerText?.trim();
  const lines = row.innerText.split(/\n/).map((s) => s.trim());
  const type = lines.find((s) => /^(视频|图文)(笔记)?$/.test(s));
  const date = row.innerText.match(
    /(?:发布于\s*)?(20\d\d[-/.]\d{2}[-/.]\d{2})\s+(\d{2}:\d{2})(?::(\d{2}))?/,
  );
  if (!id || !title || !type || !date)
    throw Error("本页缺少明确的作品 ID、标题、类型或发布时间，未推进页码");
  const metrics = {};
  for (const m of row.innerText.matchAll(
    /(观看|浏览|点赞|收藏|评论|分享)数?[：:\s]*([0-9]+(?:,[0-9]{3})*)(?=\s|$)/g,
  )) {
    const value = Number(m[2].replaceAll(",", ""));
    if (Number.isSafeInteger(value)) metrics[labels[m[1]]] = value;
  }
  return {
    id,
    title,
    kind: type.startsWith("视频") ? "video" : "imageText",
    publishedAt: new Date(
      date[1].replace(/[/.]/g, "-") + "T" + date[2] + ":" + (date[3] || "00"),
    ).toISOString(),
    metrics,
  };
}
function readList(job) {
  const rows = shown(
    document,
    ".note-item,.note-card,.note-list-item,article,tbody tr,[class*=noteItem],[class*=note-card],[class*=noteCard]",
  ).filter(
    (row) =>
      !row.parentElement?.closest(
        ".note-item,.note-card,.note-list-item,article,tbody tr,[class*=noteItem],[class*=note-card],[class*=noteCard]",
      ) && Boolean(noteId(row)),
  );
  if (job.operation === "reconcile") {
    const matched = rows.filter((r) => noteId(r) === job.noteId);
    const states = {
      已提交: "submitted",
      审核中: "review",
      已公开: "public",
      公开可见: "public",
      已发布: "submitted",
      仅自己可见: "submitted",
    };
    const badges =
      matched.length === 1
        ? shown(matched[0], ".status,.note-status,[class*='status'],[class*='visibility']").map(
            (e) => e.innerText.trim(),
          )
        : [];
    const unique = new Set(badges.map((k) => states[k]).filter(Boolean));
    return { state: unique.size === 1 ? [...unique][0] : "unknown", noteId: job.noteId };
  }
  const current = textOf(
    document,
    "[aria-current=page],.pagination .active,.el-pager .active,.ant-pagination-item-active",
  );
  const more = shown(document, "[aria-label='下一页'],.btn-next,.ant-pagination-next,button").find(
    (e) =>
      (e.getAttribute("aria-label") === "下一页" || /下一页/.test(e.innerText)) &&
      !e.disabled &&
      e.getAttribute("aria-disabled") !== "true" &&
      !e.className.includes("disabled"),
  );
  const text = document.body.innerText;
  const count = text.match(/(?:^|\n)全部\s*[（(]?(\d+)[）)]?(?=\s|$)/)?.[1];
  const empty =
    !rows.length &&
    count === "0" &&
    text.includes("没有找到相关笔记") &&
    !shown(document, "input[type=search],input[placeholder*='搜索']").some((e) => e.value);
  if (!rows.length && !empty) throw Error("没有可验证的笔记行，请检查列表是否加载完成");
  const pageMatch = document.body.innerText.match(/(?:第\s*)?(\d+)\s*页/);
  const actualPage = Number(current || pageMatch?.[1] || 1);
  if ((!current && !pageMatch && Number(count) !== rows.length) || actualPage !== job.page)
    throw Error("无法验证当前页码，未推进游标");
  return { state: "synced", items: rows.map(readNote), page: job.page, more: Boolean(more), empty };
}
function editorText(element) {
  return element.isContentEditable ? element.innerText.trim() : element.value.trim();
}
function setEditorText(element, value) {
  if (element.disabled || element.readOnly) throw Error("发布字段当前不可编辑");
  if (element.isContentEditable) {
    element.textContent = value;
    element.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }),
    );
  } else {
    const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value");
    descriptor?.set ? descriptor.set.call(element, value) : (element.value = value);
    element.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }),
    );
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
function fillDraft(job) {
  if (
    typeof job.title !== "string" ||
    !job.title.trim() ||
    typeof job.body !== "string" ||
    !job.body.trim()
  )
    throw Error("发布任务标题或正文为空");
  const titles = shown(document, "input[placeholder*='标题'],textarea[placeholder*='标题']");
  const bodies = shown(
    document,
    "[contenteditable=true],textarea:not([placeholder*='标题'])",
  ).filter((element) => !titles.includes(element));
  if (titles.length !== 1 || bodies.length !== 1)
    throw Error("无法唯一识别标题和正文输入框，未改动页面");
  const title = titles[0];
  const body = bodies[0];
  const currentTitle = editorText(title);
  const currentBody = editorText(body);
  if ((currentTitle && currentTitle !== job.title) || (currentBody && currentBody !== job.body))
    throw Error("页面已有不同内容，未覆盖；请先人工检查或清空后重试");
  if (title.disabled || title.readOnly || body.disabled || body.readOnly)
    throw Error("发布字段当前不可编辑，未改动页面");
  if (currentTitle !== job.title) setEditorText(title, job.title);
  if (currentBody !== job.body) setEditorText(body, job.body);
  if (editorText(title) !== job.title || editorText(body) !== job.body)
    throw Error("平台编辑器没有接受完整内容，请人工检查");
  return { state: "filled" };
}
let edited = false;
document.addEventListener(
  "input",
  (e) => {
    if (
      e.isTrusted &&
      editorPaths.has(location.pathname) &&
      e.target.matches("input[placeholder*='标题'],textarea,[contenteditable=true]")
    )
      edited = true;
  },
  true,
);
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.type !== "creatorrelay:observe") return;
  try {
    const { job, identity } = message;
    const path = location.pathname;
    if (
      location.origin !== "https://creator.xiaohongshu.com" ||
      (["draft", "fill"].includes(job.operation) ? !editorPaths.has(path) : !notePaths.has(path))
    )
      throw Error("请先打开相应的小红书发布页或笔记管理页");
    const current = readVisibleIdentity();
    const header = document.body.innerText
      .split(/\n/)
      .slice(0, 8)
      .map((s) => s.trim());
    if (
      !identity.uid ||
      identity.uid !== job.uid ||
      (current
        ? current.uid !== job.uid
        : !identity.nickname || !header.includes(identity.nickname))
    )
      return reply({ unavailable: true });
    let result;
    if (job.operation === "fill") {
      result = fillDraft(job);
    } else if (job.operation === "draft") {
      const filled =
        shown(document, "input[placeholder*='标题'],textarea[placeholder*='标题']").some((e) =>
          e.value.trim(),
        ) &&
        shown(document, "[contenteditable=true],textarea:not([placeholder*='标题'])").some((e) =>
          (e.value ?? e.innerText).trim(),
        );
      if (!filled) throw Error("未看到已填写的标题和正文，未记录提交");
      result = { state: edited ? "edited" : "filled" };
    } else result = readList(job);
    reply({ path, result });
  } catch (e) {
    reply({ error: e.message });
  }
});
