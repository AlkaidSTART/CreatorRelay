use super::migration::migrate_to_version;
use super::{CURRENT_SCHEMA_VERSION, current_version, migrate};
use rusqlite::Connection;

fn v1_fixture(path: &std::path::Path) -> Connection {
    let conn = Connection::open(path).unwrap();
    conn.execute_batch(
            "PRAGMA foreign_keys=ON;
             CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
             INSERT INTO schema_migrations(version, applied_at) VALUES(1, '2026-01-01T00:00:00Z');
             CREATE TABLE app_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
             CREATE TABLE documents(id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE, title TEXT NOT NULL, updated_at TEXT NOT NULL, content_hash TEXT NOT NULL);
             CREATE TABLE revisions(id INTEGER PRIMARY KEY AUTOINCREMENT, document_id TEXT NOT NULL, content TEXT NOT NULL, content_hash TEXT NOT NULL, label TEXT NOT NULL, created_at TEXT NOT NULL);
             INSERT INTO app_settings(key, value) VALUES('workspace_path', '/tmp/legacy-workspace');
             INSERT INTO documents(id, path, title, updated_at, content_hash) VALUES('doc-legacy', '/tmp/legacy-workspace/articles/doc/article.md', 'Legacy', '2026-01-01T00:00:00Z', 'hash-legacy');
             INSERT INTO revisions(document_id, content, content_hash, label, created_at) VALUES('doc-legacy', '# Legacy', 'hash-legacy', 'Initial', '2026-01-01T00:00:00Z');",
        )
        .unwrap();
    conn
}

