# M6 小红书图文浏览器发布 · 2027-01-01

基线 8b92c0a，代码核对时 HEAD bfdc759，加 scripts/check-browser-publish.mjs 及本批 M6 记录。执行 `git diff --stat 8b92c0a HEAD`、`git status --short` 和 `git diff --check 8b92c0a HEAD`。排除已有 M3 打包记录。范围为发布中心及目标提示、预览动作、确认、账号浏览器、结果归档和回归测试。

## 验证结果

- 根目录 `pnpm test` 18 文件 65 通过，`pnpm lint` 无错误，保留 navigation.ts 与 OverviewTrendChart.tsx 的两项原有告警。`pnpm build` 成功，保留分包告警。
- 根目录 `node scripts/check-browser-publish.mjs` 通过。Chrome 渲染实际预览组件和发布 hook，模拟桌面 IPC，核对账号、媒体、正文话题、版本参数、确认令牌、浏览器提交标志与人工降级。未操作真实浏览器账号。
- src-tauri 下 `cargo test --lib` 88 通过、6 忽略。`cargo test --test m6_operations` 6 通过。`cargo test --lib moltskin_local_compose -- --ignored --nocapture` 1 通过。临时 Moltskin 空白页覆盖填稿、禁用按钮、正文篡改、换号、单次点击、只有提示无作品 ID、唯一及冲突作品 ID。内存 SQLite 核对未确认和版本不符时拒绝提交、重复提交拒绝、无效回执保持待核对、有效回执仅归档一次。
- 只读复核截图任务，SQLite 查询 `SELECT t.status,a.enabled,length(a.uid)>0,t.scheduled_at IS NULL,json_array_length(t.media_json) FROM publish_tasks t JOIN platform_accounts a ON a.id=t.account_id WHERE t.platform_id='xiaohongshu' AND t.content_version LIKE '1371c259%'`，结果 CREATED、启用、已绑定、立即发布、1 张图。按 source_type、source_id 解析工作区目录，用 Python `filecmp.cmp(first,cover,shallow=False)` 对照按 order 排序的首图与独立封面，结果 True。未修改任务。
- src-tauri 下 `cargo test --no-fail-fast` 首轮通过。后续与 Tauri 打包并行时 129 项通过、6 忽略，rustdoc 因找不到 tauri 依赖报 E0463，单独复核见下。

## AC 快照与缺口

M6-AC-02、03、04、05、06、14 本地测试通过，真实平台流程 partial。未实测 macOS 原生确认框与真实小红书上传、公开发布、回执、审核和作品归属。其他 AC 本轮 not verified。本路径仅覆盖已绑定且启用的即时图文，平台需使用首图作为封面。独立封面内容不同时走人工流程。定时与其他平台保留原流程。点击前持久化待核对标记，只接受明确成功提示和唯一合法笔记 ID，无法核对时不重试。未进行里程碑验收。

## 最终复核

根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.72 MiB）。在 src-tauri 稍后独立运行 `cargo test --no-fail-fast`，129 通过、6 忽略，rustdoc 成功（0 项）。再执行 `cargo test --lib moltskin_local_compose -- --ignored --nocapture`，1 通过。根目录 `git diff --check 8b92c0a` 通过。

## 图文标签切换

2027-01-01 macOS，基线 2dd966d。本批涉及 src-tauri/src/browser_bridge 下的 compose.js、moltskin.rs、tests.rs。

- 本机通过 CDP Runtime.evaluate 检查发布页。三个“上传图文”标签横坐标为 -9726、385、385。对每个标签中心执行 el.contains(document.elementFromPoint(x,y))，依次为 false、false、true。原脚本只取首项且未等待异步加载。
- 确认视频控件文件数为 0、无编辑器后仅点击命中的图文标签。执行 `node /tmp/crcheck.cjs "$(python3 /tmp/cr-xhs-check.py)"`，临时脚本在写文件前返回，确认上传图文选中、accept 为 .jpg,.jpeg,.png,.webp、文件数 0。没有上传、填入真实内容或提交。
- 后续 `node /tmp/cr-home-check.cjs` 连接 55013 返回 ECONNREFUSED，`ps -p 18743 -o pid,ppid,comm` 无进程。原因未知，未接入其他账号。临时脚本仅为现场诊断，回归使用下列仓库测试。
- src-tauri 下 `cargo test --lib moltskin_local_compose -- --ignored --nocapture` 1 通过。临时空白页面模拟延迟出现、屏幕外和重叠副本、延迟切换输入框，验证双图顺序、正文话题、重复填稿拦截、账号错配拦截及未点击发布。`cargo test --lib` 88 通过，7 忽略。
- AC 快照：M6-AC-02、03 partial。真实页面仅验证到空白图片上传框。线上重试身份校验、上传、最终确认与回执 not verified。M6-AC-01、04 至 14 本轮未复验。
- 根目录 `pnpm tauri build --debug --bundles app` 成功生成 creatorrelay.app（55.80 MiB），`git diff --check 2dd966d` 通过。
