use super::{CURRENT_SCHEMA_VERSION, MigrationReport};
use chrono::Utc;
use rusqlite::{Connection, params};
pub fn current_version(conn: &Connection) -> Result<i64, String> {
    conn.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
        [],
        |row| row.get(0),
    )
    .map_err(|_| "无法读取数据库 schema 版本".to_string())
}

pub fn migrate(conn: &mut Connection) -> Result<MigrationReport, String> {
    migrate_to_version(conn, CURRENT_SCHEMA_VERSION)
}

pub(super) fn migrate_to_version(
    conn: &mut Connection,
    target_version: i64,
) -> Result<MigrationReport, String> {
    if !(0..=CURRENT_SCHEMA_VERSION).contains(&target_version) {
        return Err(format!("不支持迁移到 schema v{target_version}"));
    }
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
        .map_err(|_| "无法初始化数据库连接参数".to_string())?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations(
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
        );",
    )
    .map_err(|_| "无法创建 schema 迁移记录表".to_string())?;

    let from_version = current_version(conn)?;
    if from_version > target_version {
        return Err(format!(
            "数据库 schema 版本 {from_version} 高于本次迁移目标 {target_version}"
        ));
    }

    let mut applied_versions = Vec::new();
    for version in (from_version + 1)..=target_version {
        let tx = conn
            .transaction()
            .map_err(|_| format!("无法开始 schema v{version} 迁移事务"))?;
        tx.execute_batch(migration_sql(version)?)
            .map_err(|error| format!("schema v{version} 迁移失败：{error}"))?;
        if version == 11 {
            crate::operations::backfill_versions(&tx)?;
        }
        tx.execute(
            "INSERT INTO schema_migrations(version, applied_at) VALUES(?1, ?2)",
            params![version, Utc::now().to_rfc3339()],
        )
        .map_err(|error| format!("schema v{version} 迁移版本记录失败：{error}"))?;
        tx.commit()
            .map_err(|_| format!("schema v{version} 迁移提交失败"))?;
        applied_versions.push(version);
    }

    let to_version = current_version(conn)?;
    if to_version != target_version {
        return Err(format!(
            "数据库迁移结束版本异常：期望 {target_version}，实际 {to_version}"
        ));
    }
    Ok(MigrationReport {
        from_version,
        to_version,
        applied_versions,
    })
}

fn migration_sql(version: i64) -> Result<&'static str, String> {
    match version {
        1 => Ok(include_str!("migrations/001.sql")),
        2 => Ok(include_str!("migrations/002.sql")),
        3 => Ok(include_str!("migrations/003.sql")),
        4 => Ok(include_str!("migrations/004.sql")),
        5 => Ok(include_str!("migrations/005.sql")),
        6 => Ok(include_str!("migrations/006.sql")),
        7 => Ok(include_str!("migrations/007.sql")),
        8 => Ok(include_str!("migrations/008.sql")),
        11 => Ok(include_str!("migrations/011.sql")),
        10 => Ok(include_str!("migrations/010.sql")),
        9 => Ok(include_str!("migrations/009.sql")),
        _ => Err(format!("没有定义 schema v{version} 的迁移脚本")),
    }
}
