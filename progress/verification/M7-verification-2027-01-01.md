# M7 · 2027-01-01 验证记录

## 账号绑定与环境检查

基线和 HEAD 为 03e7e98 加本轮工作树。用 `git diff --stat` 核对，排除上一轮已提交的存储测试。M7-AC-03、06 partial，已核对授权参数变化拦截。M7-AC-07 真实多目标操作 not verified。其余 AC 本轮 not verified。未新增验收报告。

- 根目录 `pnpm build` 成功，保留分包告警。`pnpm test` 17 文件 63 通过。`pnpm lint` 0 错误，navigation.ts 和 OverviewTrendChart.tsx 各一条原有告警。
- src-tauri 下 `cargo test --lib` 首轮 86 通过、4 忽略。`cargo test --lib browser_bridge:: -- --include-ignored` 并行启动有一次端口等待超时。改用 `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib browser_bridge:: -- --include-ignored --test-threads=1 --nocapture`，8 通过。实际打开小红书登录页，临时双账号同源 Cookie、本地存储和缓存隔离通过。出口请求用回环服务模拟，得到测试地址 192.0.2.1。
- src-tauri 下 `cargo test --no-fail-fast` 首轮 4 项旧请求缺账号，补充测试账号后复跑 126 通过、5 忽略。新增换号断言时漏写 context_scope，补齐后 `cargo test --test m8_browser_bridge` 5 通过。缺账号、错平台不发令牌，同平台换号被 AUTHORIZATION_PAYLOAD_CHANGED 拦截。十平台联网测试没有开启环境开关，不计为实测。
- macOS 仅只读核对本地账号数量，`sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" 'select platform_id,enabled,uid!="" ,count(*) from platform_accounts group by 1,2,3'` 返回一个启用且已绑定的小红书账号。未操作真实账号、上传或发布。未实测新版面板、真实双账号、外部 IP 服务或独立出口。页面 UID 核对仅覆盖可识别的小红书创作页。未配置独立代理。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.56 MiB）。`git diff --check` 通过。
