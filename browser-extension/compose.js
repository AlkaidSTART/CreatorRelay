// Runs in the extension's isolated world, sharing editor helpers with observations.js.
(() => {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let active;
  const files = new DataTransfer();
  function guard() {
    if (!editorPaths.has(location.pathname) || Date.now() >= active.expires * 1000)
      throw Error("发布页变化或任务超时");
    const uid = readVisibleIdentity()?.uid;
    if (uid && uid !== active.uid) throw Error("小红书账号已切换");
  }
  async function waitFor(find, ms = 15000) {
    const end = Date.now() + ms;
    do {
      guard();
      const found = find();
      if (found) return found;
      await delay(150);
    } while (Date.now() < end);
    throw Error("未识别到预期控件，请核对页面");
  }
  const titles = () => shown(document, "input[placeholder*='标题'],textarea[placeholder*='标题']");
  const bodies = () =>
    shown(
      document,
      ".ProseMirror[contenteditable=true],.ql-editor[contenteditable=true],textarea[placeholder*='正文'],[contenteditable=true][data-placeholder*='正文']",
    );
  function unique(elements) {
    if (elements.length > 1) throw Error("存在多个编辑区域");
    return elements[0];
  }
  function topicList(tags, body) {
    const existing = new Set(body.match(/#[^\s#，。！？、]+/gu) || []);
    return [...new Set(tags.map((t) => t.trim().replace(/^#+/, "")).filter(Boolean))].filter(
      (t) => !existing.has("#" + t),
    );
  }
  function insert(body, text) {
    body.focus();
    const range = document.createRange();
    range.selectNodeContents(body);
    range.collapse(false);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    if (!document.execCommand("insertText", false, text)) throw Error("正文写入失败");
  }
  async function prepare(post) {
    const tab = shown(document, ".creator-tab,.upload-tab,[role=tab]").find((el) =>
      /^上传图文$|^图文$/.test(el.innerText.trim()),
    );
    if (tab && !tab.matches(".active,[aria-selected=true]")) tab.click();
    const input = await waitFor(() =>
      unique(
        [...document.querySelectorAll("input[type=file]")].filter(
          (el) => /image|jpg|png|jpeg/i.test(el.accept) && !el.disabled,
        ),
      ),
    );
    if (
      input.files.length ||
      titles().length ||
      bodies().length ||
      shown(document, ".img-preview,.upload-item,.image-item").length
    )
      throw Error("页面已有草稿，请先核对");
    if (!input.multiple && files.files.length > 1) throw Error("当前控件不支持多图");
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    const title = await waitFor(() => unique(titles()), 60000);
    const body = await waitFor(() => unique(bodies()));
    if (editorText(title) || editorText(body)) throw Error("页面已有内容，未覆盖");
    chrome.runtime.sendMessage({ writing: active.request });
    setEditorText(title, post.title);
    const tags = topicList(post.tags, post.body);
    if (body.isContentEditable) {
      insert(body, post.body);
      for (const tag of tags) {
        guard();
        insert(body, " #" + tag);
        const choice = await waitFor(
          () =>
            shown(document, ".topic-container .item,.topic-item,.suggest-item,[role=option]").find(
              (el) => el.innerText.trim().split("\n")[0].replace(/^#/, "").trim() === tag,
            ),
          4000,
        ).catch(() => null);
        guard();
        if (choice) choice.click();
      }
    } else setEditorText(body, [post.body, ...tags.map((t) => "#" + t)].join(" "));
    await delay(300);
    guard();
    const normalize = (s) => s.replace(/\s+/g, "");
    if (
      editorText(title) !== post.title ||
      !normalize(editorText(body)).includes(normalize(post.body)) ||
      tags.some((t) => !editorText(body).includes("#" + t)) ||
      shown(document, ".upload-error,.upload-failed").length
    )
      throw Error("图片、标题、正文或话题未完整写入");
    await waitFor(() => {
      if (shown(document, ".upload-error,.upload-failed,[data-upload-status=error]").length)
        throw Error("图片上传失败");
      const previews = shown(
        document,
        ".img-preview,.image-list .image-item,[data-upload-status=done]",
      );
      return (
        !shown(document, ".uploading,[data-upload-status=uploading]").length &&
        (!previews.length || previews.length >= post.count)
      );
    }, 60000);
    active.ready = true;
    title.scrollIntoView({ block: "center" });
  }
  function receipt() {
    const nodes = shown(
      document,
      "[role=alert],[role=status],.d-message,.el-message,.publish-success,.success-container,.success-title",
    );
    if (/^\/publish\/success\/?$/.test(location.pathname)) nodes.push(document.body);
    for (const node of nodes) {
      const text = node.innerText.trim();
      if (!/^(?:笔记)?(?:发布成功|提交成功|审核中)(?:[！!，,。\s]|$)/.test(text)) continue;
      const ids = new Set(
        shown(node, "a[href]")
          .map(
            (link) =>
              /^https:\/\/www\.xiaohongshu\.com\/(?:explore|discovery\/item)\/([a-f0-9]{24})(?:[/?#]|$)/.exec(
                link.href,
              )?.[1],
          )
          .filter(Boolean),
      );
      const param = new URLSearchParams(location.search).get("noteId");
      if (location.pathname.startsWith("/publish/success") && /^[a-f0-9]{24}$/.test(param))
        ids.add(param);
      return {
        state: /审核中|提交成功/.test(text) ? "review" : "success",
        noteId: ids.size === 1 ? [...ids][0] : "",
      };
    }
  }
  document.addEventListener(
    "click",
    (event) => {
      if (!active?.ready || !event.isTrusted || !editorPaths.has(location.pathname)) return;
      const button = event.target.closest("button,[role=button]");
      if (
        !button ||
        !/^(发布|确认发布|立即发布)$/.test(button.innerText.trim()) ||
        receipt() ||
        unique(titles())?.value.trim() !== active.post.title
      )
        return;
      guard();
      chrome.runtime.sendMessage({ composeClick: active.request });
      const start = Date.now();
      const timer = setInterval(() => {
        const result = receipt();
        if (result) chrome.runtime.sendMessage({ composeReceipt: active.request, result });
        if (result || Date.now() - start > 60000) clearInterval(timer);
      }, 200);
    },
    true,
  );
  async function handle(msg) {
    if (msg.type === "receipt")
      return /^\/publish\/success\/?$/.test(location.pathname) ? receipt() || null : null;
    if (msg.type === "start") {
      if (active) throw Error("请勿重复上传");
      active = msg.job;
      guard();
    } else {
      if (msg.request !== active?.request) throw Error("任务变化");
      guard();
      if (msg.type === "image") {
        const { index, mime, data } = msg.image;
        if (index !== files.files.length) throw Error("图片顺序错误");
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        files.items.add(new File([bytes], index + 1 + "." + mime.split("/")[1], { type: mime }));
      } else if (msg.type === "prepare" && files.files.length === active.post.count)
        await prepare(active.post);
      else throw Error("图片不完整");
    }
    return { ok: true };
  }
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg.compose || location.origin !== "https://creator.xiaohongshu.com") return;
    handle(msg).then(reply, (e) => reply({ error: e.message }));
    return true;
  });
})();
