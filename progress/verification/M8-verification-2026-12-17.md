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

## 第三批 · 其余九个平台

基线 `7e4aa27`，实现 HEAD `d2283be`。通过 `git show --stat -1` 核对 17 个文件，不计前两批变更。以下 Rust 命令在 src-tauri 下执行，前端命令从仓库根目录执行。

- `cargo fmt && cargo test --lib --test m8_browser_bridge --test m7_mcp --test m8_ecosystem --test browser_fixture` 111 通过，隔离 Chrome 用例默认忽略。
- `pnpm typecheck && pnpm test` 类型检查通过，12 个文件 48 项通过。
- `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --test m8_browser_bridge live_creator_browser_opens_all_ten_platform_urls_through_mcp -- --nocapture` 首轮 YouTube 跳转未获准域名，旧用例只记录错误。改为断言失败列表为空并对 Google 登录只返回状态，复跑两次均 10/10。macOS 临时隔离 Chrome，无真实账号登录。末轮抖音、快手、掘金、CSDN 返回页面可见，小红书、知乎、公众号、B 站、微博、YouTube 提示登录。CSDN 另一次返回登录提示，页面可见不证明账号已登录。
- `cargo fmt --check && cargo test --lib isolated_chrome_fixture -- --ignored && cargo test` 格式与隔离 Chrome 表单测试通过，全量测试在 M6 失败。再执行 `cargo test --no-fail-fast`，124 通过、1 失败、1 默认忽略。失败位于 tests/m6_operations.rs:741，周趋势要求至少两个点。固定 11 月 17、23、24 日样本在 12 月 17 日的滚动 30 天范围内仅余同一周。用 `git diff 7e4aa27 -- ../tests/m6_operations.rs operations/analytics.rs` 确认两个文件均无变动。该项需单独修正测试时钟或样本。
- `git diff --check` 通过。

| 范围 | 结果 | 证据 |
|---|---|---|
| 十个平台概览与作品工具发现、授权 | pass | browser_actions_and_all_platform_reads_require_confirmation |
| 迁移及保留自定义链接 | pass | v10_adds_missing_centers_without_replacing_custom_urls |
| 页面指标和链接规则 | pass（样例） | all_platforms_extract_only_scoped_metrics_and_links、ambiguous_or_missing_values_stay_unknown |
| 真实平台导航 | pass | 上述隔离 Chrome 复跑 |
| 登录后数据、上传、发布及回读 | not verified | 未登录、未上传、未提交，M6 仍阻塞，未重新验收 |

## 第四批 · 按平台隔离 MCP 模块

基线 `168aca4`，实现 HEAD `5be98a4`。从仓库根目录执行 `git diff --stat 168aca4 5be98a4` 核对 38 个文件，范围为平台模块与目录文档。以下命令在 src-tauri 执行。

- 重构前执行 `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | target/debug/creatorrelay --mcp-test-server > /tmp/cr-before-layout.json`，返回 130 个工具。
- `cargo fmt && cargo test --lib --test m8_browser_bridge --test m7_mcp --test m8_ecosystem --test browser_fixture` 首次编译发现迁移后的 B 站测试缺少 json 宏及微信字段赋值警告，修复后通过。补充跨平台拒绝测试并执行 `cargo fmt --check` 与同一组测试，85 + 5 + 8 + 10 + 3 共 111 通过，1 项默认忽略。
- `cargo test --lib isolated_chrome_fixture -- --ignored` 单独运行上述隔离 Chrome 本地表单测试，1 通过。
- `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | target/debug/creatorrelay --mcp-test-server > /tmp/cr-after-layout.json` 和 `cmp /tmp/cr-before-layout.json /tmp/cr-after-layout.json` 返回 0，工具目录逐字节相同。
- `git diff --check 168aca4` 通过。

| 本批范围 | 结果 | 证据 |
|---|---|---|
| 模块隔离、跨平台来源和链接拒绝 | pass | all_platforms_extract_only_scoped_metrics_and_links 覆盖十个平台及每个平台的其余九个解析器 |
| 工具目录兼容、确认与发布路由 | pass | tools/list 比较、browser_actions_and_all_platform_reads_require_confirmation、bilibili_stage_routes_and_draft_guard |
| 平台登录与真实发布、全量 M6 回归 | not verified | 本轮仅重构代码目录，未重跑外部平台操作和 M6。上一批周趋势失败仍待处理。 |
