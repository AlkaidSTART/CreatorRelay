# CreatorRelay Bridge 开发版

用于测试桌面端与日常浏览器之间的消息回传。支持扩展自带测试页，并在用户点击识别时读取小红书创作者中心可见账号信息。设备配对仅支持一个浏览器配置。配对密钥保存在本机 SQLite 与浏览器扩展本地存储中，请勿分享。正式分发前仍需处理系统凭据保管。

## 本机试用

1. 在项目根目录运行 `pnpm dev`，选择工作区，进入创作者中心。
2. 在 Chrome 的 `chrome://extensions` 或 Edge 的 `edge://extensions` 开启开发者模式，选择「加载已解压的扩展程序」，选中本目录（包含 manifest.json）。
3. 在桌面端「日常浏览器回传」生成配对码。三分钟内打开扩展弹窗，粘贴并点击「连接此浏览器」。如需更换浏览器，先在桌面端撤销配对。
4. 显示「已连接」后点击「验证测试页」。扩展新建测试标签页，核验来源、标签页与随机标记，再将结果存入队列。回到桌面端查看最近验证时间。
5. 在桌面端撤销配对可立即阻止后续请求。在线扩展收到撤销通知后清除配对凭据，弹窗显示「配对已撤销」。若撤销时浏览器已离线，旧连接无法再认证，弹窗可能显示「暂时离线」，可用新码重新配对。卸载扩展会移除浏览器中的本地队列。

## 排查

- 重启后若未自动连接，打开扩展弹窗即可唤醒后台进程，无需重新配对。仍显示离线时，确认桌面端运行中、端口 47631 没有被占用、扩展在正确配置中启用。使用原始 manifest 中的公钥，否则扩展来源不匹配。
- 60 秒内未完成会显示超时。测试页事件可在请求创建后 24 小时内首次提交。身份事件有效期为五分钟，过期需重新识别。切换工作区后，扩展会保留对应事件，切回后重试。未捕获的状态无法通过重发恢复。
- 普通「在系统浏览器打开」仍需人工核对。小红书身份识别只读取创作者页可见的账号标识，需桌面端接收并由用户确认后绑定。发布中心可以导出人工发布包；扩展的一键填稿仅写入匹配任务的标题和正文，需用户在扩展弹窗逐次确认，不上传素材、不提交。真实页面兼容性和发布回传仍待验证。

## 自动化复测

先在仓库根目录运行 `pnpm install --frozen-lockfile` 安装测试依赖，再在 src-tauri 目录运行以下命令。浏览器测试需要支持加载未打包扩展的可执行文件。测试创建临时配置与扩展副本，在副本内自动填写测试配对码；桌面端提交首个事件后丢弃 ACK 并关闭 WebSocket，扩展重连后从持久队列补发。两项浏览器用例默认忽略，需显式启用。测试使用内存数据库和临时端口，无需启动桌面应用。

```sh
cargo test --lib
BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge -- --include-ignored
BRIDGE_BROWSER="/path/to/Google Chrome for Testing" cargo test --lib extension_bridge -- --include-ignored
```

## 2026-12-27 隔离浏览器复测

- `browser_roundtrip` 检查未配对提示、在线撤销、新码重新配对。测试让另一标签页提交相同标记，确认被拒且未入队，再由目标页回传并模拟丢 ACK。Chrome for Testing 和 Edge 均通过。
- `browser_restart` 在丢 ACK 后结束浏览器，切换内存数据库工作区，复用临时配置启动新进程，等待暂停、切回补交及下一次空轮询。Chrome for Testing 和 Edge 159 隔离环境均通过。Edge 重启测试使用 playwright-core 在新建的临时配置中通过扩展管理页打开开发人员模式，启动参数与测试配置保持一致。请保留 Edge 可执行文件的原始名称供测试识别。可单独运行 `BRIDGE_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" cargo test --lib extension_bridge::tests::browser_roundtrip -- --ignored` 检查双标签页和断线恢复。
- [验证范围与环境](../progress/verification/M8-verification-2026-12-27.md)不包含日常配置的真实账号。

## 2026-12-26 原型验证

macOS arm64，本轮 Edge 隔离测试连续两次通过首个 ACK 丢失后的 WebSocket 自动重连与事件补交。测试覆盖过期码、失效请求、错配标记、跨工作区暂停、撤销、重复回执。前端执行 `pnpm build` 和 `pnpm test` 通过（48 项）；Rust 基础测试记录见本文件上方命令。

尝试让 Edge 通过新进程重开临时 profile、再打开扩展页时，测试没有观察到后续桥接连接，具体原因未查明；当日自动用例只覆盖当前浏览器运行时的断线重连。2026-12-26 在 Chrome 日常配置手动退出并重启 CreatorRelay 后，测试页回传成功，扩展状态恢复为“已连接”，无需重新配对。日常 Chrome 完整进程重启、无人操作的静默后台恢复、Windows、多标签并发和平台数据仍未验证。P1、P2 保持部分完成。
