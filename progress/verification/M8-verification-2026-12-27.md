# 2026-12-27 日常浏览器桥接 P2 / P3 验证

基线 bea9397a5dd56249f8ae2fe3da8fe2aac55a3c61，目标为其上的未提交工作树。macOS 27.3.1，Edge 159.0.4402.72，扩展及桌面端均为 0.1.0。独立计划，本轮 M8-AC-01 至 09 均未重验，M6 依赖未解除。

| 检查（仓库根目录） | 结果 |
| --- | --- |
| `pnpm test:extension` | 5 通过。4 项解析回归，1 项模拟 worker 握手、工作区暂停、旧配对隔离、恢复投递与 ACK 清队。 |
| `cd src-tauri && cargo test extension_bridge` | 5 通过，1 项隔离浏览器测试默认忽略。 |
| `cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test extension_bridge::tests::browser_roundtrip -- --ignored` | 1 通过。临时配置配对，测试页入队，数据库提交后丢首个 ACK，断线重连，同一事件补交，最终 verified 有值，至少两次连接和两次 ACK 尝试。 |
| `node --check browser-extension/popup.js && git diff --check` | 通过。 |

| 场景 | 状态 | 证据与缺口 |
| --- | --- | --- |
| P1 目标页 | partial | Edge 单页往返通过，双标签、撤销和关闭未实测。 |
| P2 工作区与重放 | partial | identity_pause_replay_order_and_expiry 在内存 SQLite 切到另一工作区后无候选，切回保存 A，再确认 B，重放 A 得 ACK，迟到的另一旧事件被拒，B 仍已确认。完整浏览器重启、静默恢复、真实工作区切换未验证。 |
| P3 身份确认 | partial | 过期确认返回错误且数据库仍未确认。来源、切号清除确认和绑定审计有 Rust 回归。未操作真实账号，未手测切号、退出、不可读、绑定或弹窗文案。 |

本次采用桌面端已有的五分钟确认窗口，以观察时间计算。收据尚无清理策略。隔离 Edge 验证的是测试页，未验证真实身份事件。未新增验收报告。

## 追加复测 · P1 / P2 双标签页和进程重启

初始基线 bea9397，期间 HEAD 更新为 ab443eb8a530aedb89a902e348cc16d1671aafc7（含首版重启测试），最终测试对象为其上的工作树。macOS 27.3.1 arm64，扩展与桌面端 0.1.0。使用临时扩展副本、独立配置、随机回环端口及内存 SQLite。

在仓库根目录运行以下命令。Chrome for Testing 159.0.8154.112 为临时下载，复测时替换解压路径。

```sh
cd src-tauri && BRIDGE_BROWSER="/var/folders/c0/wc483xtx6f55nb0tmbv9xs7m0000gn/T/tmp.cgnZPhNVex/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" cargo test --lib extension_bridge -- --include-ignored
cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge -- --include-ignored
pnpm test:extension
rustfmt --check --edition 2024 src-tauri/src/extension_bridge.rs
git diff --check
```

Chrome for Testing 7 通过（15.89 秒），Edge 159.0.4402.72 为 6 通过、1 失败（47.36 秒）。两组各含相同的 5 项单元测试。扩展测试 5 通过，格式与差异检查通过。

| 场景 | Chrome for Testing | Edge | 可复现证据 |
| --- | --- | --- | --- |
| P1 双标签页 | pass | pass | browser_roundtrip 复制相同 URL 和标记，第二页先发送，返回 false 且队列无对应事件，随后目标页成功。 |
| P2 丢 ACK 和连接恢复 | pass | pass | 目标页首次落库后断线，重连补交。共两次 ACK 尝试，后续轮询无事件。 |
| P2 完整重启及静默重连 | pass | fail | browser_restart 在首次提交后丢 ACK，退出浏览器，切换工作区并清空在线时间，复用配置启动空白页。Chrome 自动重连。Edge 只有 1 次连接和 1 次 ACK 尝试。 |
| P2 跨工作区暂停、切回补交 | pass | not verified | Chrome 在第二工作区收到 paused，无验证记录，切回后原 verified 时间不变，第二次 ACK 后观察到空轮询。Edge 未到达暂停步骤。 |

