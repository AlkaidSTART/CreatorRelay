async (job, mode, reviewed) => {
  const profiles = {
    zhihu: [
      'textarea.Input,textarea[placeholder*="标题"]',
      ".public-DraftEditor-content,.ProseMirror",
      "发布|确认发布",
    ],
    juejin: [
      '.title-input,input[placeholder*="标题"]',
      ".bytemd .CodeMirror textarea,.bytemd textarea,.ProseMirror",
      "确定并发布|确认发布",
    ],
    csdn: [
      ".article-bar__title input,.article-bar__title textarea",
      ".cledit-section,.editor__inner [contenteditable=true],.ProseMirror",
      "发布文章|确认发布",
    ],
    wechat: [
      "#title",
      "#ueditor_0, #js_editor [contenteditable=true],.ProseMirror",
      "发表|群发|发布",
    ],
    weibo: [
      'input[placeholder*="标题"]',
      'textarea[placeholder*="新鲜事"],.woo-textarea-main textarea',
      "发送|发布",
    ],
    douyin: [
      'input[placeholder*="标题"]',
      ".zone-container [contenteditable=true],.public-DraftEditor-content",
      "发布",
    ],
    kuaishou: [
      'input[placeholder*="标题"]',
      '.ql-editor,[contenteditable=true][data-placeholder*="描述"]',
      "发布|立即发布",
    ],
    bilibili: [
      '.video-title input,input[placeholder*="标题"]',
      ".ql-editor,.ProseMirror,.desc-textarea",
      "立即投稿|提交稿件|发布专栏",
    ],
    youtube: ["#title-textarea #textbox", "#description-textarea #textbox", "Publish|发布"],
  };
  const [titleSelector, bodySelector, buttons] = profiles[job.id];
  const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
  const all = (s) => Array.from(document.querySelectorAll(s));
  const single = (els) => (els.length === 1 ? els[0] : null);
  const wait = async (fn, msg, limit = 60) => {
    for (let i = 0; i < limit; i++) {
      const value = fn();
      if (value) return value;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw Error(msg);
  };
  const clean = (s) => s.replace(/\r/g, "").trim();
  const read = (e) => {
    if (!e) return "";
    const mirror = e.closest(".CodeMirror");
    if (mirror && e.matches("textarea"))
      return clean(
        [...mirror.querySelectorAll(".CodeMirror-code .CodeMirror-line")]
          .map((line) => line.textContent.replace(/\u200b/g, ""))
          .join("\n"),
      );
    return clean(e.matches("input,textarea,select") ? e.value : (e.innerText ?? ""));
  };
  const success = () =>
    all(
      "[role=alert],[role=status],[role=dialog],.publish-success,.success-panel,ytcp-video-share-dialog",
    ).filter(
      (e) =>
        visible(e) && /发布成功|发表成功|投稿成功|发送成功|群发成功|Video published/i.test(read(e)),
    );
  if (mode === "receipt") {
    const panel = single(success());
    if (!panel || !read(panel).includes(job.title.trim())) return null;
    return single([...panel.querySelectorAll("a[href]")].filter(visible))?.href ?? null;
  }
  const short = (job.id === "weibo" && job.kind === "imageText") || job.id === "kuaishou";
  const fields = () => {
    const pick = (selector, fallback) => {
      const primary = all(selector).filter(visible);
      return single(primary.length ? primary : all(fallback).filter(visible));
    };
    const title = pick(
      titleSelector,
      'input[placeholder*="标题"],textarea[placeholder*="标题"],[contenteditable=true][data-placeholder*="标题"]',
    );
    let body = pick(
      bodySelector,
      'textarea[placeholder*="正文"],textarea[placeholder*="描述"],textarea[placeholder*="简介"],[contenteditable=true]:not([data-placeholder*="标题"])',
    );
    if (body?.tagName === "IFRAME") body = body.contentDocument?.body;
    if (body === title) body = null;
    return { title, body };
  };
  const video = job.kind === "video";
  const inputs = () => all("input[type=file]:not(:disabled)");
  const hasEditor = () =>
    !!(
      fields().body ||
      fields().title ||
      (job.count &&
        inputs().some((e) => /video|image|mp4|jpg/i.test(e.accept) || job.id === "youtube"))
    );
  if (mode === "open") {
    const click = async (labels) => {
      const button = await wait(
        () =>
          single(
            all("button,[role=button],a,ytcp-button,tp-yt-paper-item").filter(
              (el) => visible(el) && labels.includes(read(el)) && !el.disabled,
            ),
          ),
        "请在内置浏览器打开对应的空白编辑器后重试",
        20,
      );
      button.click();
    };
    if (job.id === "youtube") {
      if (!inputs().length) await click(["创建", "Create", "CREATE"]);
      if (!inputs().length) await click(["上传视频", "Upload videos"]);
    } else if (job.id === "kuaishou") await click(["上传视频", "发布视频"]);
    else if (job.id === "wechat")
      await click(
        video ? ["视频"] : job.kind === "imageText" ? ["图片", "图文"] : ["文章", "写新图文"],
      );
    else if (job.id === "weibo" && job.kind === "article") await click(["头条文章", "写文章"]);
    return true;
  }
  if (mode === "editor")
    return !!hasEditor() && !(job.id === "weibo" && job.kind === "article" && !fields().title);
  const previews = () =>
    all(
      '[class*="upload"] img,[class*="preview"] img,[class*="cover"] img,video,[contenteditable=true] img',
    )
      .filter(visible)
      .map((e) => e.currentSrc || e.src)
      .filter(Boolean);
  const noDraft = () => {
    const { title, body } = fields();
    if (!hasEditor()) throw Error("请在内置浏览器打开对应的空白发布页，再试一次");
    if (read(title) || read(body) || inputs().some((i) => i.files.length) || previews().length)
      throw Error("页面已有草稿或素材，未覆盖。请先保存并打开空白编辑器");
  };
  if (mode === "empty") {
    if (job.id === "weibo" && job.kind === "article" && !fields().title)
      throw Error("请打开微博文章编辑页");
    noDraft();
    if (job.id === "douyin" && job.kind === "imageText") {
      const tab = single(
        all("[role=tab],button,span").filter(
          (e) => visible(e) && /^(上传图文|发布图文)$/.test(read(e)),
        ),
      );
      if (tab) tab.click();
      await wait(() => inputs().some((e) => /image|jpg/i.test(e.accept)), "请先切换至图文上传");
    }
    noDraft();
    return true;
  }
  if (mode === "media" || mode === "cover") {
    const cover = mode === "cover";
    const pattern = video && !cover ? /video|mp4|mov/i : /image|png|jpe?g|webp/i;
    const input = await wait(
      () =>
        single(
          inputs().filter((e) => {
            const hint = [
              e.name,
              e.id,
              e.className,
              e.getAttribute("aria-label"),
              e.parentElement?.className,
            ].join(" ");
            const isCover = /cover|封面|thumbnail/i.test(hint);
            return (
              !e.files.length &&
              (pattern.test(e.accept) || (!e.accept && video && !cover && job.id === "youtube")) &&
              (cover ? isCover : !isCover) &&
              (cover || job.count < 2 || e.multiple)
            );
          }),
        ),
      "未找到唯一匹配的" + (cover ? "封面" : "素材") + "上传框，请检查页面并人工处理",
    );
    return input;
  }
  const tags = job.tags
    .map((t) => "#" + t.replace(/^#+/, "") + (job.id === "weibo" ? "#" : ""))
    .join(" ");
  const expected = ({ title }) =>
    [!title && short ? job.title : "", job.body, tags].filter(Boolean).join("\n").trim();
  const write = (el, value) => {
    if (!el || !value) return;
    el.focus();
    if (el.closest(".CodeMirror") && el.matches("textarea")) {
      const data = new DataTransfer();
      data.setData("text/plain", value);
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
      );
    } else if (el.isContentEditable) {
      if (!el.ownerDocument.execCommand("insertText", false, value))
        throw Error("编辑器拒绝输入，请人工处理");
    } else {
      const proto =
        el.tagName === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
      el.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }),
      );
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.blur();
  };
  const ready = () => {
    const f = fields();
    return (f.title || short) && (f.body || !expected(f)) && f;
  };
  if (mode === "fill") {
    const f = await wait(ready, "未找到标题或正文，素材可能已上传，请核对页面", 180);
    const generatedTitle = video && job.filename && read(f.title) === job.filename;
    if (read(f.body) || (read(f.title) && !generatedTitle))
      throw Error("检测到已有文字，未覆盖，请人工核对");
    if (generatedTitle && f.title.isContentEditable) {
      f.title.focus();
      const selection = f.title.ownerDocument.getSelection();
      selection.selectAllChildren(f.title);
    }
    write(f.title, job.title.trim());
    write(fields().body, expected(f));
    await new Promise((r) => setTimeout(r, 500));
  }
  const inspect = () => {
    const f = ready();
    if (!f || (f.title && read(f.title) !== job.title.trim()) || read(f.body) !== expected(f))
      throw Error("标题、正文或话题未完整写入，请核对页面，未提交");
    if (mode === "fill") return true;
    if (
      success().length ||
      /上传失败|处理失败|上传中|转码中|验证码|安全验证|定时发布已开启/.test(document.body.innerText)
    )
      return null;
    const media = previews();
    if (media.length !== job.count + Number(job.cover)) return null;
    const btn = single(
      all("button,[role=button],ytcp-button").filter(
        (e) =>
          visible(e) &&
          !e.disabled &&
          e.getAttribute("aria-disabled") !== "true" &&
          buttons.split("|").includes(read(e)),
      ),
    );
    if (!btn) return null;
    const state = {
      label: read(btn),
      url: location.href,
      title: read(f.title),
      body: read(f.body),
      media,
      options: all(
        "select,input[type=radio]:checked,input[type=checkbox]:checked,[aria-checked=true]",
      ).map((e) => [e.name, e.value, read(e)]),
    };
    if (mode === "submit") {
      for (const key of Object.keys(state))
        if (JSON.stringify(state[key]) !== JSON.stringify(reviewed[key]))
          throw Error("页面已变化，未提交");
      btn.click();
    }
    return state;
  };
  return mode === "inspect"
    ? wait(inspect, "已填稿，未识别完整素材预览或唯一发布按钮，请在平台完成后续步骤", 48)
    : inspect();
}
