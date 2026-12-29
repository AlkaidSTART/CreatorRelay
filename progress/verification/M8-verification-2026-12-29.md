# M8 小红书图文模拟验证 · 2026-12-29

小红书图文辅助发布。见 `browser-extension/compose.js`、`worker.js` 和 `src-tauri/src/extension_bridge/jobs.rs`。 本次结果 partial，未验收。起始 HEAD 为 0db4b72，排除已有导航改动后按 3a74d2c 对照。验证时 HEAD 为 b157e21，含工作区后续扩展修订。并行发生的 Select、MCP、插件及扩展测试文件拆分不计入本批。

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

- M8-AC-07/09 涉及的人工提交和图文形态为 partial。其余 AC 本轮未逐项复核，not verified。
- [模拟页面测试](../../browser-extension/compose.test.cjs) 在 Node VM 中执行扩展后台和内容脚本。两张 PNG、标题、富文本、话题去重与匹配、模拟本人点击和成功链接均已断言。账号不符、已有稿件、上传报错停止。无真实网络上传。
- [后端测试](../../src-tauri/src/extension_bridge/jobs/tests.rs) 使用临时工作区、SQLite 和模拟事件。覆盖平台稿、预览确认、两张素材按序读取、越界拒绝、重复请求、成功归档、审核中、未知、缺少本人点击及重复回执。两组测试独立运行，未进行真实浏览器与桌面端联调。
- 按用户要求未登录、上传或发布。真实控件、图片到账顺序、话题实体、跨页回执及审核后状态未验证。匹配不到候选时仅写入话题文本。成功提示无唯一 ID 时不生成作品链接。M6 前置条件仍未解除。