#[test]
fn migrates_fresh_database_to_current_schema() {
    let mut conn = Connection::open_in_memory().unwrap();
    let report = migrate(&mut conn).unwrap();
    assert_eq!(report.from_version, 0);
    assert_eq!(report.to_version, CURRENT_SCHEMA_VERSION);
    assert_eq!(
        report.applied_versions,
        vec![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    );
    assert_eq!(current_version(&conn).unwrap(), CURRENT_SCHEMA_VERSION);
    let has_sync_cursor: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM pragma_table_info('sync_runs') WHERE name='next_cursor'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(has_sync_cursor, 1);
}

#[test]
fn migrates_v1_fixture_without_losing_data() {
    let temp = tempfile::tempdir().unwrap();
    let mut conn = v1_fixture(&temp.path().join("legacy.sqlite3"));
    let report = migrate(&mut conn).unwrap();
    assert_eq!(report.from_version, 1);
    assert_eq!(report.to_version, CURRENT_SCHEMA_VERSION);
    assert_eq!(
        report.applied_versions,
        vec![2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    );
    let workspace: String = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key='workspace_path'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(workspace, "/tmp/legacy-workspace");
    let title: String = conn
        .query_row(
            "SELECT title FROM documents WHERE id='doc-legacy'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(title, "Legacy");
    let revision_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM revisions WHERE document_id='doc-legacy'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(revision_count, 1);
}

#[test]
fn migrates_v2_fixture_and_preserves_existing_account_data() {
    let temp = tempfile::tempdir().unwrap();
    let mut conn = Connection::open(temp.path().join("m3.sqlite3")).unwrap();
    conn.execute_batch(
        "PRAGMA foreign_keys=ON;
             CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
             INSERT INTO schema_migrations(version, applied_at) VALUES(1, '2026-01-01T00:00:00Z');
             INSERT INTO schema_migrations(version, applied_at) VALUES(2, '2026-01-01T00:00:00Z');
             CREATE TABLE platform_accounts(
                id TEXT PRIMARY KEY,
                platform_id TEXT NOT NULL,
                alias TEXT NOT NULL
             );
             INSERT INTO platform_accounts(id, platform_id, alias)
             VALUES('account-m3', 'bilibili', '主账号');",
    )
    .unwrap();
    let report = migrate(&mut conn).unwrap();
    assert_eq!(report.from_version, 2);
    assert_eq!(report.to_version, CURRENT_SCHEMA_VERSION);
    assert_eq!(report.applied_versions, vec![3, 4, 5, 6, 7, 8, 9, 10, 11]);
    let alias: String = conn
        .query_row(
            "SELECT alias FROM platform_accounts WHERE id='account-m3'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(alias, "主账号");
    let plugin_tables: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='plugins'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(plugin_tables, 1);
}

#[test]
fn m8_upgrade_from_v6_preserves_content_accounts_tasks_and_metrics() {
    use crate::content::{self, ContentKind, ContentSaveInput};

    let temp = tempfile::tempdir().unwrap();
    let workspace = temp.path().join("workspace");
    std::fs::create_dir_all(&workspace).unwrap();
    let mut conn = Connection::open(temp.path().join("m8-upgrade.sqlite3")).unwrap();
    migrate_to_version(&mut conn, 6).unwrap();
    conn.execute(
        "INSERT INTO app_settings(key, value) VALUES('workspace_path', ?1)",
        [workspace.to_string_lossy().to_string()],
    )
    .unwrap();

    let mut content_ids = Vec::new();
    for (kind, title, body) in [
        (ContentKind::Video, "升级视频", ""),
        (ContentKind::ImageText, "升级图文", ""),
        (
            ContentKind::ImageArticle,
            "升级图文文章",
            "# 图文文章\n\n正文",
        ),
        (ContentKind::Article, "升级纯文章", "# 纯文章\n\n正文"),
    ] {
        let package = content::create_content_package(&workspace, kind, title).unwrap();
        let saved = content::save_content_package(
            &workspace,
            &package.manifest.id,
            ContentSaveInput {
                title: title.to_string(),
                summary: "M8 v6 升级夹具".to_string(),
                tags: vec!["M8".to_string()],
                cover: None,
                media: vec![],
                body: body.to_string(),
                base_hash: Some(package.content_hash),
            },
        )
        .unwrap();
        content_ids.push(saved.manifest.id);
    }

    let now = "2026-11-25T10:00:00Z";
    conn.execute(
        "INSERT INTO platform_accounts(
                id, platform_id, alias, nickname, uid, status, enabled, is_default,
                profile_id, credential_ref, last_checked_at, last_error, created_at, updated_at
             ) VALUES('account-m8', 'bilibili', '升级账号', '升级账号', 'uid-m8', 'ACTIVE', 1, 0,
                      'profile-m8', 'credential-m8', ?1, NULL, ?1, ?1)",
        [now],
    )
    .unwrap();
    conn.execute(
        r#"INSERT INTO publish_tasks(
                id, source_type, source_id, content_id, content_version, content_kind,
                platform_id, platform_name, account_id, account_alias, adapter_id,
                title, body, tags_json, media_json, execution_mode, status,
                idempotency_key, created_at, updated_at
             ) VALUES('task-m8', 'content', ?1, ?1, 'v6', 'article', 'bilibili',
                      'Bilibili', 'account-m8', '升级账号', NULL, '升级纯文章', '# 正文',
                      '["M8"]', '[]', 'manual', 'CREATED', 'idem-m8', ?2, ?2)"#,
        rusqlite::params![content_ids[3], now],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO external_works(
                id, source_key, account_id, platform_id, platform_name, account_alias,
                external_id, title, content_kind, original_content_type, url, published_at,
                source, synced_at, created_at, updated_at
             ) VALUES('work-m8', 'sync:m8', 'account-m8', 'bilibili', 'Bilibili', '升级账号',
                      'external-m8', '历史作品', 'article', '文章', NULL, ?1, 'sync', ?1, ?1, ?1)",
        [now],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO metric_snapshots(
                id, work_id, metric_name, metric_definition, unit, value, captured_at,
                snapshot_day, source, canonical_key, comparable
             ) VALUES('metric-m8', 'work-m8', '阅读量', '平台后台阅读次数', '次', 42, ?1,
                      '2026-11-25', 'sync', 'views', 1)",
        [now],
    )
    .unwrap();

    let report = migrate_to_version(&mut conn, CURRENT_SCHEMA_VERSION).unwrap();
    assert_eq!(report.from_version, 6);
    assert_eq!(report.applied_versions, vec![7, 8, 9, 10, 11]);
    let packages = content::list_content_packages(&workspace).unwrap();
    assert_eq!(packages.len(), 4);
    assert_eq!(
        content::read_content_package(&workspace, &content_ids[3])
            .unwrap()
            .body,
        "# 纯文章\n\n正文"
    );
    let account: String = conn
        .query_row(
            "SELECT alias FROM platform_accounts WHERE id='account-m8'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(account, "升级账号");
    let task: String = conn
        .query_row(
            "SELECT title FROM publish_tasks WHERE id='task-m8'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(task, "升级纯文章");
    let metric: f64 = conn
        .query_row(
            "SELECT value FROM metric_snapshots WHERE id='metric-m8'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(metric, 42.0);
    let raw_fields: String = conn
        .query_row(
            "SELECT raw_fields_json FROM external_works WHERE id='work-m8'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(raw_fields, "{}");
}

#[test]
fn migration_is_idempotent() {
    let mut conn = Connection::open_in_memory().unwrap();
    migrate(&mut conn).unwrap();
    let report = migrate(&mut conn).unwrap();
    assert_eq!(report.from_version, CURRENT_SCHEMA_VERSION);
    assert_eq!(report.to_version, CURRENT_SCHEMA_VERSION);
    assert!(report.applied_versions.is_empty());
}

#[test]
fn failed_migration_rolls_back_and_preserves_database() {
    let temp = tempfile::tempdir().unwrap();
    let mut conn = v1_fixture(&temp.path().join("conflict.sqlite3"));
    conn.execute_batch("CREATE TABLE platform_accounts(id TEXT PRIMARY KEY);")
        .unwrap();
    let error = migrate(&mut conn).unwrap_err();
    assert!(error.contains("schema v2 迁移失败"));
    assert_eq!(current_version(&conn).unwrap(), 1);
    let workspace: String = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key='workspace_path'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(workspace, "/tmp/legacy-workspace");
    let platform_sessions_exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='platform_sessions'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(platform_sessions_exists, 0);
}

#[test]
fn v10_adds_missing_centers_without_replacing_custom_urls() {
    let mut conn = Connection::open_in_memory().unwrap();
    migrate_to_version(&mut conn, 9).unwrap();
    let saved =
        crate::creator_centers::save_url(&conn, "douyin", "https://creator.douyin.com/custom")
            .unwrap();
    assert_eq!(migrate(&mut conn).unwrap().applied_versions, vec![10, 11]);
    assert!(migrate(&mut conn).unwrap().applied_versions.is_empty());
    let links = crate::creator_centers::list(&conn, None).unwrap();
    assert!(links.contains(&saved));
    for profile in crate::mcp::platform_mcp_catalog() {
        assert_eq!(
            links
                .iter()
                .filter(|l| l.platform_id == profile.platform_id)
                .count(),
            1
        );
    }
}

#[test]
fn v11_backfills_only_unambiguous_successes_and_handles_late_sync() {
    let mut db = Connection::open_in_memory().unwrap();
    migrate_to_version(&mut db, 10).unwrap();
    for (id, status, receipt) in [
        ("ok", "SUCCESS", "1"),
        ("failed", "FAILED", "2"),
        ("dup", "SUCCESS", "3"),
        ("dup2", "SUCCESS", "3"),
        ("late", "SUCCESS", "4"),
    ] {
        db.execute("INSERT INTO publish_tasks(id,source_type,source_id,content_id,content_version,content_kind,platform_id,platform_name,account_id,account_alias,title,status,idempotency_key,created_at,updated_at,external_id)
 VALUES(?1,'content','pkg','pkg','h','article','p','P','a','A','title',?2,?1,'ts','ts',?3)",[id,status,receipt]).unwrap();
    }
    let work="INSERT INTO external_works(id,source_key,account_id,platform_id,platform_name,account_alias,external_id,title,content_kind,original_content_type,published_at,source,synced_at,created_at,updated_at)
 VALUES(?1,?1,'a','p','P','A',?1,'Title','article','article','ts','sync','ts','ts','ts')";
    for i in ["1", "2", "3"] {
        db.execute(work, [i]).unwrap();
    }
    assert_eq!(migrate(&mut db).unwrap().applied_versions, vec![11]);
    let linked = |db: &Connection| {
        db.query_row("SELECT group_concat(task_id) FROM (SELECT task_id FROM publication_links ORDER BY task_id)",[],|r|r.get::<_,String>(0)).unwrap()
    };
    assert_eq!(linked(&db), "ok");
    db.execute(work, ["4"]).unwrap();
    assert_eq!(linked(&db), "late,ok");
    assert!(
        db.execute(
            "UPDATE external_works SET external_id='oops' WHERE id='1'",
            []
        )
        .is_err()
    );
    assert!(migrate(&mut db).unwrap().applied_versions.is_empty());
    assert_eq!(
        db.query_row(
            "SELECT count(*) FROM publish_tasks WHERE version_id IS NULL",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        5
    );
}
