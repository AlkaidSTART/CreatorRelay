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

## 追加 · 悬停菜单及页面懒加载

基线 1883210，工作区验证。悬停替代点击展开。

| 检查项 | 结果 | 证据 |
| --- | --- | --- |
| 无点击展开与自动关闭 | pass | 工作台聚焦测试输入框，悬停创作流程后焦点仍为 probe。鼠标进入末项停留 300 ms 仍展开，移出后关闭。Enter 和 Esc 可用 |
| 选中与布局 | pass | 1360 和 900 宽度分别展开和折叠侧栏，依次选择五项，地址及父级高亮正确，内容宽度分别保持 1112 和 816 |
| 按需加载 | pass | 工作台初始请求没有 analytics 页面与 BrowserWorkspace，访问对应页面后出现模块请求。前后两次 Vite 构建的 index JS 分别为 1757.31 和 633.48 kB，非首屏总量或启动耗时 |
| 原生启动时间和真实账号联动 | not verified | 未在原生窗口计时或操作账号 |

- `pnpm exec vite --port 5278 --host 127.0.0.1` 和 `node /tmp/hover.cjs` 临时 Playwright 脚本 PASS，手动复现路径见表。
- `pnpm typecheck`、`pnpm test`（20 文件 71 项）、`git diff --check` 通过。`pnpm lint` 仍有上述两条警告。
- `pnpm tauri build --debug --bundles app` 成功，仍有大于 500 kB 的分块和 platformStore、operationsStore 混用静态动态导入警告。
