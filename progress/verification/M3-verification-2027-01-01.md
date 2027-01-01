# M3 多账号环境复核 · 2027-01-01

基线及 HEAD 5ed9f59，初始 git status --short 为空。git diff --stat 8693451 HEAD 仅含跟踪文档。本轮仅扩展 src-tauri/src/browser_bridge/viewport.rs 中的测试，另更新 M3 跟踪及本记录。

在 src-tauri 执行

- `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib browser_bridge:: -- --include-ignored --nocapture` 7 通过，0 失败。macOS 本机 Moltskin 临时环境实际到达 https://creator.xiaohongshu.com/login ，标题“小红书创作服务平台”。输入、填稿为本地页面测试。
- `cargo test --lib platforms:: 2>&1 |tail -6` 12 通过，0 失败。

M3-AC-05 本地浏览器会话隔离 pass。两个临时小红书账号同时访问同一回环源，端口和种子不同，平台错配被拒绝。A 写入后 B 读不到 Cookie、localStorage、Cache Storage，B 写入同名数据后各读到自己的值。关闭并重启 A 后 A 数据恢复，B 缓存仍为 B。其他 AC 本轮未重新裁定（not verified）。

环境整体隔离 partial。两个页面均报告 10 线程、16 GiB、zh-CN、Asia/Shanghai、相同 HeadlessChrome/159.0.0.0 UA。mod.rs 启动参数未配置分账号代理。公网出口、其他指纹、真实双账号并发登录及人工任务回传 not verified。未使用真实凭据或发布。moltskin.rs 中小红书填稿前校验任务 UID。commands/mcp.rs 部分浏览器工具缺省 accountId 时按当前选择或访客路由，切换账号时需显式指定。下一步使用两个授权测试账号核对登录、切换、重开和草稿归属。
