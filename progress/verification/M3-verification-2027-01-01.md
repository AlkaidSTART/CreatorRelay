# M3 多账号环境复核 · 2027-01-01

基线及 HEAD 5ed9f59，初始 git status --short 为空。git diff --stat 8693451 HEAD 仅含跟踪文档。本轮仅扩展 src-tauri/src/browser_bridge/viewport.rs 中的测试，另更新 M3 跟踪及本记录。

在 src-tauri 执行

- `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib browser_bridge:: -- --include-ignored --nocapture` 7 通过，0 失败。macOS 本机 Moltskin 临时环境实际到达 https://creator.xiaohongshu.com/login ，标题“小红书创作服务平台”。输入、填稿为本地页面测试。
- `cargo test --lib platforms:: 2>&1 |tail -6` 12 通过，0 失败。

M3-AC-05 本地浏览器会话隔离 pass。两个临时小红书账号同时访问同一回环源，端口和种子不同，平台错配被拒绝。A 写入后 B 读不到 Cookie、localStorage、Cache Storage，B 写入同名数据后各读到自己的值。关闭并重启 A 后 A 数据恢复，B 缓存仍为 B。其他 AC 本轮未重新裁定（not verified）。

环境整体隔离 partial。两个页面均报告 10 线程、16 GiB、zh-CN、Asia/Shanghai、相同 HeadlessChrome/159.0.0.0 UA。mod.rs 启动参数未配置分账号代理。公网出口、其他指纹、真实双账号并发登录及人工任务回传 not verified。未使用真实凭据或发布。moltskin.rs 中小红书填稿前校验任务 UID。commands/mcp.rs 部分浏览器工具缺省 accountId 时按当前选择或访客路由，切换账号时需显式指定。下一步使用两个授权测试账号核对登录、切换、重开和草稿归属。

## 账号绑定与环境检查

基线和 HEAD 为 03e7e98 加本轮工作树。用 `git diff --stat` 核对，排除上一轮已提交的存储测试。M3-AC-05 本地同源隔离 pass。M3-AC-01 真实账号状态 partial。其余 AC 本轮 not verified。未新增验收报告。

- 根目录 `pnpm build` 成功，保留分包告警。`pnpm test` 17 文件 63 通过。`pnpm lint` 0 错误，navigation.ts 和 OverviewTrendChart.tsx 各一条原有告警。
- src-tauri 下 `cargo test --lib` 首轮 86 通过、4 忽略。`cargo test --lib browser_bridge:: -- --include-ignored` 并行启动有一次端口等待超时。改用 `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib browser_bridge:: -- --include-ignored --test-threads=1 --nocapture`，8 通过。实际打开小红书登录页，临时双账号同源 Cookie、本地存储和缓存隔离通过。出口请求用回环服务模拟，得到测试地址 192.0.2.1。
- src-tauri 下 `cargo test --no-fail-fast` 首轮 4 项旧请求缺账号，补充测试账号后复跑 126 通过、5 忽略。新增换号断言时漏写 context_scope，补齐后 `cargo test --test m8_browser_bridge` 5 通过。缺账号、错平台不发令牌，同平台换号被 AUTHORIZATION_PAYLOAD_CHANGED 拦截。十平台联网测试没有开启环境开关，不计为实测。
- macOS 仅只读核对本地账号数量，`sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" 'select platform_id,enabled,uid!="" ,count(*) from platform_accounts group by 1,2,3'` 返回一个启用且已绑定的小红书账号。未操作真实账号、上传或发布。未实测新版面板、真实双账号、外部 IP 服务或独立出口。页面 UID 核对仅覆盖可识别的小红书创作页。未配置独立代理。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.56 MiB）。`git diff --check` 通过。

## 小红书登录状态同步

2027-01-01，基线 be7c8b6，代码 HEAD d92d061。根目录 `git diff --stat be7c8b6 HEAD` 核对 9 个文件，`git diff --check be7c8b6 HEAD` 通过。用户截图显示已进入小红书创作首页，账号列表显示未登录。只读 SQLite 核对对应别名记录启用、UID 长度为 0、UNAUTHORIZED、未检测。复查可用 `sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select length(uid),status,enabled,last_checked_at from platform_accounts where platform_id='xiaohongshu' and alias='的'"`。未读取凭据或修改真实绑定。

- 根目录 `pnpm typecheck` 通过，`pnpm test` 18 文件 65 通过，覆盖待绑定、一致、错号、未检测、登录页和禁用情形。`pnpm lint` 无错误，原有 navigation.ts 和 OverviewTrendChart.tsx 两条告警。
- src-tauri 下 `cargo test --lib` 86 通过、5 忽略。`cargo test --lib moltskin_local_compose -- --ignored` 通过。追加模拟首页样本后 `cargo test --lib moltskin_local_compose -- --ignored --nocapture` 1 通过。识别昵称时跳过账号状态文字，遇多个不同 ID 拒绝识别。
- M3-AC-01、05 相关增量 partial，其他 AC 本轮 not verified。只在运行中的对应账号创作首页检测可见数字 ID，不将其写成 API 授权。真实账号登录、绑定与退出的桌面端到端流程未验证。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.59 MiB）。

## 账号目录占用与启动超时

基线 6e85d17，代码 HEAD 7b3cdca，已执行 `git diff --stat 6e85d17 HEAD`，排除 M3/M8 既有打包补记。范围为 src-tauri/src/lib.rs 及 browser_bridge 下 mod.rs、process.rs、tests.rs。通过 `git status --short`、`git diff --stat`、`git diff --check` 检查。

