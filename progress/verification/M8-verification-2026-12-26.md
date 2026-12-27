# M8 浏览器桥接重连验证 · 2026-12-26

本记录覆盖浏览器桥接 P1–P3 的当前工作区变更和桌面端重启手测，不是 M8 验收报告。基线与 HEAD 均为 `a5592d668a0b674bed1c508fe490304102b0f8ac`；实现与文档改动在未提交工作区。开始本轮检查时，身份解析、Rust 桥接、扩展测试和 README 已有未提交改动；本轮新增 M8 阶段摘要和本验证记录，并更新浏览器桥接进度文档。

## 变更范围

| 文件 | 变更内容 |
|---|---|
| `browser-extension/identity.js` | 清理零宽字符，过滤分行及合并行中的指标文本 |
| `browser-extension/identity.test.cjs` | 新增四个身份解析回归用例 |
| `package.json` | 新增 `test:extension` 命令 |
| `src-tauri/src/extension_bridge.rs` | 保留同 UID 的既有确认状态；扩展集成测试改为覆盖 ACK 丢失后的断线重连和补交 |
| `browser-extension/README.md` | 记录桌面端重启后的 Chrome 回连证据和剩余缺口 |
| `docs/browser-extension-bridge.md` | 合并重复的 P3 状态，更新 P2 手测结论并链接本记录 |
| `progress/M8-ecosystem-expansion.md` | 增加本批阶段任务总结和验证链接 |
| `progress/verification/M8-verification-2026-12-26.md` | 本记录 |

本批没有创建 M8 验收报告，也没有执行账号绑定。

## 自动化检查

| 命令 | 结果 |
|---|---|
| 仓库根目录：`pnpm test:extension` | 通过，4 项通过、0 失败 |
| `src-tauri/`：`cargo fmt -- --check && cargo test --lib extension_bridge::tests -- --nocapture` | 通过，4 项通过、0 失败、1 项默认忽略；忽略项需要隔离 Chromium |
| `src-tauri/`：`BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge::tests::browser_roundtrip -- --ignored` | 通过，1 项通过；覆盖首个 ACK 丢失、WebSocket 关闭、重连和事件补交 |
| 仓库根目录：`git diff --check` | 通过，无空白错误 |

### 完整浏览器进程重启实验（未纳入最终自动用例）

- `BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge::tests::browser_roundtrip -- --ignored --nocapture`：完整重启分支两次失败。首轮 ACK 丢失与补交成功；同一隔离 profile 经优雅关闭并重开后，等待扩展页加载确认，39 秒内仍未建立第三次连接。失败信息为 `initial_roundtrip=true, probe_sent=false, browser_reconnects=2, ack attempts=2`。一轮诊断通过扩展页读到 `secret=false,device=false`；另一个失败 profile 中存在该扩展的 LevelDB 文件，并找到这两个键名标记，但没有检查值。存储状态因此仍不确定，不能确认数据是否丢失。
- `BRIDGE_BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" cargo test --lib extension_bridge::tests::browser_roundtrip -- --ignored --nocapture`：失败。临时 headless 扩展首次连接未发生，31 秒后得到 `connected=false, browser reconnects=0, ack attempts=0`。此配置分支未保留。
- 这些探索没有证明日常浏览器配置必然失败，也没有通过；根因仍未定位。临时隔离 profile 已删除。最终保留的 `browser_roundtrip` 用例只覆盖 ACK 丢失后的当前浏览器运行时重连。

## 手动检查

- 环境：macOS、日常 Chrome 配置和已安装的 CreatorRelay。此轮未记录 Chrome、扩展或桌面端的版本号。
- 在 CreatorRelay 中执行 `⌘Q` 后，应用状态显示未运行。关闭并重新打开扩展弹窗后，连接文案为“暂时离线”。
- 重新启动 CreatorRelay，不重新配对。在桌面端点击“验证测试页”；Chrome 测试页显示已加入回传队列，CreatorRelay 随后显示“页面已验证”，最近验证时间更新为 `2026/12/26 18:44:45`。扩展弹窗最终显示“已连接”。
- 结果：桌面应用重启后，日常 Chrome 扩展重新连接并完成测试页回传，无需重新配对。此次测试通过桌面端验证按钮触发回传，不证明没有用户动作时的静默恢复。没有改动或绑定已识别的小红书账号记录。

## P1–P7 验证快照

| 阶段 | 结果 | 证据与缺口 |
|---|---|---|
| P1 双向通信 | partial | Chrome 单标签页测试页 happy path 已通过；未配对、撤销、浏览器关闭、双标签页和 Edge 日常配置仍未全部验证 |
| P2 故障恢复 | partial | Edge 隔离测试的 ACK 丢失与扩展重连通过；Chrome 桌面应用重启后回连手测通过。完整 Edge 进程重启隔离实验未观察到新连接，且存储探针与 profile 文件证据不一致（见上）；日常 Chrome 进程重启、静默后台恢复、工作区切换和多事件乱序仍未验证 |
| P3 小红书身份 | partial | 解析器四项回归测试和 Chrome 身份事件回传/桌面 ACK 已通过；切号、退出登录、身份不可读以及完整确认和绑定流程未验证 |
| P4 作品同步 | not implemented | 日常浏览器作品读取和分页恢复未接入 |
| P5 人工发布回传 | not implemented | 浏览器事件尚未绑定发布任务 |
| P6 MCP 接入 | partial | 现有 UI/MCP Core 授权基础存在；扩展与二者共用的浏览器业务操作未接入 |
| P7 平台扩展 | not verified | 当前只有小红书身份识别；其他平台、Edge 与 Safari 的桥接能力未验证 |

## 剩余风险与下一步

- P2 仍需先确认 Edge 隔离 profile 重启后的扩展存储状态，再解释扩展为何未重新连接；之后再验证日常 Chrome 完整进程退出/重启、无用户动作的后台恢复、工作区切换及多事件顺序。
- P3 仍需验证切号、退出、无法读取身份、重新确认和绑定的完整边界。
- 记录的回传成功只证明桌面端收到并确认测试事件，不代表平台账号数据写入或发布能力通过。
- 浏览器扩展仍保持开发版安全边界；本次没有访问平台页面以外的数据，也没有触发平台发布。
- 当前结果为 partial，未满足 P1–P7 全部验证要求；M8 仍未验收，验收报告未创建。
