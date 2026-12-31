# M6 浏览器迁移验证 · 2026-12-31

基线 23e39b3，验证时 HEAD 0edaf23 加工作区中的导航超时修正及安装脚本。通过 `git diff --stat 23e39b3` 核对变更。仅记录浏览器迁移，非验收报告。

## AC 快照

M6-AC-03、04、14 为 partial。已验证本地授权流程、模拟图文顺序与账号不匹配中止，未核实登录后的实际平台行为。其余 AC 本轮未逐项复核（not verified），不更改历史结论。

## 检查与证据

- 在仓库根目录执行 `pnpm build` 成功（Vite 分包警告），`pnpm test` 17 文件 63 项通过，`pnpm lint` 无错误，保留 navigation.ts 与 OverviewTrendChart.tsx 两项既有警告。
- Apple Silicon 独立内核 159.0.8154.113 v120，下载后在安装目录执行 `echo 'c32a324c186e2a45b2d44003f85758a59a424e1dad3a0f2258c2a342a2fde420  kernel.tar.gz' | shasum -a 256 -c -` 返回 OK。安装步骤见 [脚本](../../scripts/install-moltskin.sh)。根目录 `sh scripts/install-moltskin.sh` 已验证保留已安装版本分支。
- 以下命令在 `src-tauri` 下执行。首次 `cargo test --lib` 发现旧工具计数仍要求 8 项，移除两项扩展工具后修正为 6 项。首次 `cargo test` 的 m8_browser_bridge 和小红书实页加载遇到 CDP 读取超时。为页面导航和启用设置 20 秒等待后重跑 `cargo test`，125 通过、0 失败、2 忽略。
- `cargo test --lib -- --ignored` 两项通过。真实 Moltskin 进程、本地空白页模拟控件、超过 64 KiB 的 CDP 请求、两份模拟文件顺序、正文话题、错误账号中止、未触发提交。未测试平台实际接收图片。
- `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib live_isolated_chrome_can_load_a_creator_center` 1 项通过。旧测试名沿用 chrome，实际启动 Moltskin 临时配置，验证小红书 HTTPS 地址、标题与可识别正文。未启用十平台实页验证。
- 未登录、未提交、未手工验证绑定弹窗、编辑器、封面及归档。旧扩展队列未迁移，不自动认定历史任务成功。多账号并发、其他操作系统和分发包未验证。

## 追加验证 · 内置浏览器与专用路由

- 变更基线 `b22033c`，复核时 HEAD `b64a6da` 加未提交路由、平台入口和窗口控制修正。`git diff --stat b22033c`、`git diff b22033c --check` 核对本批次，无空白错误。M6-AC-03、04、14 仍为 partial，其他 AC 未在本次逐条验证。
- 在根目录运行 `pnpm build` 通过（Vite 分包警告）。路由调整后 `pnpm typecheck` 通过，`pnpm test` 17 文件 63 项通过，`pnpm lint` 无错误，保留两项原有告警。
- 在 src-tauri 下运行 `cargo test`，125 通过、3 忽略、0 失败。`cargo test --lib -- --ignored` 三项通过。新增 local_viewport_input 在真实无窗口 Moltskin 本地页验证 JPEG 画面、指针、中文输入、退格与滚动。另两项覆盖页面操作和图文填稿。运行 `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib live_isolated_chrome_can_load_a_creator_center` 一项通过，仅访问小红书未登录页。
- `pnpm dev` 首次因 1420 端口已有开发服务而失败。复用该服务在 src-tauri 运行 `cargo run --no-default-features` 可启动。系统已安装版仍包含旧的外部打开入口，未覆盖。改用独立应用标识验证，避免混用数据。
- 根目录执行 `pnpm tauri build --debug --bundles app --config '{"productName":"CreatorRelay Preview","identifier":"com.allure.creatorrelay.preview"}'` 成功。最初普通打开受 MCP 工作区要求阻塞，改为用户手动打开走 open_platform，AI 调用保留授权。重打包后在未选工作区状态从创作者中心打开小红书，应用内显示登录页和工具栏。该弹层版本已由独立路由替代。
- 未输入凭据，未点击发送验证码，未上传或发布。页面通过 CDP 传送画面和操作，不显示内核原生菜单。文件选择要求当前页面只有一个可用上传控件。多账号并发、第三方授权跳转兼容性和 Windows 未验证。
- 独立路由最终包在根目录运行 `pnpm tauri build --debug --bundles app --config '{"productName":"CreatorRelay Browser","identifier":"com.allure.creatorrelay.browser"}'` 成功。手工检查 CreatorRelay Browser.app，未选工作区时从侧栏进入 `#/browser` 可见平台选择器。转到「创作者中心」点击小红书的「打开」后，应用自动切换至 `#/browser`，主界面出现小红书创作服务平台标签、https://creator.xiaohongshu.com 和 Moltskin 网页画面。切到 `#/publishing` 后再点「内置浏览器」，原标签和网页画面恢复。该测试未验证登录状态持久化。系统安装版未替换。

