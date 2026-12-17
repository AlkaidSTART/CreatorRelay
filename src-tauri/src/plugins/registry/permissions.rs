use super::events::record_event_tx;
use super::repository::{load_grants, plugin_row, plugin_summary};
use super::{PluginPermissionDecision, PluginPermissionView, PluginStatus, PluginSummary};
use crate::plugins::manifest::{AdapterManifest, permission_definition};
use crate::plugins::runtime::PluginRuntime;
use chrono::Utc;
use rusqlite::{Connection, params};
use std::collections::{HashMap, HashSet};

pub fn set_plugin_permissions(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    decisions: &[PluginPermissionDecision],
) -> Result<PluginSummary, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    if row.enabled || row.status == PluginStatus::Enabled {
        return Err("请先禁用适配器再修改权限".to_string());
    }
    let requested = row
        .manifest
        .permissions
        .iter()
        .map(|permission| permission.id.as_str())
        .collect::<HashSet<_>>();
    let mut seen = HashSet::new();
    let mut granted_ids = Vec::new();
    let transaction = conn
        .transaction()
        .map_err(|error| format!("无法开始权限事务：{error}"))?;
    for decision in decisions {
        if !requested.contains(decision.id.as_str()) {
            return Err(format!("Manifest 未申请权限 `{}`", decision.id));
        }
        if !seen.insert(decision.id.as_str()) {
            return Err(format!("权限 `{}` 重复提交", decision.id));
        }
        transaction
            .execute(
                "INSERT INTO plugin_grants(plugin_id, permission, granted, updated_at)
                 VALUES(?1, ?2, ?3, ?4)
                 ON CONFLICT(plugin_id, permission)
                 DO UPDATE SET granted=excluded.granted, updated_at=excluded.updated_at",
                params![
                    plugin_id,
                    decision.id,
                    decision.granted as i64,
                    Utc::now().to_rfc3339()
                ],
            )
            .map_err(|error| format!("无法保存权限决定：{error}"))?;
        if decision.granted {
            granted_ids.push(decision.id.clone());
        }
    }
    let status = status_after_review(&transaction, &row.manifest)?;
    transaction
        .execute(
            "UPDATE plugins SET status=?1, updated_at=?2 WHERE id=?3",
            params![status.as_str(), Utc::now().to_rfc3339(), plugin_id],
        )
        .map_err(|error| format!("无法更新权限审查状态：{error}"))?;
    record_event_tx(
        &transaction,
        plugin_id,
        &row.version,
        "PERMISSIONS_REVIEWED",
        &if granted_ids.is_empty() {
            "granted=none".to_string()
        } else {
            format!("granted={}", granted_ids.join(","))
        },
    )?;
    transaction
        .commit()
        .map_err(|error| format!("无法提交权限审查：{error}"))?;
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| "权限更新后未找到插件".to_string())?;
    plugin_summary(conn, runtime, &row)
}

pub(super) fn permission_views(
    manifest: &AdapterManifest,
    grants: &HashMap<String, bool>,
) -> Vec<PluginPermissionView> {
    manifest
        .permissions
        .iter()
        .map(|permission| {
            let definition = permission_definition(&permission.id);
            PluginPermissionView {
                id: permission.id.clone(),
                label: definition
                    .as_ref()
                    .map(|definition| definition.label.to_string())
                    .unwrap_or_else(|| permission.id.clone()),
                risk: definition
                    .as_ref()
                    .map(|definition| definition.risk.to_string())
                    .unwrap_or_else(|| "high".to_string()),
                description: definition
                    .as_ref()
                    .map(|definition| definition.description.to_string())
                    .unwrap_or_default(),
                reason: permission.reason.clone(),
                required: permission.required,
                granted: grants.get(&permission.id).copied(),
            }
        })
        .collect()
}

pub(super) fn permissions_complete(
    manifest: &AdapterManifest,
    grants: &HashMap<String, bool>,
) -> bool {
    manifest
        .permissions
        .iter()
        .all(|permission| grants.contains_key(&permission.id))
}

pub(super) fn status_after_review(
    conn: &Connection,
    manifest: &AdapterManifest,
) -> Result<PluginStatus, String> {
    let grants = load_grants(conn, &manifest.id)?;
    if !permissions_complete(manifest, &grants) {
        return Ok(PluginStatus::ReviewRequired);
    }
    if manifest
        .permissions
        .iter()
        .filter(|permission| permission.required)
        .all(|permission| grants.get(&permission.id) == Some(&true))
    {
        Ok(PluginStatus::Ready)
    } else {
        Ok(PluginStatus::ReviewRequired)
    }
}

pub(super) fn migrate_grants(
    conn: &mut Connection,
    plugin_id: &str,
    old_manifest: &AdapterManifest,
    new_manifest: &AdapterManifest,
) -> Result<(), String> {
    let old_permissions = old_manifest
        .permissions
        .iter()
        .map(|permission| permission.id.as_str())
        .collect::<HashSet<_>>();
    let new_permissions = new_manifest
        .permissions
        .iter()
        .map(|permission| permission.id.as_str())
        .collect::<HashSet<_>>();
    for permission in old_permissions.difference(&new_permissions) {
        conn.execute(
            "DELETE FROM plugin_grants WHERE plugin_id=?1 AND permission=?2",
            params![plugin_id, permission],
        )
        .map_err(|error| format!("无法迁移被移除权限：{error}"))?;
    }
    Ok(())
}

pub(super) fn granted_set(grants: &HashMap<String, bool>) -> HashSet<String> {
    grants
        .iter()
        .filter(|(_, granted)| **granted)
        .map(|(permission, _)| permission.clone())
        .collect()
}
