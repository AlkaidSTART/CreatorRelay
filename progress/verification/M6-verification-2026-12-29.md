# M6 小红书图文模拟验证 · 2026-12-29

发布中心图文预览、人工确认和结果归档。见 `src/views/publishing/`、`src-tauri/src/operations/`。 本次结果 partial，未验收。起始 HEAD 为 0db4b72，排除已有导航改动后按 3a74d2c 对照。验证时 HEAD 为 b157e21，含工作区后续扩展修订。并行发生的 Select、MCP、插件及扩展测试文件拆分不计入本批。

## 检查和结果

在仓库根目录运行，Rust 命令在 src-tauri 目录运行。

| 命令 | 结果 |
| --- | --- |
| `pnpm test:extension` | 9 通过。初次模拟环境缺少 InputEvent，补齐后通过。 |
| `pnpm test` | 15 个文件、57 项通过 |
| `pnpm build` | 类型检查与 Vite 构建通过，存在大于 500 kB 的分块警告 |
| `cargo test --lib compose_order` | 1 通过。加入实际预览后曾因测试稿缺封面被拒绝，指定首图为封面后通过。 |
| `cargo test --lib --test m6_operations --test m8_ecosystem` | 96 + 5 + 10 通过，3 个依赖浏览器的用例默认忽略 |
| `git diff --check 3a74d2c -- browser-extension src/views/publishing src-tauri/src/extension_bridge/jobs* src-tauri/src/operations` | 无输出 |

## AC 快照与边界

- M6-AC-03/04/05 涉及的预览、人工发布及不确定结果处理为 partial。其余 AC 本轮未逐项复核，not verified。
- [模拟页面测试](../../browser-extension/compose.test.cjs) 在 Node VM 中执行扩展后台和内容脚本。两张 PNG、标题、富文本、话题去重与匹配、模拟本人点击和成功链接均已断言。账号不符、已有稿件、上传报错停止。无真实网络上传。
- [后端测试](../../src-tauri/src/extension_bridge/jobs/tests.rs) 使用临时工作区、SQLite 和模拟事件。覆盖平台稿、预览确认、两张素材按序读取、越界拒绝、重复请求、成功归档、审核中、未知、缺少本人点击及重复回执。首轮两组测试独立运行。后续联调见下文。
- 按用户要求未登录、上传或发布。真实控件、图片到账顺序、话题实体、跨页回执及审核后状态未验证。匹配不到候选时仅写入话题文本。成功提示无唯一 ID 时不生成作品链接。M2 前置条件仍未解除。


## 追加验证 · 2026-12-29 真实浏览器与本地模拟页

基线 6d499fb，复测时 HEAD d39b28e 加工作区中的联调脚本修订。仅计入扩展测试、模拟页及说明。排除同期 DateTimePicker、SOP 和忽略规则等修改。未创建验收报告。

在 src-tauri 目录执行。BRIDGE_BROWSER 指向 Edge，独立表单测试使用系统 Chrome。

| 命令 | 结果 |
| --- | --- |
| `BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib -- --ignored --test-threads=1 --nocapture` | 增加新用例前执行。原 3 项通过，46.17 秒。隔离 Chrome 文件和表单操作、扩展重启与工作区隔离、重复标签页拒绝和丢 ACK 重发均通过。模拟断线出现连接重置日志。 |
| `cargo test --lib compose_order` | 共用平台稿与图片测试数据后 1 项通过。 |
| `BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib local_xhs_browser -- --ignored --nocapture` | 最终 1 通过，19.45 秒。初次测试拦截扩展资源、后台页解析失败、标签页出现时序及异步等待过早结束。修正测试环境并显式轮询 ACK 后通过。 |
| `BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib -- --include-ignored --test-threads=3` | 100 通过，0 失败，0 忽略，32.57 秒，含上述 4 个浏览器测试。真实站点探测由环境变量控制，未启用。 |

[旧测试](../../src-tauri/src/extension_bridge/tests.rs) 的临时副本插桩已匹配图片拉取后的发送语句。[新用例](../../src-tauri/src/extension_bridge/jobs/tests.rs) 使用真实 Rust 服务、WebSocket、内存 SQLite 和临时扩展副本，仅替换桥接端口。[本地 HTTPS 页面](../../src-tauri/tests/xhs_local.mjs) 在隔离 Edge 内映射至回环地址，禁止外部域名解析，临时证书仅在测试进程生效。

