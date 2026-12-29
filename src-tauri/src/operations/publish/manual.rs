use super::repository::insert_or_update_task_work;
use super::{insert_task_event, publish_task, task_record};
use crate::operations::{ManualCompletionInput, PublishTask, PublishTaskStatus};
use chrono::Utc;
use rusqlite::{Connection, params};

pub fn complete_manual_publish_task(
    conn: &mut Connection,
    task_id: &str,
    input: &ManualCompletionInput,
) -> Result<PublishTask, String> {
    finish(conn, task_id, input, "manual")
}

pub(crate) fn finish(
    conn: &Connection,
    task_id: &str,
    input: &ManualCompletionInput,
    source: &str,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.status != PublishTaskStatus::NeedsManualAction {
        return Err("只有待人工发布的任务可以标记完成".to_string());
    }
    let supplied = input
        .external_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let external_id = supplied
        .map(str::to_string)
        .unwrap_or_else(|| format!("manual-{}", task.id));
    let now = Utc::now().to_rfc3339();
    insert_or_update_task_work(
        conn,
        &task,
        &external_id,
        input.external_url.as_deref(),
        source,
        &now,
    )?;
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, external_id=?2, external_url=?3, error_code=NULL, error_message=NULL,
             next_action=NULL, is_paused=0, pause_reason=NULL, updated_at=?4
         WHERE id=?5",
        params![
            PublishTaskStatus::Success.as_str(),
            if source == "browser" {
                supplied
            } else {
                Some(external_id.as_str())
            },
            input.external_url,
            now,
            task.id
        ],
    )
    .map_err(|error| format!("人工发布完成状态保存失败：{error}"))?;
    insert_task_event(
        conn,
        task_id,
        if source == "browser" {
            "BROWSER_COMPLETED"
        } else {
            "MANUAL_COMPLETED"
        },
        &format!("externalId={external_id}"),
    )?;
    publish_task(conn, task_id)
}
