use super::source::{digest, plugin_content_kind, publish_input_from_task};
use super::{insert_task_event, task_record, validate_source_unchanged};
use crate::operations::types::TaskRow;
use crate::operations::{PreviewAction, PublishExecutionMode, PublishPreview, PublishTaskStatus};
use crate::plugins::{CapabilityLevel, PluginRuntime, validate_publish_payload};
use crate::{ecosystem, platforms, plugins};
use chrono::{Duration, Utc};
use rusqlite::{Connection, params};
use std::path::Path;
use uuid::Uuid;

pub(super) fn capability_for_task(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    task: &TaskRow,
) -> Result<(CapabilityLevel, Option<String>), String> {
    let Some(adapter_id) = task.adapter_id.as_deref() else {
        return Ok((
            CapabilityLevel::Unavailable,
            Some("目标未绑定已验证的发布适配器，只能走人工发布".to_string()),
        ));
    };
    let status = plugins::plugin_publish_capability(
        conn,
        runtime,
        adapter_id,
        &task.account_id,
        plugin_content_kind(task.content_kind),
    )?;
    if Uuid::parse_str(&task.account_id).is_ok() {
        let policy = ecosystem::publish_policy(
            conn,
            &task.account_id,
            &task.platform_id,
            plugin_content_kind(task.content_kind),
        )?;
        if !policy.auto_publish_allowed {
            let reason = status
                .reason
                .map(|adapter_reason| format!("{}；{}", policy.reason, adapter_reason))
                .unwrap_or(policy.reason);
            return Ok((CapabilityLevel::Restricted, Some(reason)));
        }
    }
    Ok((status.level, status.reason))
}

