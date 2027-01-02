use super::source::parse_content_kind;
use crate::operations::types::TaskRow;
use crate::operations::{
    PublishExecutionMode, PublishSourceType, PublishTask, PublishTaskEvent, PublishTaskStatus,
};
use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, params};
use uuid::Uuid;

pub(super) fn task_select() -> &'static str {
    "SELECT id, source_type, source_id, content_id, content_version, content_kind,
            platform_id, platform_name, account_id, account_alias, adapter_id,
            title, body, tags_json, cover_json, media_json, execution_mode, status,
            is_paused, pause_reason, scheduled_at, confirmation_token, confirmation_hash,
            confirmation_expires_at, external_id, external_url, error_code, error_message,
            next_action, attempt_count, idempotency_key, created_at, updated_at,version_id,
 (SELECT work_id FROM publication_links WHERE task_id=publish_tasks.id)
       FROM publish_tasks"
}

pub(super) fn task_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TaskRow> {
    let source_type: String = row.get(1)?;
    let content_kind: String = row.get(5)?;
    let execution_mode: String = row.get(16)?;
    let status: String = row.get(17)?;
    let parse_error = |index: usize, error: String| {
        rusqlite::Error::FromSqlConversionFailure(
            index,
            rusqlite::types::Type::Text,
            Box::new(std::io::Error::new(std::io::ErrorKind::InvalidData, error)),
        )
    };
    Ok(TaskRow {
        id: row.get(0)?,
        source_type: PublishSourceType::parse(&source_type)
            .map_err(|error| parse_error(1, error))?,
        source_id: row.get(2)?,
        content_id: row.get(3)?,
        content_version: row.get(4)?,
        content_kind: parse_content_kind(&content_kind).map_err(|error| parse_error(5, error))?,
        platform_id: row.get(6)?,
        platform_name: row.get(7)?,
        account_id: row.get(8)?,
        account_alias: row.get(9)?,
        adapter_id: row.get(10)?,
        title: row.get(11)?,
        body: row.get(12)?,
        tags_json: row.get(13)?,
        cover_json: row.get(14)?,
        media_json: row.get(15)?,
        execution_mode: PublishExecutionMode::parse(&execution_mode)
            .map_err(|error| parse_error(16, error))?,
        status: PublishTaskStatus::parse(&status).map_err(|error| parse_error(17, error))?,
        paused: row.get::<_, i64>(18)? != 0,
        pause_reason: row.get(19)?,
        scheduled_at: row.get(20)?,
        confirmation_token: row.get(21)?,
        confirmation_hash: row.get(22)?,
        confirmation_expires_at: row.get(23)?,
        external_id: row.get(24)?,
        external_url: row.get(25)?,
        error_code: row.get(26)?,
        error_message: row.get(27)?,
        next_action: row.get(28)?,
        attempt_count: u32::try_from(row.get::<_, i64>(29)?).unwrap_or(0),
        idempotency_key: row.get(30)?,
        created_at: row.get(31)?,
        updated_at: row.get(32)?,
        version_id: row.get(33)?,
        work_id: row.get(34)?,
    })
}

pub(in crate::operations) fn task_record(
    conn: &Connection,
    task_id: &str,
) -> Result<TaskRow, String> {
    conn.query_row(
        &format!("{} WHERE id=?1", task_select()),
        [task_id],
        task_from_row,
    )
    .optional()
    .map_err(|error| format!("发布任务读取失败：{error}"))?
    .ok_or_else(|| "未找到发布任务".to_string())
}

pub(in crate::operations) fn insert_task_event(
    conn: &Connection,
    task_id: &str,
    action: &str,
    detail: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO publish_task_events(task_id, action, detail, created_at)
         VALUES(?1, ?2, ?3, ?4)",
        params![task_id, action, detail, Utc::now().to_rfc3339()],
    )
    .map_err(|error| format!("发布任务事件写入失败：{error}"))?;
    Ok(())
}

pub fn list_publish_tasks(conn: &Connection) -> Result<Vec<PublishTask>, String> {
    let mut statement = conn
        .prepare(&format!(
            "{} ORDER BY created_at DESC, id DESC",
            task_select()
        ))
        .map_err(|error| format!("发布任务列表准备失败：{error}"))?;
    let rows = statement
        .query_map([], task_from_row)
        .map_err(|error| format!("发布任务列表读取失败：{error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("发布任务列表解析失败：{error}"))?;
    rows.into_iter().map(|row| row.to_view()).collect()
}

pub fn publish_task(conn: &Connection, task_id: &str) -> Result<PublishTask, String> {
    task_record(conn, task_id)?.to_view()
}

pub fn list_publish_task_events(
    conn: &Connection,
    task_id: &str,
) -> Result<Vec<PublishTaskEvent>, String> {
    let mut statement = conn
        .prepare(
            "SELECT id, task_id, action, detail, created_at
             FROM publish_task_events WHERE task_id=?1 ORDER BY id ASC",
        )
        .map_err(|error| format!("发布事件准备失败：{error}"))?;
    let rows = statement
        .query_map([task_id], |row| {
            Ok(PublishTaskEvent {
                id: row.get(0)?,
                task_id: row.get(1)?,
                action: row.get(2)?,
                detail: row.get(3)?,
                created_at: row.get(4)?,
            })
        })
        .map_err(|error| format!("发布事件读取失败：{error}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("发布事件解析失败：{error}"))
}

pub(super) fn insert_or_update_task_work(
    conn: &Connection,
    task: &TaskRow,
    external_id: &str,
    external_url: Option<&str>,
    source: &str,
    now: &str,
) -> Result<String, String> {
    let source_key = format!("publish:{}", task.id);
    if let Some(existing) = conn
        .query_row(
            "SELECT id FROM external_works WHERE platform_id=?1 AND account_id=?2 AND external_id=?3",
            params![task.platform_id, task.account_id, external_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| format!("发布作品去重查询失败：{error}"))?
    {
        conn.execute(
            "UPDATE external_works
             SET title=?1, content_kind=?2, original_content_type=?3, url=?4,
                 source=?5, synced_at=?6, updated_at=?6
             WHERE id=?7",
            params![
                task.title,
                task.content_kind.as_str(),
                source,
                external_url,
                source,
                now,
                existing
            ],
        )
        .map_err(|error| format!("发布作品更新失败：{error}"))?;
        return Ok(existing);
    }
    let work_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO external_works(
            id, source_key, account_id, platform_id, platform_name, account_alias,
            external_id, title, content_kind, original_content_type, url, published_at,
            source, synced_at, created_at, updated_at
         ) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?10, ?12, ?12, ?12)",
        params![
            work_id,
            source_key,
            task.account_id,
            task.platform_id,
            task.platform_name,
            task.account_alias,
            external_id,
            task.title,
            task.content_kind.as_str(),
            source,
            external_url,
            now
        ],
    )
    .map_err(|error| format!("发布作品保存失败：{error}"))?;
    Ok(work_id)
}
