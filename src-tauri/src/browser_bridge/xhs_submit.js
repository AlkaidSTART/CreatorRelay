// Called twice in the isolated creator page. The second call must match the reviewed form.
(job, reviewed) => {
  if (!/^\/publish\/publish\/?$/.test(location.pathname) || Date.now() >= job.expires * 1000)
    throw Error("发布页面已变化或确认超时");
  const identity = readVisibleIdentity();
  if (identity && identity.uid !== job.uid) throw Error("小红书账号已切换");
  const shown = selector => Array.from(document.querySelectorAll(selector)).filter(el =>
    el.checkVisibility({visibilityProperty:true,opacityProperty:true}) && el.getClientRects().length);
  function one(selector) {
    const matches = shown(selector);
    if (matches.length !== 1) throw Error("无法唯一识别发布表单");
    return matches[0];
  }
  const title = one("input[placeholder*='标题'],textarea[placeholder*='标题']").value.trim();
  const editor = one(".ProseMirror[contenteditable=true],.ql-editor[contenteditable=true],textarea[placeholder*='正文'],[contenteditable=true][data-placeholder*='正文']");
  const body = (editor.isContentEditable ? editor.innerText : editor.value).trim();
  const tags = [...new Set(job.post.tags.map(t=>t.trim().replace(/^#+/,"")).filter(Boolean))];
  const existing = new Set(job.post.body.match(/#[^\s#，。！？、]+/gu)||[]);
  const expected = [job.post.body,...tags.filter(t=>!existing.has("#"+t)).map(t=>"#"+t)].join(" ");
  const clean = s=>s.replace(/[\u200b\ufeff]/g,"").replace(/\s+/g," ").trim();
  if (title!==job.post.title || clean(body)!==clean(expected)) throw Error("标题、正文或话题与任务不一致");
  if (shown(".upload-error,.upload-failed,.uploading,[data-upload-status=error],[data-upload-status=uploading],[role=dialog]").length)
    throw Error("上传未完成或有弹窗，请在页面核对");
  const items = [".img-preview",".image-list .image-item","[data-upload-status=done]",".upload-list .upload-item"].map(shown).find(list=>list.length);
  if (items?.length !== job.post.count) throw Error("无法确认图片数量，请手动核对");
  const images=items.map(item=>{
    const img=item.matches("img")?item:item.querySelector("img");
    if (img && (!img.complete || !img.naturalWidth)) throw Error("图片尚未加载");
    const src=img?.currentSrc || getComputedStyle(item).backgroundImage;
    if(!src || src==="none" || src.length>4096) throw Error("无法核对图片顺序");
    return src;
  });
  const buttons=shown("button,[role=button]").filter(el=>el.innerText.trim()==="发布");
  if(buttons.length!==1 || buttons[0].matches(":disabled,[aria-disabled=true],.disabled"))
    throw Error("请核对唯一可用的发布按钮");
  if(document.body.innerText.split("\n").some(s=>s.trim()==="发布成功")) throw Error("页面已有发布结果");
  const snapshot={title,body,images,documentId:performance.timeOrigin};
  if (!reviewed) return snapshot;
  if(JSON.stringify(snapshot.images)!==JSON.stringify(reviewed.images)||snapshot.title!==reviewed.title||snapshot.body!==reviewed.body||snapshot.documentId!==reviewed.documentId)
    throw Error("确认后页面发生变化，已停止");
  buttons[0].click();
  return true;
}
