use super::preparation::{capability_for_task, ensure_account_ready, task_is_real_account};
use super::recovery::update_task_failure;
use super::repository::insert_or_update_task_work;
use super::source::publish_input_from_task;
use super::{
    insert_task_event, mark_account_invalid, publish_task, task_record, validate_source_unchanged,
};
use crate::operations::{PublishExecutionMode, PublishTask, PublishTaskStatus};
use crate::plugins;
use crate::plugins::{CapabilityLevel, PluginRuntime, validate_publish_payload};
use chrono::{DateTime, Utc};
use rusqlite::{Connection, params};
use std::path::Path;
use uuid::Uuid;

pub fn confirm_publish_task(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    workspace: &Path,
    task_id: &str,
    confirmation_token: &str,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.status != PublishTaskStatus::Created {
        return Err("只有已准备且未确认的发布任务可以执行".to_string());
    }
    if task.confirmation_token.as_deref() != Some(confirmation_token) {
        return Err("发布确认令牌无效或已被使用".to_string());
    }
    if task
        .confirmation_hash
        .as_deref()
        .is_none_or(|value| value.len() != 64)
    {
        return Err("发布确认摘要缺失，请重新预览最终内容包".to_string());
    }
    let expires_at = task
        .confirmation_expires_at
        .as_deref()
        .ok_or_else(|| "发布确认已失效，请重新预览".to_string())?;
    let expiry = DateTime::parse_from_rfc3339(expires_at)
        .map_err(|_| "发布确认过期时间无效，请重新预览".to_string())?;
    if expiry <= Utc::now() {
        return Err("发布确认已过期，请重新预览最终内容包".to_string());
    }
    validate_source_unchanged(workspace, &task)?;
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE publish_tasks
         SET confirmed_at=?1, confirmation_token=NULL, confirmation_hash=NULL,
             confirmation_expires_at=NULL, updated_at=?1
         WHERE id=?2",
        params![now, task.id],
    )
    .map_err(|error| format!("发布确认保存失败：{error}"))?;
    insert_task_event(
        conn,
        &task.id,
        "CONFIRMED",
        "用户已确认最终内容包与目标账号",
    )?;
    if task.execution_mode == PublishExecutionMode::Manual {
        conn.execute(
            "UPDATE publish_tasks
             SET status=?1, next_action=CASE WHEN next_action='confirm_browser_publish' THEN 'browser_publish'
                 ELSE 'export_manual_package_or_open_platform' END, updated_at=?2
             WHERE id=?3",
            params![
                PublishTaskStatus::NeedsManualAction.as_str(),
                Utc::now().to_rfc3339(),
                task.id
            ],
        )
        .map_err(|error| format!("人工发布任务状态保存失败：{error}"))?;
        return publish_task(conn, &task.id);
    }
    if let Some(scheduled_at) = task.scheduled_at.as_deref() {
        let scheduled = DateTime::parse_from_rfc3339(scheduled_at)
            .map_err(|_| "定时发布时间无效".to_string())?;
        if scheduled > Utc::now() {
            conn.execute(
                "UPDATE publish_tasks SET status=?1, next_action='wait_until_scheduled', updated_at=?2
                 WHERE id=?3",
                params![
                    PublishTaskStatus::Scheduled.as_str(),
                    Utc::now().to_rfc3339(),
                    task.id
                ],
            )
            .map_err(|error| format!("定时发布任务状态保存失败：{error}"))?;
            return publish_task(conn, &task.id);
        }
    }
    execute_auto_publish(conn, runtime, workspace, &task.id)
}

