# M1 创作模块导航专项验证 · 2027-01-01

基线与 HEAD 均为 61711eb，验证对象为工作区改动。本次仅回归导航，未复验 M1 全部 AC。

| 检查项 | 结果 | 证据 |
| --- | --- | --- |
| 创作模块仅有两个并列入口 | pass | Chrome 演示环境断言链接数为 2，截图核对名称 |
| 创作流程默认平台账号，右侧纵向五项，父子同时高亮 | pass | 逐项点击并断言地址及选中状态 |
| 离开后收起，旧链接兼容 | pass | 切换运营总览与 AI 工作台，检查子导航移除。旧 /studio/classic?q=1 跳转保留参数 |
| 原生窗口交互 | not verified | 未在 macOS WebView 内手测 |

- `pnpm typecheck` 通过。
- `pnpm lint` 通过，navigation.ts 与 OverviewTrendChart.tsx 各一条警告。
- `pnpm test` 20 个文件，71 项通过。
- `pnpm exec vite --port 5278 --host 127.0.0.1` 后执行 `node /tmp/navtest.cjs`，临时 Playwright 脚本 PASS。复现时从 /#/workbench 进入创作流程，按上表操作，1360×850 检查布局，收起主栏后在 900×740 截图。未操作真实账号。
- `pnpm tauri build --debug --bundles app` 通过，生成 creatorrelay.app。

## 同日追加 · 悬浮菜单替换固定列

本轮以点击打开菜单、选中后跳转为准，替代上轮点击即进入平台账号的行为。沿用上述 Vite 服务，运行 `node /tmp/float.cjs` 临时 Playwright 脚本，结果 PASS。

| 检查项 | 结果 | 复现及证据 |
| --- | --- | --- |
| 悬浮层不占布局宽度 | pass | 从工作台点击创作流程，逐项打开五页，打开前、展开和选中后比较 .cr-stage 边界。1360×740 展开侧栏 x=236 宽 1112，900×740 收起侧栏 x=72 宽 816，均无变化 |
| 关闭与选中 | pass | 逐项选择后菜单关闭、父级高亮，Esc 与点击外部均关闭 |
| 原生窗口 | not verified | 未在 WebView 内手测 |

重新运行 `pnpm typecheck`、`pnpm test`（71 项）、`pnpm tauri build --debug --bundles app`、`git diff --check` 均通过。`pnpm lint` 仍有上述两条警告。
