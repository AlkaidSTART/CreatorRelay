use super::source::{digest, plugin_content_kind, source_snapshot};
use super::{insert_task_event, task_record};
use crate::operations::{CreatePublishTasksInput, CreatePublishTasksResult, PublishTaskStatus};
use crate::plugins::{PublishInput, PublishMediaRef, validate_publish_payload};
use crate::{content, plugins};
use chrono::{DateTime, Utc};
use rusqlite::{Connection, OptionalExtension, params};
use std::collections::HashSet;
use std::path::Path;
use uuid::Uuid;

pub fn create_publish_tasks(
    conn: &mut Connection,
    workspace: &Path,
    input: &CreatePublishTasksInput,
) -> Result<CreatePublishTasksResult, String> {
    if input.targets.is_empty() {
        return Err("请至少选择一个发布目标".to_string());
    }
    if let Some(scheduled_at) = input.scheduled_at.as_deref() {
        DateTime::parse_from_rfc3339(scheduled_at)
            .map_err(|_| "定时发布时间必须是 RFC3339 时间".to_string())?;
    }
    let snapshot = source_snapshot(workspace, input.source_type, &input.source_id)?;
    let payload = PublishInput {
        content_kind: plugin_content_kind(snapshot.content_kind),
        title: snapshot.title.clone(),
        body: if snapshot.body.trim().is_empty() {
            None
        } else {
            Some(snapshot.body.clone())
        },
        media: snapshot
            .media
            .iter()
            .map(|asset| PublishMediaRef {
                asset_id: asset.id.clone(),
                kind: match asset.kind {
                    content::AssetKind::Video => plugins::MediaKind::Video,
                    content::AssetKind::Image => plugins::MediaKind::Image,
                },
                mime_type: asset.mime_type.clone(),
                byte_size: asset.byte_size,
                order: asset.order,
                role: Some("media".to_string()),
            })
            .collect(),
        cover: snapshot.cover.as_ref().map(|asset| PublishMediaRef {
            asset_id: asset.id.clone(),
            kind: plugins::MediaKind::Image,
            mime_type: asset.mime_type.clone(),
            byte_size: asset.byte_size,
            order: asset.order,
            role: Some("cover".to_string()),
        }),
    };
    let validation = validate_publish_payload(&payload);
    let mut seen_targets = HashSet::new();
    let mut task_ids = Vec::new();
    let mut deduplicated_count = 0;
    let tx = conn
        .transaction()
        .map_err(|error| format!("无法开始发布任务事务：{error}"))?;
    let key = super::lifecycle::workspace_key(workspace)?;
    let version = super::lifecycle::register_source(&tx, workspace, &key, &snapshot)?;
    for target in &input.targets {
        if snapshot
            .platform_id
            .as_ref()
            .is_some_and(|p| p != &target.platform_id)
        {
            return Err("平台稿与发布平台不匹配".into());
        }
        if target.platform_id.trim().is_empty()
            || target.platform_name.trim().is_empty()
            || target.account_id.trim().is_empty()
            || target.account_alias.trim().is_empty()
        {
            return Err("发布目标必须包含平台、账号与显示名称".to_string());
        }
        if !seen_targets.insert(target.account_id.clone()) {
            continue;
        }
        let legacy_key = digest(&format!(
            "{}:{}:{}:{}:{}",
            snapshot.source_type.as_str(),
            snapshot.source_id,
            snapshot.content_version,
            target.account_id,
            snapshot.content_kind.as_str()
        ));
        let idempotency_key = digest(&format!("{version}:{legacy_key}"));
        if let Some(existing_id) = tx
            .query_row(
                "SELECT id FROM publish_tasks WHERE idempotency_key=?1 OR (idempotency_key=?2 AND version_id=?3)",
                params![idempotency_key,legacy_key,version],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(|error| format!("发布任务去重查询失败：{error}"))?
        {
            task_ids.push(existing_id);
            deduplicated_count += 1;
            continue;
        }
        let now = Utc::now().to_rfc3339();
        let id = Uuid::new_v4().to_string();
        let initial_status = PublishTaskStatus::Created;
        let error_code = validation.issues.first().map(|issue| issue.code.clone());
        let error_message = validation.issues.first().map(|issue| issue.message.clone());
        tx.execute(
            "INSERT INTO publish_tasks(
                id, source_type, source_id, content_id, content_version, content_kind,
                platform_id, platform_name, account_id, account_alias, adapter_id,
                title, body, tags_json, cover_json, media_json, execution_mode, status,
                scheduled_at, error_code, error_message, next_action, idempotency_key,
                created_at, updated_at, version_id
             ) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                      ?15, ?16, 'manual', ?17, ?18, ?19, ?20, 'review_and_confirm', ?21, ?22, ?22, ?23)",
            params![
                id,
                snapshot.source_type.as_str(),
                snapshot.source_id,
                snapshot.content_id,
                snapshot.content_version,
                snapshot.content_kind.as_str(),
                target.platform_id,
                target.platform_name,
                target.account_id,
                target.account_alias,
                target.adapter_id,
                snapshot.title,
                snapshot.body,
                serde_json::to_string(&snapshot.tags).map_err(|error| error.to_string())?,
                snapshot
                    .cover
                    .as_ref()
                    .map(serde_json::to_string)
                    .transpose()
                    .map_err(|error| error.to_string())?,
                serde_json::to_string(&snapshot.media).map_err(|error| error.to_string())?,
                initial_status.as_str(),
                input.scheduled_at,
                error_code,
                error_message,
                idempotency_key,
                now,version,
            ],
        )
        .map_err(|error| format!("发布任务创建失败：{error}"))?;
        insert_task_event(
            &tx,
            &id,
            "CREATED",
            &format!(
                "来源={} 形态={} 平台={} 账号={}",
                snapshot.source_id,
                snapshot.content_kind.as_str(),
                target.platform_name,
                target.account_alias
            ),
        )?;
        task_ids.push(id);
    }
    tx.commit()
        .map_err(|error| format!("发布任务事务提交失败：{error}"))?;
    let mut tasks = Vec::new();
    for task_id in task_ids {
        tasks.push(task_record(conn, &task_id)?.to_view()?);
    }
    Ok(CreatePublishTasksResult {
        tasks,
        deduplicated_count,
    })
}
