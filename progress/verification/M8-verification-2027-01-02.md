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
