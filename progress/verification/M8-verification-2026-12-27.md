# 2026-12-27 日常浏览器桥接 P2 / P3 验证

基线 bea9397a5dd56249f8ae2fe3da8fe2aac55a3c61，目标为其上的未提交工作树。macOS 27.3.1，Edge 159.0.4402.72，扩展及桌面端均为 0.1.0。独立计划，本轮 M8-AC-01 至 09 均未重验，M6 依赖未解除。

| 检查（仓库根目录） | 结果 |
| --- | --- |
| `pnpm test:extension` | 5 通过。4 项解析回归，1 项模拟 worker 握手、工作区暂停、旧配对隔离、恢复投递与 ACK 清队。 |
| `cd src-tauri && cargo test extension_bridge` | 5 通过，1 项隔离浏览器测试默认忽略。 |
| `cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test extension_bridge::tests::browser_roundtrip -- --ignored` | 1 通过。临时配置配对，测试页入队，数据库提交后丢首个 ACK，断线重连，同一事件补交，最终 verified 有值，至少两次连接和两次 ACK 尝试。 |
| `node --check browser-extension/popup.js && git diff --check` | 通过。 |

| 场景 | 状态 | 证据与缺口 |
| --- | --- | --- |
| P1 目标页 | partial | Edge 单页往返通过，双标签、撤销和关闭未实测。 |
| P2 工作区与重放 | partial | identity_pause_replay_order_and_expiry 在内存 SQLite 切到另一工作区后无候选，切回保存 A，再确认 B，重放 A 得 ACK，迟到的另一旧事件被拒，B 仍已确认。完整浏览器重启、静默恢复、真实工作区切换未验证。 |
| P3 身份确认 | partial | 过期确认返回错误且数据库仍未确认。来源、切号清除确认和绑定审计有 Rust 回归。未操作真实账号，未手测切号、退出、不可读、绑定或弹窗文案。 |

本次采用桌面端已有的五分钟确认窗口，以观察时间计算。收据尚无清理策略。隔离 Edge 验证的是测试页，未验证真实身份事件。未新增验收报告。
