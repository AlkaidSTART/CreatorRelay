<div align="center">
  <img src="./public/icon.svg" alt="CreatorRelay Logo" width="92" height="92" />
  <h1>CreatorRelay</h1>
  <p><strong>一份主稿，多个版本。每个账号发了哪一版，都有迹可循。</strong></p>
  <p>为多平台创作者打造的本地优先桌面工作台 · macOS &amp; Windows</p>
  <p>
    <a href="https://github.com/AlkaidSTART/CreatorRelay/releases"><img src="https://img.shields.io/github/v/release/AlkaidSTART/CreatorRelay?include_prereleases&style=flat-square&label=Release" alt="GitHub Release" /></a>
    <a href="https://github.com/AlkaidSTART/CreatorRelay/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/AlkaidSTART/CreatorRelay/release.yml?branch=main&style=flat-square&label=Build" alt="桌面构建" /></a>
    <img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Rust-2024-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust 2024" />
  </p>
  <p>
    <a href="https://github.com/AlkaidSTART/CreatorRelay/releases"><strong>下载安装包</strong></a> ·
    <a href="#第一次使用">第一次使用</a> ·
    <a href="#界面预览">界面预览</a> ·
    <a href="#平台能力">平台能力</a> ·
    <a href="#技术架构">技术架构</a> ·
    <a href="#本地开发">本地开发</a> ·
    <a href="#文档索引">文档索引</a>
  </p>
</div>

![内容工作室预览一篇带有引用、标题和列表的技术文章](./.github/images/article.png)

<p align="center"><sub>内容工作室 · Markdown 图文文章预览与创作发布引导条 · 当前界面实拍（Web 预览环境，使用示例稿件）</sub></p>

**发布前五分钟，你发现文章里的性能数据写错了。** 掘金版已经补了测试代码，知乎版重写了开头，公众号版换了封面。改完主稿，怎么找到还在用旧数据的版本，又保住每一处手改？

CreatorRelay 把主稿和素材保存在你的电脑上。每份平台稿都记得自己从哪一版主稿生成。主稿更新后，打开平台稿就能看到变更提示。你可以保留手改、逐处修正，也可以确认后重新生成。**改一份稿，不会连带改掉另外两份。**

![从本地主稿生成独立平台稿，按账号锁定任务快照，人工发布后核对结果](./.github/images/workflow.svg)

> [!IMPORTANT]
> 当前登记的 **10 个平台均为人工发布**。CreatorRelay 可以准备稿件、整理素材、跟踪任务，并在你确认后协助操作创作者页面。发布是否成功，需要回到平台核实。

## 第一次使用

[查看完整操作 SOP｜从一份主稿到多账号发布](./docs/CreatorRelay-SOP.md)

