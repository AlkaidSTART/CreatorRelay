# M7 · 2027-01-01 验证记录

## 账号绑定与环境检查

基线和 HEAD 为 03e7e98 加本轮工作树。用 `git diff --stat` 核对，排除上一轮已提交的存储测试。M7-AC-03、06 partial，已核对授权参数变化拦截。M7-AC-07 真实多目标操作 not verified。其余 AC 本轮 not verified。未新增验收报告。

- 根目录 `pnpm build` 成功，保留分包告警。`pnpm test` 17 文件 63 通过。`pnpm lint` 0 错误，navigation.ts 和 OverviewTrendChart.tsx 各一条原有告警。
- src-tauri 下 `cargo test --lib` 首轮 86 通过、4 忽略。`cargo test --lib browser_bridge:: -- --include-ignored` 并行启动有一次端口等待超时。改用 `CREATORRELAY_LIVE_BROWSER_TEST=1 cargo test --lib browser_bridge:: -- --include-ignored --test-threads=1 --nocapture`，8 通过。实际打开小红书登录页，临时双账号同源 Cookie、本地存储和缓存隔离通过。出口请求用回环服务模拟，得到测试地址 192.0.2.1。
- src-tauri 下 `cargo test --no-fail-fast` 首轮 4 项旧请求缺账号，补充测试账号后复跑 126 通过、5 忽略。新增换号断言时漏写 context_scope，补齐后 `cargo test --test m8_browser_bridge` 5 通过。缺账号、错平台不发令牌，同平台换号被 AUTHORIZATION_PAYLOAD_CHANGED 拦截。十平台联网测试没有开启环境开关，不计为实测。
- macOS 仅只读核对本地账号数量，`sqlite3 -readonly "$HOME/Library/Application Support/com.allure.creatorrelay/creatorrelay.sqlite3" 'select platform_id,enabled,uid!="" ,count(*) from platform_accounts group by 1,2,3'` 返回一个启用且已绑定的小红书账号。未操作真实账号、上传或发布。未实测新版面板、真实双账号、外部 IP 服务或独立出口。页面 UID 核对仅覆盖可识别的小红书创作页。未配置独立代理。
- 根目录 `pnpm tauri build --debug --bundles app` 成功，生成 src-tauri/target/debug/bundle/macos/creatorrelay.app（55.56 MiB）。`git diff --check` 通过。

## 工作台分步发布

2027-01-01，macOS。基线 37817aa，期间 HEAD 3444434 已包含部分工作台实现。排除前一批 M3 启动优化、输入队列及 M3 文档。核对范围为 src/routes、src/views/workbench、src-tauri/src/commands/ai.rs 和 BrowserWorkspace.tsx 的工作台浏览器覆盖层。

- 根目录 `pnpm test` 20 文件 71 通过，覆盖导航、模型响应解析、四类内容字段映射、失败状态与跨账号作品隔离。src-tauri 下 `cargo test --lib` 88 通过，7 忽略。
- `pnpm lint` 通过，navigation.ts、OverviewTrendChart.tsx 两处既有警告。开发中修复 JSX 多余括号和断言消息缺失。`pnpm tauri build --debug --bundles app` 类型检查与构建成功，creatorrelay.app 55.86 MiB，存在动态导入拆包警告。`git diff --check 37817aa` 通过。
- `pnpm exec vite --port 5278 --host 127.0.0.1` 后运行临时 Playwright 脚本 `node /tmp/desk-check.cjs`、`node /tmp/desk-flow.cjs`、`node /tmp/desk-mock.cjs` 均通过。演示复现步骤为打开 /#/workbench，选择掘金技术主号与纯文章，输入指令后生成，刷新确认标题保留，创建任务、进入预览、返回并刷新，新建流程后在历史记录切回原任务。初始隐藏下游内容，恢复后显示待确认。测试注入发布成功、同账号同作品回执和指标，进度切到内容中心、数据分析和演示复盘。模拟桌面命令返回带 publish 字段的 JSON，确认只调用 ai_generate、create_content_package、list_content_packages、save_content_package，图文文案写入 summary。临时脚本未入库。
- M7-AC-04、05、06、09 partial。工作台调用现有模型和业务接口，上传与公开发布仍走已有确认。每个流程一个账号，历史存于当前设备的工作区专属 localStorage，未验证大容量、真实供应商、真实浏览器覆盖层和外部发布回读。M7-AC-01～03、07～08、10～12 本轮 not verified。未新增验收报告。

## 工作台视觉调整

2027-01-01，macOS。基线 3444434 加当时已存在的工作台修改，期间 HEAD 3469d4f。本批仅涉及 src/views/workbench/index.tsx、Landscape.tsx、desk.css，排除原有工作台逻辑、路由和命令改动。

- 根目录 `pnpm exec vite --port 5278 --host 127.0.0.1`，临时 Playwright 脚本 `node /tmp/desk-flow.cjs`、`node /tmp/desk-check.cjs`、`node /tmp/atelier.cjs` 通过。浏览器演示页 /#/workbench 选择掘金、纯文章后生成，刷新并创建任务，预览返回、新建和历史恢复正常。模拟回执和指标后能切换至复盘。检查浅色首屏和深色输入态。在 1280×740、970×710、825×690、1440×900 下，调整后空白工作台 scrollHeight 和 clientHeight 分别相等，宽度亦相等。
- `pnpm test` 20 文件 71 通过。`pnpm lint` 通过，保留导航和趋势图两条原有警告。`pnpm tauri build --debug --bundles app` 成功，55.88 MiB。`git diff --check 3444434` 通过。
- M7-AC-04 partial，验证界面步骤和历史。M7 其余 AC 本批 not verified。未调用真实模型或外部发布，未在桌面 WebKit 人工复核。未新增验收报告。

## 通用选择控件

2027-01-01，基线 3469d4f 加已有工作台样式、文档修改，HEAD 98d1a88。仅核对 Select、Checkbox 与相关调用点，排除前一批布局更改。

- `rg -n '<Checkbox' src/views | wc -l` 共 16 处。业务页面不再直接使用原生 select 或 checkbox。
- `pnpm exec vite --port 5278 --host 127.0.0.1` 和 `node /tmp/controls.cjs` 通过。Chrome 演示环境打开工作台，选账号、清空、重选，选择纯文章生成主稿，再新建并从历史恢复。AI 模型配置添加供应商弹窗的默认模型勾选框 appearance 为 none，点击标签和空格切换通过。临时脚本未入库。
- `pnpm test` 20 文件 71 通过，`pnpm lint` 无错误，保留导航和趋势图两条既有警告。`pnpm tauri build --debug --bundles app` 成功，55.88 MiB。
- M7-AC-04 partial，仅验证工作台菜单与历史切换。其余 AC 未复验，未逐页人工测试全部勾选框或桌面 WebKit。无新增验收报告。
