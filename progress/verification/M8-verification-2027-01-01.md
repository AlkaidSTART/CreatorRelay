# M8 · 2027-01-01 验证记录

## 账号绑定与环境检查

基线和 HEAD 为 03e7e98 加本轮工作树。用 `git diff --stat` 核对，排除上一轮已提交的存储测试。M8-AC-03、07、09 partial，已核对平台工具参数和本地授权，未覆盖所有平台实际动作。其余 AC 本轮 not verified。未新增验收报告。

- 根目录 `pnpm build` 成功，保留分包告警。`pnpm test` 17 文件 63 通过。`pnpm lint` 0 错误，navigation.ts 和 OverviewTrendChart.tsx 各一条原有告警。
- src-tauri 下 `cargo test --lib` 首轮 86 通过、4 忽略。`cargo test --lib browser_bridge:: -- --include-ignored` 并行启动有一次端口等待超时。改用 `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib browser_bridge:: -- --include-ignored --test-threads=1 --nocapture`，8 通过。实际打开小红书登录页，临时双账号同源 Cookie、本地存储和缓存隔离通过。出口请求用回环服务模拟，得到测试地址 192.0.2.1。
- src-tauri 下 `cargo test --no-fail-fast` 首轮 4 项旧请求缺账号，补充测试账号后复跑 126 通过、5 忽略。新增换号断言时漏写 context_scope，补齐后 `cargo test --test m8_browser_bridge` 5 通过。缺账号、错平台不发令牌，同平台换号被 AUTHORIZATION_PAYLOAD_CHANGED 拦截。十平台联网测试没有开启环境开关，不计为实测。
- macOS 仅只读核对本地账号数量，`sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" 'select platform_id,enabled,uid!="" ,count(*) from platform_accounts group by 1,2,3'` 返回一个启用且已绑定的小红书账号。未操作真实账号、上传或发布。未实测新版面板、真实双账号、外部 IP 服务或独立出口。页面 UID 核对仅覆盖可识别的小红书创作页。未配置独立代理。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.56 MiB）。`git diff --check` 通过。

## 网页键盘焦点与工具栏

2027-01-01，基线与 HEAD 为 dc85eef，工作树初始干净。通过 `git diff --stat` 和 `git status --short` 核对，本轮仅涉及 BrowserWorkspace.tsx、scripts/check-browser-input.mjs 和 M8 跟踪记录。

- 根目录 `node scripts/check-browser-input.mjs` 使用本地 Chrome 渲染实际 React 组件，模拟 Tauri IPC 和两个账号。修复前点击后焦点为 BODY，11 位数字和退格未送达。阻止 pointerdown 后续默认聚焦行为后复跑通过，焦点为 TEXTAREA，手机号、前导零验证码、退格、中文文本和切换后账号路由符合预期。中文使用 insertText，未模拟完整输入法组合。
- src-tauri 下 `cargo test --lib local_viewport_input -- --ignored --nocapture` 1 通过，实际 Moltskin 本地输入框验证点击、文本、退格和滚动。
- 根目录 `pnpm test` 17 文件 63 项通过。`pnpm lint` 无错误，原有 navigation.ts、OverviewTrendChart.tsx 两条告警。`git diff --check` 通过。
- M8-AC-03、07、09 相关交互 partial。未做 macOS WebView 到真实平台的端到端验证，未发送验证码。其余 AC 本次 not verified。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.56 MiB）。

## 地址栏并排账号标签

基线及 HEAD 为 f7e1c9e 加本轮工作树。通过 `git status --short`、`git diff --stat` 核对，排除前一批打包结果补记。范围为 BrowserWorkspace.tsx、scripts/check-browser-input.mjs 和 M8 记录。

- 根目录 `node scripts/check-browser-input.mjs` 通过。Chrome 本地渲染、模拟 Tauri 数据，两个标签同排且不重叠，点击切换选中状态及输入目标。扩到 12 个标签后复跑通过，验证横向溢出、滚动和末项输入。
- 根目录 `pnpm lint` 无错误，保留 navigation.ts 和 OverviewTrendChart.tsx 两项原有告警。`git diff --check` 通过。
- M8-AC-03、07、09 相关界面验证 partial。未操作真实账号或验证桌面多账号会话，其他 AC 本批 not verified。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app。

## 小红书登录状态同步

2027-01-01，基线 be7c8b6，代码 HEAD d92d061。根目录 `git diff --stat be7c8b6 HEAD` 核对 9 个文件，`git diff --check be7c8b6 HEAD` 通过。用户截图显示已进入小红书创作首页，账号列表显示未登录。只读 SQLite 核对对应别名记录启用、UID 长度为 0、UNAUTHORIZED、未检测。复查可用 `sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select length(uid),status,enabled,last_checked_at from platform_accounts where platform_id='xiaohongshu' and alias='的'"`。未读取凭据或修改真实绑定。

- 根目录 `pnpm typecheck` 通过，`pnpm test` 18 文件 65 通过，覆盖待绑定、一致、错号、未检测、登录页和禁用情形。`pnpm lint` 无错误，原有 navigation.ts 和 OverviewTrendChart.tsx 两条告警。
- src-tauri 下 `cargo test --lib` 86 通过、5 忽略。`cargo test --lib moltskin_local_compose -- --ignored` 通过。追加模拟首页样本后 `cargo test --lib moltskin_local_compose -- --ignored --nocapture` 1 通过。识别昵称时跳过账号状态文字，遇多个不同 ID 拒绝识别。
- M8-AC-03、07 相关增量 partial，其他 AC 本轮 not verified。只在运行中的对应账号创作首页检测可见数字 ID，不将其写成 API 授权。真实账号登录、绑定与退出的桌面端到端流程未验证。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.59 MiB）。
