use super::preparation::task_is_real_account;
use super::repository::{insert_or_update_task_work, task_from_row, task_select};
use super::{insert_task_event, publish_task, task_record};
use crate::operations::{PublishTask, PublishTaskStatus, ResolveUncertainInput, UncertainOutcome};
use crate::platforms;
use chrono::Utc;
use rusqlite::{Connection, params};

pub(super) fn update_task_failure(
    conn: &Connection,
    task_id: &str,
    status: PublishTaskStatus,
    code: &str,
    message: &str,
    next_action: &str,
) -> Result<(), String> {
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, error_code=?2, error_message=?3, next_action=?4,
             confirmation_token=NULL, confirmation_hash=NULL,
             confirmation_expires_at=NULL, updated_at=?5
         WHERE id=?6",
        params![
            status.as_str(),
            code,
            message,
            next_action,
            Utc::now().to_rfc3339(),
            task_id
        ],
    )
    .map_err(|error| format!("发布任务失败状态保存失败：{error}"))?;
    insert_task_event(
        conn,
        task_id,
        status.as_str(),
        &format!("{code}: {message}"),
    )?;
    Ok(())
}

pub(in crate::operations) fn mark_account_invalid(
    conn: &mut Connection,
    account_id: &str,
) -> Result<(), String> {
    if !task_is_real_account(conn, account_id)? {
        return Ok(());
    }
    let now = Utc::now().to_rfc3339();
    let tx = conn
        .transaction()
        .map_err(|error| format!("无法开始账号失效事务：{error}"))?;
    tx.execute(
        "UPDATE platform_accounts
         SET status='NEEDS_REAUTH', last_error='平台会话已过期，请重新授权', updated_at=?1
         WHERE id=?2",
        params![now, account_id],
    )
    .map_err(|error| format!("账号失效状态保存失败：{error}"))?;
    tx.execute(
        "UPDATE platform_sessions
         SET state='NEEDS_REAUTH', last_error='平台会话已过期，请重新授权', updated_at=?1
         WHERE account_id=?2",
        params![now, account_id],
    )
    .map_err(|error| format!("账号会话失效状态保存失败：{error}"))?;
    tx.execute(
        "UPDATE publish_tasks
         SET is_paused=1, pause_reason='账号已失效，请重新授权后显式恢复任务', updated_at=?1
         WHERE account_id=?2 AND status NOT IN ('SUCCESS','FAILED','CANCELLED')",
        params![now, account_id],
    )
    .map_err(|error| format!("依赖账号的发布任务暂停失败：{error}"))?;
    tx.commit()
        .map_err(|error| format!("账号失效事务提交失败：{error}"))?;
    Ok(())
}

pub fn cancel_publish_task(
    conn: &Connection,
    task_id: &str,
    reason: Option<&str>,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if matches!(
        task.status,
        PublishTaskStatus::Success | PublishTaskStatus::Publishing
    ) {
        return Err("已成功或正在提交的任务不能取消".to_string());
    }
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, error_code='CANCELLED', error_message=?2, next_action=NULL,
             confirmation_token=NULL, confirmation_hash=NULL, confirmation_expires_at=NULL,
             updated_at=?3
         WHERE id=?4",
        params![
            PublishTaskStatus::Cancelled.as_str(),
            reason.unwrap_or("用户取消发布任务"),
            Utc::now().to_rfc3339(),
            task_id
        ],
    )
    .map_err(|error| format!("取消发布任务失败：{error}"))?;
    insert_task_event(
        conn,
        task_id,
        "CANCELLED",
        reason.unwrap_or("用户取消发布任务"),
    )?;
    publish_task(conn, task_id)
}

pub fn retry_publish_task(conn: &Connection, task_id: &str) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.status != PublishTaskStatus::Failed {
        return Err("仅明确失败的任务可重新准备；超时不确定任务必须先核对结果".to_string());
    }
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, error_code=NULL, error_message=NULL, next_action='review_and_confirm',
             confirmation_token=NULL, confirmation_hash=NULL, confirmation_expires_at=NULL,
             updated_at=?2
         WHERE id=?3",
        params![
            PublishTaskStatus::Created.as_str(),
            Utc::now().to_rfc3339(),
            task_id
        ],
    )
    .map_err(|error| format!("发布任务重试准备失败：{error}"))?;
    insert_task_event(conn, task_id, "RETRY_PREPARED", "用户显式发起重新准备")?;
    publish_task(conn, task_id)
}

