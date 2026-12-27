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

## 追加复测 · P1 / P2 双标签页和进程重启

初始基线 bea9397，期间 HEAD 更新为 ab443eb8a530aedb89a902e348cc16d1671aafc7（含首版重启测试），最终测试对象为其上的工作树。macOS 27.3.1 arm64，扩展与桌面端 0.1.0。使用临时扩展副本、独立配置、随机回环端口及内存 SQLite。

在仓库根目录运行以下命令。Chrome for Testing 159.0.8154.112 为临时下载，复测时替换解压路径。

```sh
cd src-tauri && BRIDGE_BROWSER="/var/folders/c0/wc483xtx6f55nb0tmbv9xs7m0000gn/T/tmp.cgnZPhNVex/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" cargo test --lib extension_bridge -- --include-ignored
cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge -- --include-ignored
pnpm test:extension
rustfmt --check --edition 2024 src-tauri/src/extension_bridge.rs
git diff --check
```

Chrome for Testing 7 通过（15.89 秒），Edge 159.0.4402.72 为 6 通过、1 失败（47.36 秒）。两组各含相同的 5 项单元测试。扩展测试 5 通过，格式与差异检查通过。

| 场景 | Chrome for Testing | Edge | 可复现证据 |
| --- | --- | --- | --- |
| P1 双标签页 | pass | pass | browser_roundtrip 复制相同 URL 和标记，第二页先发送，返回 false 且队列无对应事件，随后目标页成功。 |
| P2 丢 ACK 和连接恢复 | pass | pass | 目标页首次落库后断线，重连补交。共两次 ACK 尝试，后续轮询无事件。 |
| P2 完整重启及静默重连 | pass | fail | browser_restart 在首次提交后丢 ACK，退出浏览器，切换工作区并清空在线时间，复用配置启动空白页。Chrome 自动重连。Edge 只有 1 次连接和 1 次 ACK 尝试。 |
| P2 跨工作区暂停、切回补交 | pass | not verified | Chrome 在第二工作区收到 paused，无验证记录，切回后原 verified 时间不变，第二次 ACK 后观察到空轮询。Edge 未到达暂停步骤。 |

单独排查命令为 `cd src-tauri && BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge::tests::browser_restart -- --ignored --nocapture`。优雅退出和规范化扩展路径后仍失败。检查该次临时配置 Default/Secure Preferences，扩展条目在重启后出现 disable_reasons=[16777216]。仅记录观察值，未确定停用原因，未改写浏览器设置。

日常配置重启、真实桌面 UI 切换工作区、长时间后台休眠、未配对和撤销的跨浏览器手测仍未验证。P1、P2 维持 partial，M8 验收状态不变。
