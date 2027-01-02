// Executed in an isolated world on www.xiaohongshu.com.
const visible = (el) => el && el.getClientRects().length > 0;
const find = (root, selector) => [...root.querySelectorAll(selector)].find(visible);
async function waitFor(read, message) {
  for (let i = 0; i < 40; i++) {
    if (find(document, ".login-container,.captcha-container,#captcha"))
      throw Error("请先完成登录或验证");
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw Error(message);
}
const profile = () =>
  [
    ...document.querySelectorAll(
      '.user.side-bar-component a[href^="/user/profile/"], .side-bar a[href^="/user/profile/"], .user-avatar a[href^="/user/profile/"]',
    ),
  ].find((a) => a.pathname)?.pathname;
const owner = await waitFor(profile, "无法读取当前用户，请检查小红书网页登录状态");
if (!/^\/user\/profile\/[a-zA-Z0-9]+$/.test(owner)) throw Error("个人主页地址异常");
const frame = document.createElement("iframe");
frame.style.cssText = "position:fixed;left:-2000px;width:1000px;height:800px";
frame.src = owner;
document.body.append(frame);
try {
  const id = await waitFor(
    () =>
      frame.contentDocument
        ?.querySelector(".user-redId,.user-red-id")
        ?.textContent?.match(/小红书号\s*[:：]\s*([\w-]+)/)?.[1],
    "无法核对小红书号，已停止",
  );
  if (id !== input.uid) throw Error("小红书号与绑定账号不一致");
} finally {
  frame.remove();
}
async function openMatch() {
  const cards = await waitFor(
    () =>
      find(document, "section.note-item .title") &&
      document.querySelectorAll("section.note-item"),
    "未加载到推荐内容",
  );
  for (const card of cards) {
    const title = find(card, ".title")?.innerText?.trim();
    const link = find(card, 'a.cover[href^="/explore/"]');
    if (
      !title?.includes(input.keyword) ||
      !link ||
      card.querySelector('a[href^="' + owner + '"]')
    )
      continue;
    const path = link.pathname;
    if (
      !/^\/explore\/[a-zA-Z0-9]+$/.test(path) ||
      location.pathname !== "/explore" ||
      profile() !== owner
    )
      throw Error("推荐页状态变化");
    if (input.seen?.includes(path)) continue;
    link.click();
    return { title, path, owner };
  }
}
const selected = input.selected || (await openMatch());
if (!selected) return { title: "", status: "当前推荐内容没有新的匹配笔记" };
const { title, path } = selected;
if (selected.owner !== owner) throw Error("登录身份变化");

const note = await waitFor(
  () => location.pathname === path && find(document, "#noteContainer"),
  "未打开目标笔记",
);
function check() {
  if (
    profile() !== owner ||
    location.pathname !== path ||
    !visible(note) ||
    find(note, "#detail-title")?.innerText.trim() !== title ||
    find(document, ".login-container,.captcha-container,#captcha")
  )
    throw Error("账号或目标笔记状态变化，已停止");
}
check();
const text = find(note, "#detail-desc")?.innerText?.trim().slice(0, 4000) || "";
const author =
  find(note, ".author-wrapper .name,.author .name")?.innerText?.trim().slice(0, 100) || "";
if (input.inspect)
  return {
    title,
    path,
    owner,
    text,
    author,
    liked:
      find(note, ".interact-container .like-wrapper")?.querySelector("use")?.href.baseVal ===
      "#liked",
  };
if (input.selected && (text !== selected.text || author !== selected.author))
  throw Error("笔记内容变化，已停止");
const hasComment = () =>
  [...note.querySelectorAll(".comment-item")].some(
    (item) =>
      item.querySelector(".author a")?.pathname === owner &&
      item.querySelector(".content")?.innerText.trim() === input.comment,
  );
if (hasComment()) return { title, status: "已存在相同评论，跳过本次互动" };
const like = () => find(note, ".interact-container .like-wrapper");
const icon = () => like()?.querySelector("use")?.href.baseVal;
if (icon() === "#liked") return { title, status: "已点赞，跳过本次互动" };
if (icon() !== "#like") throw Error("无法确认点赞状态");
find(note, ".interact-container .input-box")?.click();
const editor = await waitFor(
  () => find(note, '#content-textarea[contenteditable="true"]'),
  "评论框不可用",
);
if (editor.innerText.trim()) throw Error("已有评论草稿，已停止");
editor.focus();
if (
  !document.execCommand("insertText", false, input.comment) ||
  editor.innerText.trim() !== input.comment
)
  throw Error("评论填写失败");
const send = await waitFor(() => find(note, "button.submit:not([disabled])"), "发送按钮不可用");
check();
if (icon() !== "#like" || send.innerText.trim() !== "发送") throw Error("互动控件变化");
like().click();
let liked = false;
try {
  await waitFor(() => icon() === "#liked", "已尝试点赞，结果未知，未发送评论");
  liked = true;
  check();
  if (!visible(send) || send.disabled || editor.innerText.trim() !== input.comment)
    throw Error("已点赞，评论状态变化，未发送");
  send.click();
  await waitFor(hasComment, "页面已显示点赞，评论提交结果未知，请人工核对");
  return { title, liked: true, sent: true, status: "页面已显示点赞和本人评论" };
} catch (e) {
  return { title, liked, uncertain: true, status: e.message };
}
