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