pub(super) fn execute_auto_publish(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    _workspace: &Path,
    task_id: &str,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.status != PublishTaskStatus::Created && task.status != PublishTaskStatus::Scheduled {
        return Err("当前任务状态不能执行自动发布".to_string());
    }
    if task.paused {
        return Err("任务已因账号失效而暂停".to_string());
    }
    if let Err(error) = ensure_account_ready(conn, &task) {
        update_task_failure(
            conn,
            &task.id,
            PublishTaskStatus::NeedsManualAction,
            "ACCOUNT_NOT_READY",
            &error,
            "reauthorize_and_resume",
        )?;
        return publish_task(conn, &task.id);
    }
    let (capability, capability_reason) = capability_for_task(conn, runtime, &task)?;
    if capability != CapabilityLevel::Supported {
        update_task_failure(
            conn,
            &task.id,
            PublishTaskStatus::NeedsManualAction,
            "AUTO_PUBLISH_UNAVAILABLE",
            capability_reason
                .as_deref()
                .unwrap_or("该平台/账号未验证自动发布能力"),
            "export_manual_package",
        )?;
        return publish_task(conn, &task.id);
    }
    let input = publish_input_from_task(&task)?;
    let validation = validate_publish_payload(&input);
    if !validation.ok {
        update_task_failure(
            conn,
            &task.id,
            PublishTaskStatus::Failed,
            validation
                .issues
                .first()
                .map(|issue| issue.code.as_str())
                .unwrap_or("INVALID_PAYLOAD"),
            &validation
                .issues
                .first()
                .map(|issue| issue.message.clone())
                .unwrap_or_else(|| "发布载荷校验失败".to_string()),
            "fix_and_retry",
        )?;
        return publish_task(conn, &task.id);
    }
    let adapter_id = task
        .adapter_id
        .clone()
        .ok_or_else(|| "自动发布缺少适配器".to_string())?;
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, attempt_count=attempt_count+1, error_code=NULL, error_message=NULL,
             next_action='await_adapter_result', updated_at=?2
         WHERE id=?3",
        params![
            PublishTaskStatus::Publishing.as_str(),
            Utc::now().to_rfc3339(),
            task.id
        ],
    )
    .map_err(|error| format!("发布中状态保存失败：{error}"))?;
    insert_task_event(
        conn,
        &task.id,
        "SUBMITTED",
        &format!(
            "adapter={} contentKind={} mediaOrder={:?} cover={}",
            adapter_id,
            task.content_kind.as_str(),
            input
                .media
                .iter()
                .map(|media| media.order)
                .collect::<Vec<_>>(),
            input
                .cover
                .as_ref()
                .map(|cover| cover.asset_id.as_str())
                .unwrap_or("none")
        ),
    )?;
    match plugins::execute_plugin_publish(conn, runtime, &adapter_id, &task.account_id, &input) {
        Ok(output) => {
            let expected_order = input
                .media
                .iter()
                .map(|media| media.order)
                .collect::<Vec<_>>();
            let expected_cover = input.cover.as_ref().map(|cover| cover.asset_id.as_str());
            if output.media_order != expected_order
                || output.cover_asset_id.as_deref() != expected_cover
            {
                update_task_failure(
                    conn,
                    &task.id,
                    PublishTaskStatus::NeedsManualAction,
                    "RESULT_MISMATCH",
                    "适配器返回的媒体顺序或封面与提交快照不一致，请到平台核对实际结果",
                    "verify_platform_result",
                )?;
                return publish_task(conn, &task.id);
            }
            let now = Utc::now().to_rfc3339();
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            let conn = &*tx;
            insert_or_update_task_work(
                conn,
                &task,
                &output.external_id,
                output.external_url.as_deref(),
                "publish",
                &now,
            )?;
            if task_is_real_account(conn, &task.account_id)? {
                let legacy_id = Uuid::new_v4().to_string();
                conn.execute(
                    "INSERT INTO platform_works(id, account_id, title, external_id, created_at)
                     VALUES(?1, ?2, ?3, ?4, ?5)",
                    params![
                        legacy_id,
                        task.account_id,
                        task.title,
                        output.external_id,
                        now
                    ],
                )
                .map_err(|error| format!("平台作品历史保存失败：{error}"))?;
            }
            conn.execute(
                "UPDATE publish_tasks
                 SET status=?1, external_id=?2, external_url=?3, error_code=NULL,
                     error_message=NULL, next_action=NULL, updated_at=?4
                 WHERE id=?5",
                params![
                    PublishTaskStatus::Success.as_str(),
                    output.external_id,
                    output.external_url,
                    now,
                    task.id
                ],
            )
            .map_err(|error| format!("发布成功结果保存失败：{error}"))?;
            insert_task_event(
                conn,
                &task.id,
                "SUCCESS",
                &format!(
                    "externalId={} mediaOrder={:?} cover={}",
                    output.external_id,
                    output.media_order,
                    output.cover_asset_id.as_deref().unwrap_or("none")
                ),
            )?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        Err(error) => {
            if error.uncertain {
                update_task_failure(
                    conn,
                    &task.id,
                    PublishTaskStatus::NeedsManualAction,
                    "RESULT_UNCERTAIN",
                    &format!("发布请求超时，平台结果不确定：{}", error.message),
                    "query_platform_or_mark_result",
                )?;
            } else {
                if error.code == "AUTH_EXPIRED" || error.message.contains("会话") {
                    let _ = mark_account_invalid(conn, &task.account_id);
                }
                update_task_failure(
                    conn,
                    &task.id,
                    PublishTaskStatus::Failed,
                    &error.code,
                    &error.message,
                    "review_error_and_retry",
                )?;
            }
        }
    }
    publish_task(conn, &task.id)
}