pub fn resolve_uncertain_publish_task(
    conn: &mut Connection,
    task_id: &str,
    input: &ResolveUncertainInput,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.error_code.as_deref() != Some("RESULT_UNCERTAIN")
        && task.error_code.as_deref() != Some("RESULT_MISMATCH")
    {
        return Err("只有结果不确定或待核对的发布任务可以记录人工核对结果".to_string());
    }
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let conn = &*tx;
    match input.outcome {
        UncertainOutcome::Success => {
            let external_id = input
                .external_id
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .ok_or_else(|| "标记发布成功时必须填写平台外部作品 ID".to_string())?;
            insert_or_update_task_work(
                conn,
                &task,
                external_id,
                input.external_url.as_deref(),
                "manual_check",
                &now,
            )?;
            conn.execute(
                "UPDATE publish_tasks
                 SET status=?1, external_id=?2, external_url=?3, error_code=NULL,
                     error_message=NULL, next_action=NULL, is_paused=0, pause_reason=NULL,
                     updated_at=?4
                 WHERE id=?5",
                params![
                    PublishTaskStatus::Success.as_str(),
                    external_id,
                    input.external_url,
                    now,
                    task.id
                ],
            )
            .map_err(|error| format!("人工核对成功结果保存失败：{error}"))?;
        }
        UncertainOutcome::Failed => {
            conn.execute(
                "UPDATE publish_tasks
                 SET status=?1, error_code='VERIFIED_FAILED', error_message=?2,
                     next_action='review_error_and_retry', is_paused=0, pause_reason=NULL,
                     updated_at=?3
                 WHERE id=?4",
                params![
                    PublishTaskStatus::Failed.as_str(),
                    input.note.as_deref().unwrap_or("人工核对确认平台未发布"),
                    now,
                    task.id
                ],
            )
            .map_err(|error| format!("人工核对失败结果保存失败：{error}"))?;
        }
        UncertainOutcome::Cancelled => {
            conn.execute(
                "UPDATE publish_tasks
                 SET status=?1, error_code='CANCELLED_AFTER_CHECK', error_message=?2,
                     next_action=NULL, is_paused=0, pause_reason=NULL, updated_at=?3
                 WHERE id=?4",
                params![
                    PublishTaskStatus::Cancelled.as_str(),
                    input.note.as_deref().unwrap_or("人工核对后取消任务"),
                    now,
                    task.id
                ],
            )
            .map_err(|error| format!("人工核对取消结果保存失败：{error}"))?;
        }
    }
    insert_task_event(
        conn,
        task_id,
        "MANUALLY_VERIFIED",
        input.note.as_deref().unwrap_or("已记录人工核对结果"),
    )?;
    let result = publish_task(conn, task_id)?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(result)
}

pub fn resume_account_tasks(
    conn: &Connection,
    account_id: &str,
) -> Result<Vec<PublishTask>, String> {
    if task_is_real_account(conn, account_id)? {
        platforms::require_active_account(conn, account_id)?;
    }
    conn.execute(
        "UPDATE publish_tasks
         SET is_paused=0, pause_reason=NULL, status=?1, next_action='review_and_confirm',
             confirmation_token=NULL, confirmation_hash=NULL, confirmation_expires_at=NULL,
             updated_at=?2
         WHERE account_id=?3 AND is_paused=1
           AND status NOT IN ('SUCCESS','FAILED','CANCELLED')",
        params![
            PublishTaskStatus::Created.as_str(),
            Utc::now().to_rfc3339(),
            account_id
        ],
    )
    .map_err(|error| format!("账号任务恢复失败：{error}"))?;
    let mut statement = conn
        .prepare(&format!(
            "{} WHERE account_id=?1 ORDER BY created_at DESC",
            task_select()
        ))
        .map_err(|error| format!("恢复任务列表准备失败：{error}"))?;
    let rows = statement
        .query_map([account_id], task_from_row)
        .map_err(|error| format!("恢复任务列表读取失败：{error}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("恢复任务列表解析失败：{error}"))?
        .into_iter()
        .map(|row| row.to_view())
        .collect()
}
