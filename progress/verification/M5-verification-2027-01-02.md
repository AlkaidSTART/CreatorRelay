# M5 模型配置增量验证 · 2027-01-02

通过 `git diff --name-only 85a22a3 HEAD` 和 `git log -3 --oneline` 核对范围。以 e0aa371 为基线，2957069 加工作区 client.rs 短密钥过滤调整及 aiStore.test.ts。排除同期发布、数据库迁移及其他改动。

| 标准 | 结果 | 证据与缺口 |
| --- | --- | --- |
| M5-AC-06 | partial | 本地 HTTP fixture 验证鉴权、模型发现去重、已保存模型连接及默认切换，内存凭据验证地址绑定。预览状态测试覆盖同名配置。桌面草稿测试、真实钥匙串、实际供应商响应及重启后切换未手测。 |
| 其他 M5 标准 | not verified | 本轮未复验。 |

- `pnpm exec vitest run src/stores/aiStore.test.ts` 1/1 通过。
- `pnpm exec tsc --noEmit` 和 `git diff --check` 通过。
- `cd src-tauri && cargo test --lib ai::tests` 初次 9/9 通过（钥匙串 opt-in 未启用）。后续复跑在同期 database/migration.rs:48 遇到 E0425，operations::backfill_versions 缺失。未修改该模块。
- 在仓库根目录隔离复验最终 AI 代码，9/9 通过。

```sh
dir=$(mktemp -d)
git archive 2957069 src-tauri | tar -x -C "$dir"
cp src-tauri/src/ai/client.rs "$dir/src-tauri/src/ai/"
CARGO_TARGET_DIR="$PWD/src-tauri/target" cargo test --manifest-path "$dir/src-tauri/Cargo.toml" --lib ai::tests
```

同期迁移依赖补齐后，在当前工作区再次执行 `cd src-tauri && cargo test --lib ai::tests`，9/9 通过，编译阻塞已解除。