## 账号环境与帧率 · 2026-12-31

- 本轮基线为 b64a6da 加先前工作区的浏览器路由与入口调整，0f7524c 混合收录了前一批和本批修改。通过 `git diff --stat b64a6da` 比较，排除之前的独立路由、访客入口和历史验证记录。核对时 HEAD 为 1102e65 加 src-tauri/src/commands/mcp.rs 账号选择修正。本节只涉及发布任务、作品与图文操作按 accountId 选择环境。
- AC 快照：M6-AC-01、04、14 partial，未以真实双账号完成图文发布与归档。其余 AC 本轮 not verified，不重新裁定原里程碑。
- 根目录 `pnpm build` 成功（原有分包告警），`pnpm test` 17 文件 63 项通过，`pnpm lint` 无错误，保留 navigation.ts 与 OverviewTrendChart.tsx 两项原有告警。
- 在 src-tauri 执行 `cargo test --lib concurrent_profiles_and_frame_rate -- --ignored --nocapture`。首次关闭时直接终止进程，重开后持久 Cookie 丢失。改为先发 Browser.close，等待退出，超时才强制终止。重测通过。两个小红书本地记录使用不同硬件种子和 CDP 端口，同一回环站点的 Cookie 与 localStorage 隔离。重开 A 保留持久 Cookie、本地存储和种子，B 会话不变。错误平台与账号组合被拒绝。
- 在 src-tauri 执行 `cargo test` 125 通过、4 忽略，`cargo test --lib -- --ignored --nocapture` 4 通过。1360×840 本地背景动画采集，旧截图循环 2 秒计时 5.9 fps，新 Page.startScreencast 3 秒计时 35.8 fps。独立复测为 5.5 和 34.8 fps。只测至 Rust 收帧，不代表桌面最终渲染帧率。
- 根目录 `pnpm tauri build --debug --bundles app --config '{"productName":"CreatorRelay Accounts","identifier":"com.allure.creatorrelay.accounts"}'` 成功。用独立调试包在「内置浏览器」新增两个本地别名「测试主号」「测试副号」，打开两份小红书登录页。副号激活后切回主号，两个标签仍存在，选中状态、地址栏别名与画面正确。侧栏为窗口图标。未输入凭据、发送验证码、上传或发布。后续 MCP 路由修正未包含在该独立包中。
- 环境分离不保证所有设备特征不同，也不保证平台登录长期有效。旧共享配置保留为访客，不复制到账号环境。未验证 Windows、Linux 或真实平台并发登录。
- 最终代码 8693451。根目录执行 `pnpm tauri build --debug --bundles app` 成功，生成使用原应用标识的 creatorrelay.app，未覆盖系统安装版。MCP 调整后再次在 src-tauri 运行 `cargo test`，125 通过、4 忽略，末尾 rustdoc 与打包并行时出现 E0463。待打包完成后单独执行 `cargo test --doc` 成功（0 个文档测试）。最终包未另行登录实测。