从 [GitHub Releases](https://github.com/AlkaidSTART/CreatorRelay/releases) 选择 macOS 通用版 `.dmg`（Apple Silicon / Intel）或 Windows 安装包 `.exe`，可用同一版本的 `SHA256SUMS.txt` 校验文件。也可以[从源码启动](#本地开发)。

工作台侧边栏已按 **1 平台账号 → 2 内容工作室 → 3 发布中心 → 4 内容中心 → 5 数据分析** 的执行顺序组织，并内置可随时跳过或恢复的 SOP 步骤引导条。

**先用一篇短文试试版本保护。** 前三步只操作本地稿件，无需对外发布。

1. **选择工作区。** 在「设置 → 常规与外观」中选一个本地文件夹，进入内容工作室，新建一篇图文文章，写入一段正文并插入图片。
2. **制作平台稿。** 生成一份平台稿，单独改写开头并保存。回到主稿，原来的开头仍在。
3. **模拟临时改稿。** 修改主稿中的一个数字并保存，再打开平台稿。看到来源变更提示后，保留平台稿并手动修正数字，检查改写过的开头是否还在。
4. **准备发布。** 添加目标账号，为选定版本创建任务。逐项核对账号、标题、正文、封面和媒体顺序，再用人工发布包到平台完成提交并回传结果。

> 如果任务创建后又改了稿，请重新核对任务快照。旧任务仍保留创建时的内容，需要发布新版时请为新版创建任务。

## 从素材到复盘

| 创作环节 | CreatorRelay 如何处理 |
| --- | --- |
| **视频** | 将主视频、封面、标题、标签和发布说明放在同一个内容包里，预览时可直接播放。 |
| **图文** | 拖动图片调整顺序，为每张图写说明，按发布顺序预览整组卡片。 |
| **图文文章 / 纯文章** | 用 Markdown 写正文，支持标题、引用、列表和代码块，实时切换编辑与预览。图文文章还可以引用包内素材。 |
| **多账号发布** | 按「内容版本 × 平台 × 账号」拆分任务，支持人工发布包、定时队列、暂停恢复及结果回传。结果不明时先人工核对，避免重复提交。 |
| **作品与指标** | 对已接入的数据按平台作品 ID 去重，保留指标原名、定义、单位和采集时间。复盘时可以区分不同平台对“播放”的定义。 |
| **主题与外观** | 支持 **纯白 / 纯黑** 背景主题，以及 **极简 / 宝蓝 / 翡翠 / 绯红** 四套点缀色图标主题，可从侧边栏左下角或设置页即时切换。 |

## 界面预览

以下截图均来自当前版本界面实拍（Web 预览环境，使用示例账号与演示数据；桌面端直接读写本地工作区文件夹与 SQLite 数据库）。

![发布中心按状态筛选并展示需要人工处理、定时发布、发布成功和发布失败等任务](./.github/images/publishing.png)

<p align="center"><sub>发布中心 · 人工发布、定时队列、发布成功与会话过期暂停状态</sub></p>

![数据分析页面按时间粒度和渠道维度展示多平台流量趋势折线图](./.github/images/analytics.png)

<p align="center"><sub>数据分析 · 多平台流量趋势对比（支持按日 / 周 / 月及近 7 / 30 / 90 天切换）</sub></p>

![纯黑主题下的运营总览页面，展示运营趋势图表、待处理与风险列表及快捷入口](./.github/images/dashboard-dark.png)

<p align="center"><sub>运营总览 · 纯黑（Pure Black）主题，聚合发布趋势、待处理风险与快捷入口</sub></p>

## 平台能力

![平台账号页面按技术社区、深度图文和视频平台分组展示账号、能力状态与授权状态](./.github/images/platforms.png)

<p align="center"><sub>平台账号 · 10 个已登记平台分组展示会话状态与可用能力（Web 预览环境，示例账号）</sub></p>

[平台登记表](./src-tauri/resources/ecosystem/platform-admissions.json) 分别评估每个平台对视频、图文、图文文章和纯文章的读取与发布能力。下表按常见创作场景分组，具体能力取决于内容形态、账号状态和授权。

| 创作场景 | 已登记平台 | 当前发布方式 |
| --- | --- | --- |
| 长短视频 | 哔哩哔哩、YouTube、抖音、快手 | 人工发布 |
| 图文与动态 | 小红书、微博 | 人工发布 |
| 文章与专栏 | 微信公众号、掘金、CSDN、知乎 | 人工发布 |

**能打开创作者中心、能读取作品、能通过 API 发布，是三项独立能力。** 当前登记表中所有平台的 `autoPublishAllowed` 均为 `false`。作品同步和指标读取也需要对应适配器与账号权限，详见[平台准入规则](./docs/ecosystem-expansion.md)。

### Moltskin 浏览器

Apple Silicon Mac 首次运行前执行 `sh scripts/install-moltskin.sh`，安装固定版本的[独立内核](https://github.com/yushui2022/Moltskin-Browser/blob/main/docs/KERNEL_STANDALONE.md)。其他环境可将 `CREATORRELAY_MOLTSKIN_PATH` 设置为内核可执行文件的绝对路径。桌面端在应用内显示 Moltskin 实时网页，内核以无窗口模式运行。每个账号使用独立的浏览器进程、用户数据目录和固定的 Moltskin 硬件种子。访客环境沿用旧的共享配置，不会自动迁移登录态到任何账号。

从侧栏「平台接入 → 内置浏览器」进入 `#/browser`，选择已有账号或填写别名后点击「添加账号并打开」。通过「打开账号」再添加同平台的另一个账号，分别登录后按标签别名切换。也可在「创作者中心」选择目标账号后打开。仅当前标签页通过 CDP 推送画面。切到其他路由时暂停画面更新，返回后继续使用已选标签页。人工上传时，在只有一个可用文件输入框的页面点「选择上传文件」。

在平台账号页添加小红书账号，点击「登录与绑定」。手动登录后让首页显示账号 ID，再次点击并确认。图文任务确认后，保持对应首页打开，选择「填入 Moltskin」。本人核对并提交后，回到发布中心手动回传结果。旧扩展的同步队列与自动回执不再运行。

### AI 助手能做什么

使用自己的 API Key 配置兼容 OpenAI 接口的模型后，可以从一个范围明确的请求开始。

> 只读这篇主稿的标题和摘要。给掘金读者写三个突出技术细节的标题，再给公众号读者写一段 80 字以内的导语。先把候选文案给我看。

- **读取** · 通过授权范围控制模型可见的内容。使用远程模型时，纳入请求的内容会发送给模型服务商。
- **写入** · 本地 MCP Host 按工具检查权限。写入默认需要预览和确认，外部动作每次都要单独确认。
- **浏览器协助** · 在应用内的 Moltskin 页面手动登录后，可按次授权助手附加素材、填写表单或点击明确匹配的按钮。点击成功仅代表页面动作完成，仍需核对平台回执。

详见 [MCP 工具与授权](./docs/mcp-agent.md) · [平台工具映射](./docs/platform-mcp.md) · [账号与会话管理](./docs/platform-accounts.md)。

## 技术架构

React 19 与 TypeScript 构建桌面界面，通过 Tauri 2 命令调用 Rust 核心服务。编辑器、发布流程和 AI 工具共用内容、账号与发布服务。下面是一次创作在磁盘上留下的文件。

```text
workspace/
├── contents/<content-id>/
│   ├── content.json          # 标题、标签、封面、媒体顺序
│   ├── body.md               # 仅文章类，直接用 Markdown 编辑器打开
│   └── assets/               # 主稿素材
└── platform-drafts/<draft-id>/
    ├── draft.json            # 平台稿与来源版本
    └── assets/               # 生成时复制的独立素材快照
```

**文件保存正文，哈希识别变化，快照固定发布内容。** 主稿的 `contentVersion` 根据正文、标题、媒体顺序等计算 SHA-256。平台稿保存生成时的 `sourceVersion`，读取时比较两者。保存时还会检查 `baseHash`，防止外部编辑器的修改被静默覆盖。

SQLite 保存索引、任务、对话和审计记录，系统凭据库管理密钥。备份时请注意，经典文章的 Git 历史只记录 `article.md`，素材和平台稿需要随工作区一起备份。参见[工作区格式与恢复](./docs/local-workspace-format.md)。

| 想了解的实现 | 代码入口 |
| --- | --- |
| 桌面界面、路由与状态管理 | [页面](./src/views/) · [导航](./src/routes/navigation.ts) · [状态](./src/stores/) |
| 主稿、素材与工作区 | [内容服务](./src-tauri/src/content/) · [工作区](./src-tauri/src/workspace/) |
| 平台接入与权限判断 | [账号](./src-tauri/src/platforms/) · [适配器](./src-tauri/src/plugins/) · [平台准入](./src-tauri/src/ecosystem/) |
| 发布任务、作品同步与指标 | [发布页](./src/views/publishing/) · [运营服务](./src-tauri/src/operations/) · [分析页面](./src/views/analytics/) |
| Moltskin 浏览器 | [Rust CDP 控制](./src-tauri/src/browser_bridge/) |
| 模型调用与工具执行 | [AI](./src-tauri/src/ai/) · [MCP Host](./src-tauri/src/mcp/) · [浏览器桥接](./src-tauri/src/browser_bridge/) |

---

## 本地开发

### 环境要求

- **Node.js**：22+
- **pnpm**：10+
- **Rust**：Stable 工具链（支持 Edition 2024）
- **Tauri v2 系统依赖**：请参考 [Tauri 官方前置条件指南](https://v2.tauri.app/start/prerequisites/)

### 快速启动

```bash
# 1. 克隆仓库
git clone https://github.com/AlkaidSTART/CreatorRelay.git
cd CreatorRelay

# 2. 安装前端依赖
pnpm install

# 3. 启动桌面应用开发模式（自动拉起 Vite 与 Tauri 窗口）
pnpm dev
```

### 常用命令

```bash
# 仅启动前端开发服务
pnpm dev:web

# 类型检查 / 代码检查 / 格式化检查
pnpm typecheck
pnpm lint
pnpm format:check

# 运行前端单元测试
pnpm test

# 运行 Moltskin 本地测试（使用本地模拟页面，不访问平台）
cargo test --manifest-path src-tauri/Cargo.toml --lib moltskin_local_compose -- --ignored

# 运行 Rust 后端测试
cargo test --manifest-path src-tauri/Cargo.toml

# 构建前端产物
pnpm build

# 打包当前平台桌面安装包
pnpm tauri build
```

### 推荐 IDE 配置

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

---

## 文档索引

### 产品与架构文档

- [完整使用 SOP｜从一份主稿到多账号发布](./docs/CreatorRelay-SOP.md)
- [产品需求文档（PRD V0.4）](./docs/CreatorRelay-PRD-v0.4.md)
- [M1 桌面基础设施实现说明](./docs/m1-desktop-foundation.md)
- [本地内容工作区格式说明](./docs/local-workspace-format.md)
- [平台账号、凭据与会话实现说明](./docs/platform-accounts.md)
- [Adapter 与插件体系实现说明](./docs/adapters.md)
- [内容工作室实现说明（M5）](./docs/content-studio.md)
- [发布、同步与运营数据实现说明（M6）](./docs/m6-publishing-operations.md)
- [MCP Host、工具权限与 Assistant 运行说明（M7）](./docs/mcp-agent.md)
- [平台 MCP 拆分与接口映射](./docs/platform-mcp.md)
- [生态扩展、平台准入与插件市场治理（M8）](./docs/ecosystem-expansion.md)

### 架构决策记录（ADR）与里程碑

- [ADR-001：文章版本历史方案](./docs/adr/ADR-001-article-version-history.md)
- [ADR-002：Adapter 运行时决策](./docs/adr/ADR-002-adapter-runtime.md)
- [ADR-003：插件市场治理决策](./docs/adr/ADR-003-plugin-marketplace.md)
- [阶段里程碑总览（M1–M8）](./progress/README.md)

---

## 自动发版

CI/CD 发版工作流位于 [`.github/workflows/release.yml`](./.github/workflows/release.yml)。每次推送或合并到 `main` 分支（或通过 Actions 页面手动触发 `workflow_dispatch`）都会自动执行：

1. 在 macOS 上构建 Universal `.dmg`（Apple Silicon + Intel）
2. 在 Windows 上构建 NSIS `.exe`
3. 校验构建产物并生成 `SHA256SUMS.txt`
4. 创建或更新对应的 GitHub Release，并自动生成变更说明

**版本号规则**：由 `package.json` 的基础版本和 GitHub Actions 运行序号组合而成（例如基础版本为 `0.1.0`、运行序号为 `12` 时，构建版本为 `0.1.12`）。该版本仅在 CI 构建阶段写入，不会回写仓库。

<details>
<summary>macOS 签名与公证配置（可选）</summary>

如需启用 macOS 代码签名与公证，请在仓库 `Settings → Secrets and variables → Actions` 中配置以下 Secrets：

- `APPLE_CERTIFICATE`
- `APPLE_CERTIFICATE_PASSWORD`
- `APPLE_ID`
- `APPLE_PASSWORD`
- `APPLE_TEAM_ID`
- `KEYCHAIN_PASSWORD`（可选）

如果 Release 上传步骤出现权限错误，请在仓库 `Settings → Actions → General → Workflow permissions` 中开启 **Read and write permissions**。

</details>

---

## 参与贡献

欢迎通过 Issue 反馈问题、提出新平台适配建议，或直接提交 Pull Request：

1. Fork 本仓库并从 `main` 创建特性分支（如 `feat/your-feature` 或 `fix/your-bug`）。
2. 完成代码与文档修改，确保本地检查全部通过：
   ```bash
   pnpm typecheck && pnpm lint && pnpm test
   cargo test --manifest-path src-tauri/Cargo.toml
   ```
3. 涉及阶段里程碑变更时，请同步遵循 [`AGENTS.md`](./AGENTS.md) 与 [`progress/README.md`](./progress/README.md) 中的验收与文档记录规范。
4. 提交清晰的 Pull Request 描述并关联对应 Issue。
