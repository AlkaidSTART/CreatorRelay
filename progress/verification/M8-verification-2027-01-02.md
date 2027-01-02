## 小红书推荐流互动

2027-01-02，基线及 HEAD 为 61eb463，增量未提交。仅核对生态治理页面、导航、xhs_engage 命令、脚本与模拟测试。排除并行的发布、内容、MCP、operations 和共享浏览器文件中的文件上传改动。

- `pnpm typecheck` 通过。
- `node --test scripts/xhs-engage.test.mjs` 首轮模拟链接缺少布局方法，补齐后 4/4 通过。
- `cargo check --manifest-path src-tauri/Cargo.toml` 共享浏览器函数并行修改后出现格式参数不匹配，合并来源校验后复跑通过，有未使用代码警告。
- `git diff --check -- src/views/ecosystem src/routes/navigation.ts src-tauri/src/browser_bridge src-tauri/src/lib.rs` 通过。

| 增量检查 | 结果 | 证据 |
|---|---|---|
| 账号核对、关键词筛选、已赞跳过 | partial | 模拟页面通过，未验证真实账号主页能否嵌入和读取 |
| 点赞、公开评论及回执 | partial | 模拟成功路径和回执未知不重试通过，未操作真实账号 |
| 桌面端及平台验证 | not verified | 需经授权在测试账号核对推荐流、详情控件、评论归属和刷新后结果 |
| M8-AC-01 至 09 | not verified | 本轮未重验原里程碑 |

## 推荐流循环、AI 评论与互动历史

2027-01-02。基线 8478958，核对时 HEAD 85a22a3，另含工作区末尾空行修正。并行提交中的其他平台脚本、发布和账号管理改动不属于本次范围。

- `git diff --check 8478958 -- src-tauri/src/{ai/tests.rs,browser_bridge/{engagement.rs,mod.rs,moltskin.rs,xhs_engage.js},lib.rs} src/views/ecosystem scripts/xhs-engage.test.mjs` 修正末尾空行后通过。
- `cargo check --manifest-path src-tauri/Cargo.toml` 通过。
- `node --test scripts/xhs-engage.test.mjs` 旧断言期望回执缺失抛错，调整为检查结果不明标记后 6/6 通过。
- `pnpm exec vitest run src/views/ecosystem/engagementStore.test.ts` 3/3 通过。
- `pnpm typecheck` 修复 Array.at 兼容问题后通过。`pnpm build` 通过，有分包大小与动态导入警告。
- `cargo test --manifest-path src-tauri/Cargo.toml --lib engagement` 2/2 通过，临时 SQLite 文件与本地模拟 AI 服务。

| 增量检查 | 结果 | 证据与缺口 |
|---|---|---|
| 定时与停止 | partial | 模拟时钟验证串行、轮数、停止和回执不明。未实测桌面休眠、后台计时 |
| AI 评论 | partial | 模拟请求包含标题与正文，未传账号和作者字段。未连接真实供应商，未验证真实生成质量 |
| 互动历史 | partial | 数据库重开、按账号过滤、游标、重复写入保护通过。未人工核验桌面列表与链接 |
| 推荐页读写 | partial | 模拟身份、正文变化、已处理跳过和回执。未运行真实账号，未对外点赞或发评 |
| 原 M8-AC-01 至 09 | not verified | 未重验，不据此验收 |

循环仅在本次应用会话运行。历史在本地持续保存，失败或中断也保留并跳过，不补录过去的互动。需授权测试环境验证页面控件、回执和重启后列表。
