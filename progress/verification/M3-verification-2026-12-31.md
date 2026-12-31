# M3 · 2026-12-31 验证记录

## 账号环境与帧率 · 2026-12-31

- 本轮基线为 b64a6da 加先前工作区的浏览器路由与入口调整，0f7524c 混合收录了前一批和本批修改。通过 `git diff --stat b64a6da` 比较，排除之前的独立路由、访客入口和历史验证记录。核对时 HEAD 为 1102e65 加 src-tauri/src/commands/mcp.rs 账号选择修正。本节只涉及账号级浏览器进程、配置与生命周期。
- AC 快照：M3-AC-05 本地同站点隔离 pass。M3-AC-01、07 新增浏览器生命周期路径 partial，未实测真实平台账号的停用及删除。其余 AC 本轮 not verified，不重新裁定原里程碑。
- 根目录 `pnpm build` 成功（原有分包告警），`pnpm test` 17 文件 63 项通过，`pnpm lint` 无错误，保留 navigation.ts 与 OverviewTrendChart.tsx 两项原有告警。
- 在 src-tauri 执行 `cargo test --lib concurrent_profiles_and_frame_rate -- --ignored --nocapture`。首次关闭时直接终止进程，重开后持久 Cookie 丢失。改为先发 Browser.close，等待退出，超时才强制终止。重测通过。两个小红书本地记录使用不同硬件种子和 CDP 端口，同一回环站点的 Cookie 与 localStorage 隔离。重开 A 保留持久 Cookie、本地存储和种子，B 会话不变。错误平台与账号组合被拒绝。
- 在 src-tauri 执行 `cargo test` 125 通过、4 忽略，`cargo test --lib -- --ignored --nocapture` 4 通过。1360×840 本地背景动画采集，旧截图循环 2 秒计时 5.9 fps，新 Page.startScreencast 3 秒计时 35.8 fps。独立复测为 5.5 和 34.8 fps。只测至 Rust 收帧，不代表桌面最终渲染帧率。
- 根目录 `pnpm tauri build --debug --bundles app --config '{"productName":"CreatorRelay Accounts","identifier":"com.allure.creatorrelay.accounts"}'` 成功。用独立调试包在「内置浏览器」新增两个本地别名「测试主号」「测试副号」，打开两份小红书登录页。副号激活后切回主号，两个标签仍存在，选中状态、地址栏别名与画面正确。侧栏为窗口图标。未输入凭据、发送验证码、上传或发布。后续 MCP 路由修正未包含在该独立包中。
- 环境分离不保证所有设备特征不同，也不保证平台登录长期有效。旧共享配置保留为访客，不复制到账号环境。未验证 Windows、Linux 或真实平台并发登录。
- 最终代码 8693451。根目录执行 `pnpm tauri build --debug --bundles app` 成功，生成使用原应用标识的 creatorrelay.app，未覆盖系统安装版。MCP 调整后再次在 src-tauri 运行 `cargo test`，125 通过、4 忽略，末尾 rustdoc 与打包并行时出现 E0463。待打包完成后单独执行 `cargo test --doc` 成功（0 个文档测试）。最终包未另行登录实测。