pub fn prepare_publish_task(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    workspace: &Path,
    task_id: &str,
) -> Result<PublishPreview, String> {
    let task = task_record(conn, task_id)?;
    if matches!(
        task.error_code.as_deref(),
        Some("RESULT_UNCERTAIN" | "RESULT_MISMATCH")
    ) {
        return Err("请先核对上次提交结果，不能重复发布".into());
    }
    if matches!(
        task.status,
        PublishTaskStatus::Success | PublishTaskStatus::Publishing | PublishTaskStatus::Cancelled
    ) {
        return Err("当前任务状态不能重新准备发布".to_string());
    }
    if task.paused {
        return Err(task
            .pause_reason
            .clone()
            .unwrap_or_else(|| "任务已暂停，请先恢复账号".to_string()));
    }
    let payload = publish_input_from_task(&task)?;
    let mut validation = validate_publish_payload(&payload);
    let mut source_issue = None;
    if let Err(error) = validate_source_unchanged(workspace, &task) {
        source_issue = Some(error.clone());
        validation.ok = false;
        validation.issues.push(plugins::PublishIssue {
            field: "source".to_string(),
            code: "source_changed".to_string(),
            message: error,
        });
    }
    let (capability, capability_reason) = capability_for_task(conn, runtime, &task)?;
    let execution_mode = if capability == CapabilityLevel::Supported && validation.ok {
        PublishExecutionMode::Auto
    } else {
        PublishExecutionMode::Manual
    };
    let browser_action = if crate::operations::browser_kind(
        &task.platform_id,
        task.content_kind.as_str(),
    ) && task.scheduled_at.is_none()
        && execution_mode == PublishExecutionMode::Manual
    {
        let bound:bool=conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM platform_accounts WHERE id=? AND platform_id=? AND enabled=1 AND uid<>'')",
            [&task.account_id,&task.platform_id],|row|row.get(0)).map_err(|e|e.to_string())?;
        let reason = if !bound {
            Some("请先在平台账号中核对并绑定浏览器账号，或选择人工发布".to_owned())
        } else if !validation.ok {
            Some("请先修正内容问题".to_owned())
        } else if task.platform_id != "xiaohongshu" {
            crate::operations::browser_files(conn, workspace, &task.id).err()
        } else {
            crate::operations::image_post(conn, workspace, &task.id, None)
                .and_then(|_| crate::operations::check_browser_cover(conn, workspace, &task.id))
                .err()
        };
        Some(PreviewAction {
            id: "browser_publish".into(),
            label: "浏览器发布".into(),
            available: reason.is_none(),
            reason,
        })
    } else {
        None
    };
    let confirmation_hash = digest(
        &serde_json::to_string(&serde_json::json!({
            "taskId": task.id,
            "title": task.title,
            "body": task.body,
            "tags": task.tags_json,
            "cover": task.cover_json,
            "media": task.media_json,
            "contentKind": task.content_kind.as_str(),
            "contentVersion": task.content_version,
            "platformId": task.platform_id,
            "accountId": task.account_id,
            "adapterId": task.adapter_id,
            "executionMode": execution_mode.as_str(),
            "scheduledAt": task.scheduled_at,
            "browserPublish":browser_action.as_ref().is_some_and(|action|action.available),
        }))
        .map_err(|error| error.to_string())?,
    );
    let token = if validation.ok {
        Some(Uuid::new_v4().to_string())
    } else {
        None
    };
    let expires_at = token
        .as_ref()
        .map(|_| (Utc::now() + Duration::minutes(10)).to_rfc3339());
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, execution_mode=?2, confirmation_token=?3, confirmation_hash=?4,
             confirmation_expires_at=?5, error_code=?6, error_message=?7,
             next_action=?8, updated_at=?9
         WHERE id=?10",
        params![
            PublishTaskStatus::Created.as_str(),
            execution_mode.as_str(),
            token,
            token.as_ref().map(|_| confirmation_hash),
            expires_at,
            validation.issues.first().map(|issue| issue.code.clone()),
            source_issue.or_else(|| validation.issues.first().map(|issue| issue.message.clone())),
            if execution_mode == PublishExecutionMode::Auto {
                "confirm_and_publish"
            } else if browser_action
                .as_ref()
                .is_some_and(|action| action.available)
            {
                "confirm_browser_publish"
            } else {
                "confirm_manual_review"
            },
            now,
            task.id,
        ],
    )
    .map_err(|error| format!("发布预览保存失败：{error}"))?;
    insert_task_event(
        conn,
        &task.id,
        "PREVIEWED",
        &format!(
            "形态={} 执行方式={} 能力={} 校验={} idempotency={}",
            task.content_kind.as_str(),
            execution_mode.as_str(),
            capability.as_str(),
            if validation.ok { "pass" } else { "blocked" },
            task.idempotency_key
        ),
    )?;
    let mut actions = vec![
        PreviewAction {
            id: "auto_publish",
            label: "自动发布",
            available: execution_mode == PublishExecutionMode::Auto,
            reason: if execution_mode == PublishExecutionMode::Auto {
                None
            } else {
                Some(
                    capability_reason
                        .clone()
                        .unwrap_or_else(|| "未验证的自动发布能力不会显示为可用".to_string()),
                )
            },
        },
        PreviewAction {
            id: "manual_package",
            label: "导出人工发布包",
            available: true,
            reason: None,
        },
        PreviewAction {
            id: "cancel",
            label: "取消任务",
            available: true,
            reason: None,
        },
    ];
    actions.extend(browser_action);
    Ok(PublishPreview {
        task: task_record(conn, &task.id)?.to_view()?,
        task_id: task.id,
        confirmation_token: token,
        confirmation_expires_at: expires_at,
        execution_mode,
        capability,
        capability_reason,
        validation,
        actions,
    })
}

pub(super) fn task_is_real_account(conn: &Connection, account_id: &str) -> Result<bool, String> {
    conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM platform_accounts WHERE id=?1)",
        [account_id],
        |row| row.get::<_, i64>(0),
    )
    .map(|value| value != 0)
    .map_err(|error| format!("账号存在性检查失败：{error}"))
}

pub(super) fn ensure_account_ready(conn: &Connection, task: &TaskRow) -> Result<(), String> {
    if task_is_real_account(conn, &task.account_id)? {
        platforms::require_active_account(conn, &task.account_id)?;
    }
    Ok(())
}