单独排查命令为 `cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge::tests::browser_restart -- --ignored --nocapture`。优雅退出和规范化扩展路径后仍失败。检查该次临时配置 Default/Secure Preferences，扩展条目在重启后出现 disable_reasons=[16777216]。仅记录观察值，未确定停用原因，未改写浏览器设置。

日常配置重启、真实桌面 UI 切换工作区、长时间后台休眠、未配对和撤销的跨浏览器手测仍未验证。P1、P2 维持 partial，M8 验收状态不变。

## 追加复测 · Edge 重启恢复与配对生命周期

起点 ab443eb，期间 HEAD 更新至 0c5708bdccdac143383a9b3bf22d66f9973a5ba1，最终结果对应其上的工作树。macOS 27.3.1 arm64，Chrome for Testing 159.0.8154.112，Edge 159.0.4402.72，扩展与桌面端 0.1.0。以下结果更新上一轮隔离环境结论，保留此前失败记录。

[Chromium 停用原因定义](https://github.com/chromium/chromium/blob/main/extensions/browser/disable_reason.h)中 16777216 对应开发人员模式关闭时停用开发扩展。Edge 临时配置预写普通 Preferences 后重启仍失败。使用 playwright-core 通过扩展页启用后，准备进程和测试进程使用不同钥匙串设置时仍失败，临时配置中开发模式值消失。同一临时配置的两次启动均采用与 Playwright 相同的测试钥匙串参数后，单项重启通过（14.66 秒），两轮完整回归也通过。此结论仅限该测试环境。

从仓库根目录分别运行。Chrome 路径是临时解压目录，复测时替换为本机测试版路径。

```sh
pnpm install --offline --frozen-lockfile --ignore-scripts
cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge::tests::browser_restart -- --ignored
cd src-tauri && BRIDGE_BROWSER="/var/folders/c0/wc483xtx6f55nb0tmbv9xs7m0000gn/T/tmp.rqv0XMKst0/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" cargo test --lib extension_bridge -- --include-ignored
cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge -- --include-ignored
pnpm test:extension
rustfmt --edition 2024 --check src-tauri/src/extension_bridge.rs
node_modules/.bin/prettier --check browser-extension/{worker.js,popup.js,worker.test.cjs} src-tauri/tests/edge_profile.mjs
git diff --check
```

安装成功（注册表重试警告）。Chrome 最终 7 通过，28.85 秒。Edge 最终 7 通过，29.86 秒。各含 5 个相同的 Rust 单测及两个浏览器测试。扩展 5 通过，格式与差异检查通过。

| 范围 | 结果 | 证据 |
| --- | --- | --- |
| P1 未配对、双页、在线撤销 | pass | 两款浏览器 browser_roundtrip 检查弹窗「尚未配对」且 Core 拒绝发起任务，原页回传、复制页被拒。在线撤销后 Core 拒绝新任务，弹窗显示「配对已撤销」且旧凭据已清空，再用预置的新测试码配对，新实例不继承原验证结果。 |
| P1 浏览器关闭 | pass | browser_restart 等待真实心跳超时，数据库保留配对，Core 报离线并拒绝测试请求。未手动改写在线时间。 |
| P2 重启、补交和工作区切换 | pass | 首次提交后丢 ACK，关闭浏览器，再切换内存 SQLite 工作区。以空白页重启后收到暂停，第二工作区无验证时间。切回后同一事件补交，时间不变，第二次 ACK 后为空轮询。 |
| P1 / P2 日常配置及手动降级路径 | not verified | 未退出日常浏览器、未手测真实桌面工作区切换及系统浏览器降级入口。离线期间撤销时旧连接不能收到已认证的通知。 |

P1 / P2 仍为 partial。未操作真实平台账号，未重验 M8-AC-01 至 09。

## 追加复测 · 2026-12-27 桌面构建、账号绑定与真实首页读取

基线 21d8adb，最终目标为其上的未提交工作树。macOS 27.3.1，Chrome 实际已登录创作者中心。日常工作区为「生活」，小红书记录别名「技术」。扩展版本 0.1.0。用户授权把 Chrome 当前显示的 AlkaidSTART、ID 11569759933 绑定到「技术」，并准备仅自己可见的人工任务。没有提交或公开操作。

- `pnpm build` 通过。bundled JavaScript 超过 500 kB 的 Vite 提示仍存在。
- `pnpm test:extension` 5 项通过。
- `cd src-tauri && cargo test --lib` 94 项通过、3 项忽略。
- `cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge -- --include-ignored` 11 项通过。
- 构建 `pnpm tauri build --debug --bundles app` 通过并启动项目内测试版。
- 桌面 UI 显示候选账号 ID 后，用户选择「技术」并点击绑定。SQLite 审计表有一笔 IDENTITY_BOUND，账号 UID 已写入。本步骤已按用户明确授权完成。平台状态保留 NEEDS_REAUTH，因为小红书官方身份校验仍未实现。只读浏览桥接许可单独保存在 bridge_binding。
- 用户授权的图文测试内容已生成并关联「技术」发布任务。标题为「创作工具联调测试」。正文为「这是一条创作工具回传测试笔记，用于核对发布状态。」原创图片作为媒体及封面。任务 ID 为 `fde6e099-b146-4d14-b95e-f00dc3963e9c`。曾生成一条未设封面且验证失败的初稿任务，后将其标记取消，并用封面重建任务。最终任务仍是 NEEDS_MANUAL_ACTION。
- 已发出第一页同步请求 `76d7554c…`，扩展要求在当前笔记管理页确认读取。管理页当前显示「全部 4」、至少两篇视频作品及可见观看、评论、点赞、收藏和分享累计值。
- 扩展尝试未形成事件。平台首页账号标识读取和身份绑定已经验证，笔记管理页面虽能显示昵称及作品卡片，但页面行没有可访问的稳定作品链接或 ID。观察脚本因此拒绝将作品写入，未写入外部作品表，第一页请求仍需处理并可重新发起。
- 目标标签页检测依赖浏览器 active 状态和 Chrome 原生弹窗。工具触发等待时弹窗可以抢走焦点。检查过的请求在数据库显示 unknown。
- 当前 task 仍为 NEEDS_MANUAL_ACTION，external_id 为空，next_action 仍指向人工操作。没有把平台状态显示为已发布。没有点击网站提交按钮。
- 只读工作区状态重新检查确认桥接正确校验了稿件版本、账号和授权。平台最终提交、关页、审核中及仅自己可见状态都没有真实回执证据。

## 追加验证 · 人工发布 UI 入口

范围为发布任务行的人工发布入口和完成后的人工回传入口，基于工作树基线 `21d8adb`。未调用真实平台提交，也未变更账号授权或任务数据。

```sh
pnpm build
node_modules/.bin/prettier --check src/views/publishing/components/PublishTaskList.tsx src/views/publishing/components/ManualCompleteModal.tsx src/views/publishing/hooks/usePublishing.ts src/utils/operations.ts
git diff --check
```

- `pnpm build`：通过，TypeScript 检查和 Vite 生产构建完成。仍有既有的大 chunk 提示（约 1.49 MB）。
- Prettier 检查：通过，四个前端文件格式正确。
- `git diff --check`：通过。
- 行为实现：待人工处理的任务行提供“开始人工发布”，先导出并打开发布包目录，再打开平台发布页；提供“回传结果”直接打开完成人工记录表单。空 ID 记录会使用人工占位标识，UI 明示这不代表平台已自动验证。
- 未验证：没有对实际渲染界面进行 CUA 手动点测；没有自动把任务标题/正文/媒体填进网页；没有在平台实际提交；没有稳定作品 ID 的回传验证。P5 仍为 partial，M8 不接受。

## 追加验证 · 扩展填稿

范围为已登录小红书创作者中心当前页的标题/正文填入，不含素材上传、提交、发布和自动作品 ID 识别。实现基线为本轮工作树；账号和任务数据没有被本次自动化测试修改。

```sh
(cd src-tauri && cargo test --lib)
pnpm test:extension
pnpm build
rustfmt --edition 2024 --check src-tauri/src/extension_bridge/jobs.rs src-tauri/src/extension_bridge/jobs/tests.rs src-tauri/src/mcp/browser_tools.rs
node_modules/.bin/prettier --check browser-extension/observations.js browser-extension/observations.test.cjs browser-extension/popup.js browser-extension/popup.html src/features/creator-center/ExtensionOperations.tsx
git diff --check
pnpm tauri build --debug --bundles app
```

- Rust：95 通过、3 忽略。新增 `fill_delivers_current_title_and_body_without_submitting` 覆盖任务版本对应标题和正文送达、填稿回执不改变待人工状态且不写外部作品 ID，并检查任务变更后过期填稿请求不再下发。
- 扩展：7 通过。新增 DOM 模拟用例验证标题和正文写入，且拒绝覆盖页面中已有不同内容。
- 前端构建及格式/差异检查：通过。`pnpm tauri build --debug --bundles app` 通过并生成 `src-tauri/target/debug/bundle/macos/creatorrelay.app`。Vite 仍显示约 1.49 MB chunk 的提示。
- 真实页面观察：Chrome 当前登录的发布页在上传图文素材前没有标题和正文输入框。扩展 UI 已明确要求先上传素材再确认填稿。未上传素材、未执行真实 DOM 填写、未提交内容；平台 DOM 适配和真实 ACK 仍为 not verified。
- P5：partial。没有真实发布回执，未创建验收报告。

## 追加实测 · 桌面重启后配对恢复阻塞

在完成上方 `pnpm tauri build --debug --bundles app` 后正常结束并重新启动本地 debug CreatorRelay。进程 96174 在 `127.0.0.1:47631` 监听。Chrome 仍处于已登录的小红书发布页，账号可见为 AlkaidSTART。该页面在图文素材上传前没有标题/正文字段。

复测使用的命令：

```sh
kill -TERM 94278 && sleep 2 && open -na /Users/allure/Desktop/CreatorRelay/src-tauri/target/debug/bundle/macos/creatorrelay.app && sleep 3
lsof -nP -iTCP:47631 -sTCP:LISTEN
sqlite3 "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select count(*) from bridge_pair; select count(*) from bridge_identity; select count(*) from bridge_binding; select id,status,external_id from publish_tasks where id='fde6e099-b146-4d14-b95e-f00dc3963e9c';"
```

结果：debug app 重启后端口监听成功；本地账号和任务查询见下列说明，配对密钥未读取。

- 打开 Chrome 的 CreatorRelay Bridge 弹窗，看到“暂时离线”。点“连接此浏览器”后出现“配对码无效”。没有输入新配对码、读出旧配对密钥或触发身份绑定。
- 只读查询本地 `creatorrelay.sqlite3`：`bridge_pair` 有 1 行；`bridge_identity` 为 0 行；`bridge_binding` 为 0 行。账号「技术」仍绑定 ID 11569759933，待人工任务 `fde6e099-b146-4d14-b95e-f00dc3963e9c` 仍为 `NEEDS_MANUAL_ACTION` 且 external_id 为空。
- CUA 对 CreatorRelay 窗口返回 `AXError.cannotComplete` / `timeoutReached`，无法安全从桌面 UI 生成新配对码。当前因果不明，不推断为应用关闭或扩展重载导致的数据丢失。
- 源码已把桌面桥接区已配对但离线时的按钮改为“重新配对”，直接生成新的一次性配对码，减少恢复步骤；该界面改动尚未在实际窗口手动点测，也未生成或输入任何新配对码。
- 真实平台没有上传素材、没有执行填稿、没有点提交。该环境的真实填稿与回传仍为 not verified；P1/P2 重启恢复证据不能外推到日常 Chrome 配置。
- skydive 当前未出现在可用工具或本机 CLI 中；已尝试 CUA 作为替代，但 CreatorRelay app 窗口读取失败。
- 在改好“重新配对”入口后再次构建并重启 debug app：`kill -TERM 96174 && sleep 2 && open -na /Users/allure/Desktop/CreatorRelay/src-tauri/target/debug/bundle/macos/creatorrelay.app && sleep 3`；随后 `lsof -nP -iTCP:47631 -sTCP:LISTEN` 显示 `127.0.0.1:47631` 正在监听。没有再次自动化读取 app 窗口或 Chrome 弹窗，故入口和配对恢复未验证。

## 追加实测 · 日常 Chrome 当前连接与身份识别阻塞

2026-12-27 使用 macOS CUA 检查日常 Chrome。创作者中心当前标签为 `creator.xiaohongshu.com/new/note-manager`。Chrome 无障碍树只返回浏览器工具栏和标签页，没有小红书页面正文；扩展弹窗可读，显示“已连接 桌面端已连接，扩展会自动重连”。

- 点扩展“识别当前小红书账号”后，弹窗明确显示“当前账号无法核验或已切换，已暂停。请回到创作者首页重新识别。” 当前经理页面无法完成身份读取；此次重试没有生成可确认的新身份候选，也没有重新绑定账号。
- 重新选择小红书标签页并刷新后未能恢复可读的创作者中心页面。CUA 截图观察到的当前画面为空白；未通过页面内容或截图确认登录状态。没有上传测试图片、没有填稿、没有提交或回传任务。
- 桌面端 WebSocket 扩展状态为已连接，因此这次阻塞不是当前桌面桥接离线。实际身份表和绑定表未在本轮重新查询，先前记录的缺失值不作为本次新证据。
- skydive 未出现在本机 CLI 或可用工具中。尝试使用 CUA 检查页面和扩展，扩展弹窗可操作，但创作者中心页面无可读内容；真实身份识别、DOM 填稿与回传均仍为 not verified。
- 下一步需恢复创作者中心可读页面（例如通过用户现有的有效登录标签页或重新加载后确认页面已渲染），再重新识别账号。仅在桌面端出现明确候选且账号匹配后继续已授权的私密测试任务；不代点平台发布。

### 复测更新 · 创作者中心首页恢复

随后在 Chrome 已有的另一个小红书创作者中心标签页中观察到 `/new/home` 已正常渲染。页面显示昵称 `AlkaidSTART` 和账号 ID `11569759933`，首页有创作服务平台导航和数据内容。该观察证明至少此标签页可读，不能证明扩展身份事件已成功送达桌面端。尝试继续打开扩展弹窗时，Chrome 切回用户正在使用的 ChatGPT 标签页；没有完成新的识别确认，不将本次记为 P3 回传通过。没有触碰账号绑定、素材或发布任务。

- 结果：创作者中心可读页面恢复；扩展识别回执、测试任务填稿及回传仍为 not verified。
- 下一步：在扩展弹窗能够保持并操作时重新执行识别，核对桌面候选 ID 后再继续任务填稿；如果浏览器焦点被用户切走，暂停 UI 操作。

### 只读状态复查

随后通过 SQLite 只读查询本地工作区状态：`bridge_pair` 1 行、`bridge_identity` 0 行、`bridge_binding` 0 行；账号「技术」仍有一行，平台为小红书、UID 为 `11569759933`、状态 `NEEDS_REAUTH`；测试任务 `fde6e099-b146-4d14-b95e-f00dc3963e9c` 仍是 `NEEDS_MANUAL_ACTION`，`external_id` 为空。桌面端进程 171 当前监听 `127.0.0.1:47631`。命令：

```sh
sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select 'bridge_pair',count(*) from bridge_pair union all select 'bridge_identity',count(*) from bridge_identity union all select 'bridge_binding',count(*) from bridge_binding; select id,status,coalesce(external_id,'') from publish_tasks where id='fde6e099-b146-4d14-b95e-f00dc3963e9c';"
sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select id,platform_id,alias,nickname,uid,status from platform_accounts where alias='技术' or uid='11569759933';"
lsof -nP -iTCP:47631 -sTCP:LISTEN
```

当前数据库没有待确认身份候选或身份绑定记录。此前文档记载的用户确认绑定不代表这份当前数据库仍保存该状态；没有直接改写数据库或伪造确认。Chrome 此时正在用户的 ChatGPT 语音会话中，故暂停切换标签页。测试任务没有变化。
