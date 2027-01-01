async (active,images) => {
const editorPaths = new Set(["/publish/publish", "/publish/publish/"]);
const visible = (element) =>
  element?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
  element.getClientRects().length > 0;
const shown = (root, selector) => Array.from(root.querySelectorAll(selector)).filter(visible);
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
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const files = new DataTransfer();
  function guard() {
    if (!editorPaths.has(location.pathname) || Date.now() >= active.expires * 1000)
      throw Error("发布页变化或任务超时");
    const uid = readVisibleIdentity()?.uid;
    if (uid && uid !== active.uid) throw Error("小红书账号已切换");
  }
  async function waitFor(find, ms = 15000, message = "未识别到预期控件，请核对页面") {
    const end = Date.now() + ms;
    do {
      guard();
      const found = find();
      if (found) return found;
      await delay(150);
    } while (Date.now() < end);
    throw Error(message);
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
  function imageTab() {
    // The creator page renders offscreen and overlapping copies of the tabs.
    return shown(document, ".creator-tab,.upload-tab,[role=tab]").find((el) => {
      if (!/^(上传图文|图文)$/.test(el.innerText.trim()) || el.matches(":disabled,[aria-disabled=true]"))
        return false;
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    });
  }
  function imageInput() {
    return unique([...document.querySelectorAll("input[type=file]")].filter(
      (el) => /image|jpg|png|jpeg/i.test(el.accept) && !/video|mp4/i.test(el.accept) && !el.disabled,
    ));
  }
  function checkEmpty() {
    if (titles().length || bodies().length ||
        [...document.querySelectorAll("input[type=file]")].some((el) => el.files.length) ||
        shown(document, ".img-preview,.upload-item,.image-item,.uploading").length)
      throw Error("页面已有草稿，请先核对");
  }
  async function prepare(post) {
    checkEmpty();
    const tab = await waitFor(imageTab, 15000, "未找到可点击的上传图文标签，请检查页面遮挡");
    checkEmpty();
    if (!tab.matches(".active,[aria-selected=true]")) tab.click();
    const input = await waitFor(() => {
      const selected = imageTab();
      if (!selected || (document.querySelector(".creator-tab.active") &&
          !selected.matches(".active,[aria-selected=true]"))) return null;
      return imageInput();
    }, 15000, "切换上传图文后未找到图片上传框，请检查页面");
    checkEmpty();
    if (!input.multiple && files.files.length > 1) throw Error("当前控件不支持多图");
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    const title = await waitFor(() => unique(titles()), 60000);
    const body = await waitFor(() => unique(bodies()));
    if (editorText(title) || editorText(body)) throw Error("页面已有内容，未覆盖");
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

  for (const {index, mime, data} of images) {
    if (index !== files.files.length) throw Error("图片顺序错误");
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    files.items.add(new File([bytes], index + 1 + "." + mime.split("/")[1], {type:mime}));
  }
  guard();
  await prepare(active.post);
  return true;
}
