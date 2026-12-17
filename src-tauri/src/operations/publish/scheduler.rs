use super::executor::execute_auto_publish;
use super::recovery::update_task_failure;
use super::{insert_task_event, publish_task, task_record};
use crate::operations::external_works::parse_datetime;
use crate::operations::{PublishTask, PublishTaskStatus};
use crate::plugins::PluginRuntime;
use chrono::{DateTime, Utc};
use rusqlite::{Connection, params};
use std::path::Path;

pub fn run_due_publish_tasks(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    workspace: &Path,
) -> Result<Vec<PublishTask>, String> {
    let now = Utc::now();
    let mut statement = conn
        .prepare(
            "SELECT id, scheduled_at FROM publish_tasks
             WHERE status='SCHEDULED' AND is_paused=0 AND scheduled_at IS NOT NULL
             ORDER BY scheduled_at ASC",
        )
        .map_err(|error| format!("待执行定时任务准备失败：{error}"))?;
    let candidates = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| format!("待执行定时任务读取失败：{error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("待执行定时任务解析失败：{error}"))?;
    drop(statement);
    let mut executed = Vec::new();
    for (task_id, scheduled_at) in candidates {
        let Some(scheduled) = parse_datetime(&scheduled_at) else {
            update_task_failure(
                conn,
                &task_id,
                PublishTaskStatus::Failed,
                "INVALID_SCHEDULE",
                "定时发布时间无效，无法执行",
                "fix_and_retry",
            )?;
            continue;
        };
        if scheduled > now {
            continue;
        }
        executed.push(execute_auto_publish(conn, runtime, workspace, &task_id)?);
    }
    Ok(executed)
}

pub fn update_publish_task_schedule(
    conn: &Connection,
    task_id: &str,
    scheduled_at: Option<&str>,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.status != PublishTaskStatus::Created {
        return Err("只有尚未确认的发布任务可以调整计划时间".to_string());
    }
    if let Some(value) = scheduled_at {
        let scheduled = DateTime::parse_from_rfc3339(value)
            .map_err(|_| "计划发布时间必须是 RFC3339 时间".to_string())?;
        if scheduled <= Utc::now() {
            return Err("计划发布时间必须晚于当前时间".to_string());
        }
    }
    conn.execute(
        "UPDATE publish_tasks
         SET scheduled_at=?1, confirmation_token=NULL, confirmation_hash=NULL,
             confirmation_expires_at=NULL, next_action='review_and_confirm', updated_at=?2
         WHERE id=?3",
        params![scheduled_at, Utc::now().to_rfc3339(), task_id],
    )
    .map_err(|error| format!("发布计划时间保存失败：{error}"))?;
    insert_task_event(
        conn,
        task_id,
        "SCHEDULE_UPDATED",
        scheduled_at.unwrap_or("立即发布"),
    )?;
    publish_task(conn, task_id)
}
