# M8 浏览器与平台 MCP 分层验证 · 2026-12-17

基线和当前 HEAD 均为 `7b92e2e`，变更在工作区。开始时 `git status --short` 为空。仅验证本次分层，未重新验收里程碑。

## 检查记录

以下命令在 src-tauri 运行。

- `cargo fmt && cargo test --lib --test m8_browser_bridge --test m7_mcp` 初次拆分后通过 81 + 4 + 8 项。
- `cargo fmt && cargo fmt --check && cargo test --lib --test m8_browser_bridge --test m7_mcp --test m8_ecosystem --test browser_fixture` 泛型字段数组序列化首次编译出现 E0277。改为序列化切片后原命令通过，lib 81、browser_fixture 3、m7_mcp 8、m8_browser_bridge 4、m8_ecosystem 10，共 106 项，0 失败。
- `node --test tests/fill_fields.test.mjs` 模拟 DOM 通过 1 项，覆盖字段匹配、多行回退、禁用和重复控件、缺失字段与事件。
- `git diff --check` 通过。

## 本批 AC 快照

|范围|结果|证据|
|---|---|---|
|工具发现、分层路由与授权|pass|browser_and_platform_tools_have_disjoint_routes、browser_fixture、m8_browser_bridge|
|暂存、填表与提交|partial|模拟 DOM 和提交前确认测试通过，未实测平台上传、提交及回读|
|真实平台和其他 M8 AC 复验|not verified|未开启 CREATORRELAY_LIVE_BROWSER_TEST，无新增人工证据|

M6 前置阻塞仍存在。后续在授权测试账号上验证暂存、确认和结果回读。此记录不授权验收。

## 第二批 · 通用操作与 B 站

本批对照 `bb42d24`（当前 HEAD，已包含上一批分层），变更位于工作区。命令从 src-tauri 执行。

- `cargo fmt && cargo test --lib isolated_chrome_fixture -- --ignored` 通过 1 项。随后执行 `cargo fmt && cargo fmt --check && cargo test --lib isolated_chrome_fixture -- --ignored`，增加链接提取检查后仍通过。macOS 隔离 Chrome 临时配置、about:blank 本地表单，验证文件名、正文、等待、滚动、JPEG 和链接去查询参数。无外部上传。
- `cargo test --lib --test m8_browser_bridge --test m7_mcp --test m8_ecosystem --test browser_fixture` 首轮 109 通过，1 项隔离 Chrome 用例默认忽略，已单独运行。
- `cargo fmt && cargo fmt --check && cargo test --lib --test m8_browser_bridge --test m7_mcp --test m8_ecosystem --test browser_fixture && node --test tests/fill_fields.test.mjs && git diff --check` 增加草稿保护后通过。Rust 84 + 5 + 8 + 10 + 3 共 110 通过，1 项默认忽略，Node 1 通过。

| 范围 | 结果 | 证据 |
|---|---|---|
| 浏览器操作与确认 | pass | isolated_chrome_fixture、browser_actions_and_live_bilibili_reads_require_confirmation |
| B 站读取与发布 | partial | visible_metrics_preserve_unknowns、works_filter_duplicates_and_foreign_links、bilibili_stage_routes_and_draft_guard。真实登录、投稿页控件、上传、提交及回读未验证 |
| 其他平台及完整验收 | not verified | 未启用真实平台导航测试，未进行人工平台操作，M6 仍阻塞 |