- pass · 配对、测试页、模拟账号 12345 识别绑定、生成平台稿、预览确认和传图。编辑页 1 次，上传事件 1 次，解码宽度依次 1、2，标题“模拟图文”，正文“测试正文 #旅行”，话题候选选中。确认前点击 0 次，未收到任务回执。
- pass · 模拟按钮仅触发本地 DOM 变化。确认点击 1 次，账号页累计 4 次，扩展收到 ACK。数据库任务 Success，作品 ID `1234567890abcdef12345678` 及对应链接匹配，浏览器来源作品仅 1 条。
- M6-AC-03/04/05 本批本地路径通过，整体仍 partial。未操作 Tauri 窗口，未登录真实账号，未向平台上传或发布，真实平台兼容性及审核后状态 not verified。

## 图文进度与超时处理

2026-12-29，核对时 HEAD 为 266d5e1，工作区增量，排除无关 .github 图片。M6 partial，未验收。

- `node --test browser-extension/*.test.cjs` 首次 8 通过、1 项错误文案断言失败，补充账号不匹配提示并增加进度断言后 9 通过。
- `cd src-tauri && cargo test extension_bridge` 最终 12 通过，3 忽略。覆盖旧客户端拦截、请求进度、过期核对、重复请求。
- `pnpm exec vitest run src/views/publishing src/features/creator-center` 无匹配测试，退出 1。改跑 `pnpm exec vitest run`，17 文件 63 通过。无专门的发布中心渲染测试。
- `pnpm build` 通过，有动态和静态导入并存的警告。`git diff --check` 通过。
- `cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib local_xhs_browser -- --ignored --nocapture` 1 通过，20.14 秒。隔离模拟页两张图片顺序、文案、模拟回执通过。
- `sqlite3 -readonly ~/Library/Application\ Support/com.allure.creatorrelay/creatorrelay.sqlite3 "select datetime(created,'unixepoch','localtime'),outcome from bridge_jobs"` 21:03:38 请求先为 waiting，后为 failed。Chrome 详情初见 0.1.0，随后为 0.2.0，发布页停在上传图片、草稿箱 0。重新加载后确认 0.2.1，刷新创作者首页。`sqlite3 -readonly ~/Library/Application\ Support/com.allure.creatorrelay/creatorrelay.sqlite3 "select capable,unixepoch()-seen from bridge_runtime join bridge_pair using(device)"` 返回 1|2。
- AC 快照：模拟图文流程 pass，真实连接与能力声明 pass，双端实际进度显示 partial，真实上传与发布回执 not verified。原失败原因无法追溯，未重传或提交。

## 小红书图文任务指引

2026-12-29，基线 HEAD `6cfa642`，变更为未提交工作区中的发布中心列表、页面、model 和 uploadGuide.test.ts。只读观察到同名图文任务分别具有默认人工操作提示和“账号已变化”提示，后者有两次失败记录。未操作平台或更改任务。

| 范围 | 结果 | 依据 |
| --- | --- | --- |
| 任务状态与下一步提示 | partial | uploadGuide.test.ts 覆盖待上传、账号变化、扩展进度、离线、超时和结果核对。桌面端视觉检查未执行 |
| 真实上传、本人提交及回传 | not verified | 未向平台发送内容 |
| 其他 M6 条件 | not verified | 本轮未复验，M2 前置阻塞保留 |

- `pnpm test` 通过，18 个文件、69 项测试，Node 提示 localStorage 不可用。
- `pnpm build` 通过，存在分包大小与动态导入警告。
- `git diff --check` 通过。

## 开发版图文上传前检查

- `lsof -nP -iTCP:47631 -sTCP:LISTEN` 和 `ps -axo pid,comm | grep -i creatorrelay` 确认监听进程是开发版 83238。窗口工具定位到安装版，仅查看后退出，未在该窗口发起上传。
- `sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select i.uid=a.uid,i.confirmed,unixepoch()-i.seen from bridge_identity i,platform_accounts a where a.id like '%ce6327';select substr(device,-5),verified is not null from bridge_probe;select substr(device,-5),unixepoch()-seen from bridge_pair;"` 返回 UID 相同、未确认，当前设备尾号 10d8f 在线，测试页验证仅见旧设备。
- `sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" "select count(*) from bridge_binding; select i.uid=j.uid,i.confirmed from bridge_identity i,bridge_jobs j where operation='compose';"` 绑定数 0，两条旧请求 UID 均与当前识别一致。上传前置检查 blocked，实际上传 not verified。历史错误位于 worker.js 图片接收后的二次身份检查，缺失 UID 和 UID 不符共用错误提示，无法据此确认切号。未提交发布。
