# M6 · 九个平台的浏览器发布

2027-01-02，partial。基线 `61eb463`，验证时 HEAD `85a22a3` 加工作区。用 `git status --short`、`git log -1 --oneline` 和 `git diff 61eb463 --stat` 核对范围。并行提交包含部分发布改动，排除小红书互动、历史、AI、导航和其他无关改动。未创建验收报告。

## 本地验证

根目录执行，Rust 命令在 src-tauri 下执行。

| 命令 | 结果 |
| --- | --- |
| `cd src-tauri && cargo check --lib` | 后端接线阶段通过 |
| `cd src-tauri && cargo test --lib operations::publish::manual` | 2 通过。小红书原回执及九个平台的模拟链接、异域拒绝和重复提交保护 |
| `cd src-tauri && cargo test --lib` | 91 通过，0 失败，7 个依赖本地 Moltskin 的测试忽略 |
| `pnpm typecheck` | 通过 |
| `pnpm test` | 首轮 71 通过，最终 21 个文件、74 通过 |
| `node scripts/check-browser-publish.mjs` | 通过。小红书预览、确认、命令分发及人工回退 |
| `node scripts/check-platform-compose.mjs` | 九个平台均通过。Chrome 断网模拟通用表单、唯一及冲突 UID、素材输入框选择、填稿、已有草稿拒绝、表单变化拒绝、模拟点击及回执提取。未向网站发送文件，未覆盖真实网站 DOM 或上传完成状态 |
| `git diff --check 61eb463 -- src-tauri/src/browser_bridge/platform* src/views/publishing src/views/platforms src-tauri/src/operations src/utils/contentTargets.ts` | 无输出 |

## AC 快照

| 项目 | 状态 | 证据或缺口 |
| --- | --- | --- |
| M6-AC-02～04 | partial | 形态分流、预览和人工路径见上述前端及模拟页面检查。新平台不声明已验证的自动发布能力 |
| M6-AC-05～06 | partial | Rust 测试核对不确定状态、防重、归档，真实平台回执未验证 |
| M6-AC-13～14 | partial | 只验证模拟素材输入框选择。实际视频处理、图文顺序、独立封面、富文本排版待测 |
| M6-AC-01、07～12 | not verified | 本次没有逐项重新核验多目标、同步、指标和账号恢复 |

## 交给用户的实测步骤

1. 在平台账号的更多菜单点「绑定浏览器账号」。登录内置浏览器并让创作首页的个人账号标识可见，再次核对绑定。若无法唯一识别，请保留页面供排查。
2. 创建对应形态的平台稿和立即发布任务。知乎、掘金、CSDN 可先试纯文章，抖音、微博试图文，快手、B 站、YouTube 试视频，公众号试文章。定时任务不走本流程。
3. 在发布中心预览，检查平台、账号、标题、正文、话题、素材与封面。点击「上传并核对」会向平台传输内容。可先取消最终确认，核对页面留稿。需要分类、可见范围、原创声明或额外确认时在平台处理。若尚未进入编辑器，先手动打开相应空白编辑页再试。
4. 仅在允许公开时确认。核对平台作品管理和本地归档的作品 ID、链接及归属。出现「待核对」时先查平台，禁止直接重发。确认已发布后回填真实 ID 和链接。

按用户要求由用户自行测试真实账号。本次没有在真实平台登录、上传或发布。M2 前置及真实平台验证仍待完成。
