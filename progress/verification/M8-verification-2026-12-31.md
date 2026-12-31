# M8 浏览器迁移验证 · 2026-12-31

基线 23e39b3，验证时 HEAD 0edaf23 加工作区中的导航超时修正及安装脚本。通过 `git diff --stat 23e39b3` 核对变更。仅记录浏览器迁移，非验收报告。

## AC 快照

M8-AC-03、07、09 为 partial。已验证本地授权流程、模拟图文顺序与账号不匹配中止，未核实登录后的实际平台行为。其余 AC 本轮未逐项复核（not verified），不更改历史结论。

## 检查与证据

- 在仓库根目录执行 `pnpm build` 成功（Vite 分包警告），`pnpm test` 17 文件 63 项通过，`pnpm lint` 无错误，保留 navigation.ts 与 OverviewTrendChart.tsx 两项既有警告。
- Apple Silicon 独立内核 159.0.8154.113 v120，下载后在安装目录执行 `echo 'c32a324c186e2a45b2d44003f85758a59a424e1dad3a0f2258c2a342a2fde420  kernel.tar.gz' | shasum -a 256 -c -` 返回 OK。安装步骤见 [脚本](../../scripts/install-moltskin.sh)。根目录 `sh scripts/install-moltskin.sh` 已验证保留已安装版本分支。
- 以下命令在 `src-tauri` 下执行。首次 `cargo test --lib` 发现旧工具计数仍要求 8 项，移除两项扩展工具后修正为 6 项。首次 `cargo test` 的 m8_browser_bridge 和小红书实页加载遇到 CDP 读取超时。为页面导航和启用设置 20 秒等待后重跑 `cargo test`，125 通过、0 失败、2 忽略。
- `cargo test --lib -- --ignored` 两项通过。真实 Moltskin 进程、本地空白页模拟控件、超过 64 KiB 的 CDP 请求、两份模拟文件顺序、正文话题、错误账号中止、未触发提交。未测试平台实际接收图片。
- `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib live_isolated_chrome_can_load_a_creator_center` 1 项通过。旧测试名沿用 chrome，实际启动 Moltskin 临时配置，验证小红书 HTTPS 地址、标题与可识别正文。未启用十平台实页验证。
- 未登录、未提交、未手工验证绑定弹窗、编辑器、封面及归档。旧扩展队列未迁移，不自动认定历史任务成功。多账号并发、其他操作系统和分发包未验证。