- macOS 操作证据。`ps -p 2725,3417 -o pid,ppid,command` 与 `lsof -nP -a -p 3417,2725 -iTCP -sTCP:LISTEN` 确认知乎、小红书两个旧 Moltskin 进程的父进程均为 1，目录与 SingletonLock 指向吻合，端口仍监听。小红书的 DevToolsActivePort 已缺失。旧启动路径在启动前直接移除端口文件，未检查进程退出。
- 用户仅批准关闭上述两个旧进程。核对可执行文件、目录、锁、回环监听者后，使用 Node WebSocket 向对应浏览器分别发送 Browser.close。首个连接关闭时报告 WebSocket error，复查 3417 已退出。2725 返回确认。`ps -p 3417,2725 -o pid,ppid,stat` 无进程，`find "$HOME/Library/Application Support/com.allure.creatorrelay/platform-sessions" -name SingletonLock` 无锁。未删除账号数据。
- 在 src-tauri 执行 `cargo test --lib` 87 通过、6 忽略。`cargo test --lib live_profile_owner_survives_duplicate_start -- --ignored --nocapture` 1 通过，第二实例被拒绝，原端口文件不变，原实例关闭后新实例可启动。`cargo test --lib concurrent_profiles_and_frame_rate -- --ignored --nocapture` 1 通过，双账号隔离及重启通过。
- M3-AC-05 临时账号隔离 pass，M3-AC-01 生命周期 partial，其余 AC 本轮 not verified。未操作真实平台页面，未实测 Tauri 整体退出。强制终止或开发模式热重启可能绕过退出回调。Unix 使用 SingletonLock 检查，不自动结束其他实例。Windows 未验证。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.61 MiB）。

## 重启后恢复账号浏览器

2027-01-01，macOS。基线 a43948b，重连实现 01e5b79，测试 47ada1d，另含 BrowserWorkspace.tsx 的重试入口。未对真实账号执行发布、关闭或页面刷新。

- `ps -ww -p 18743 -o uid=,ppid=,command=` 显示 PPID 1，账号目录与启动参数匹配。`/usr/sbin/lsof -nP -a -p 18743 -iTCP -sTCP:LISTEN -Fun` 显示本机端口 55013。只读 CDP SystemInfo.getProcessInfo 返回浏览器 PID 18743。
- `lsof -nP -iTCP:55013 |head` 显示应用 39012 连接原浏览器，热重载后再次运行 `lsof -nP -iTCP:55013 |tail -2` 显示 40751 已连接同一端口。`lsof -nP -p 40751 |grep CreatorRelay.lock |cut -c 1-65` 显示持有锁文件。
- 在 src-tauri 运行 `cargo test --lib recover_orphan_preserves_draft -- --ignored --nocapture` 1 通过。临时浏览器父进程退出，环境种子错配、端口文件错配均被拒绝，恢复后原页面文本仍为 draft，独占锁阻止二次获取，停止后释放。
- 在 src-tauri 运行 `cargo test --lib` 88 通过、7 忽略。`cargo test --lib browser_bridge:: -- --include-ignored --test-threads=1 --nocapture` 11 通过。未设置 CREATORRELAY_LIVE_BROWSER_TEST，未验证线上登录。
- 根目录 `pnpm test` 18 文件 65 通过。`pnpm lint` 无错误，OverviewTrendChart.tsx 和 navigation.ts 各一条既有警告。`git diff --check a43948b` 无输出。
- AC 快照：M3-AC-05 partial，覆盖并行临时环境与重连隔离，未手工检查跨账号重连后真实登录态。M3-AC-01 至 04、06 至 08 本轮 not verified。重试按钮未人工点击，多标签时首个匹配页未必是上次前台页。本轮未新增验收报告。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.80 MiB）。

## 账号浏览器启动与滚动

2027-01-01 macOS，基线 37817aa。初始工作树干净。本批修改 app/setup.rs、browser_bridge/{accounts,navigation,viewport}.rs 及前端 BrowserWorkspace.tsx，新增 browserInput.ts 与 browserInput.test.ts。

- 代码核对：启动使用独立只读连接在后台执行恢复。恢复标签共享最低优先级，已就绪的账号跳过恢复。浏览器路由发现新一代标签时可直接显示本次返回的目标，否则立即补查，省去原先额外的一轮 300 或 400 毫秒定时等待。此为代码路径差异，未实测整机冷启动或小红书首帧。
- 临时实验 `python3 /tmp/cr-perf.py` 首次因 Python 不支持 TemporaryDirectory 的 ignore_cleanup_errors 失败，移除后使用 8 个临时配置分别启动本地空白 Moltskin，每次并行比较固定 150ms 和从 20ms 递增至 100ms 的端口轮询，检测到版本端点可访问的平均耗时 610.875 和 609.75ms。关闭 Python 代理自动发现后重复 8 次为 597.125 和 595.25ms。收益很小，已撤销轮询间隔改动。临时脚本未入库。
- `pnpm test` 19 文件 67 通过，覆盖 100 个排队滚动事件合并成一次、总位移、在途事件及点击顺序、账号和标签边界。`pnpm lint` 通过，navigation.ts 和 OverviewTrendChart.tsx 两条既有警告。
- AC 快照：M3-AC-05 partial，覆盖输入隔离及临时环境，真实平台多账号交互未验证。M3-AC-01～04、06～08 本批未复验。未新增验收报告。
- src-tauri 下 `cargo test --lib` 88 通过、7 忽略，`cargo test --lib browser_bridge:: -- --include-ignored --test-threads=1 --nocapture` 11 通过，含临时环境并行、孤立进程恢复和本地输入。未启用线上登录测试。根目录 `pnpm tauri build --debug --bundles app` 成功生成 creatorrelay.app 55.86 MiB，`git diff --check 37817aa` 通过。
