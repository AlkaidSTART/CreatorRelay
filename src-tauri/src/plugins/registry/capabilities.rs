use super::events::record_event;
use super::permissions::granted_set;
use super::repository::{active_workspace, load_capability_checks, load_grants, plugin_row};
use super::{CapabilityCheck, CapabilityStateView, PluginProbeResult, PluginStatus};
use crate::plugins::manifest::{
    AdapterManifest, CONTENT_KINDS, CapabilityDeclaration, CapabilityLevel, ContentKind,
};
use crate::plugins::runtime::{HostAccessObservation, PluginRuntime};
use chrono::Utc;
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};

pub fn probe_plugin_capabilities(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    account_ref: Option<String>,
) -> Result<PluginProbeResult, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    let account_ref = account_ref
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "fixture-image-text".to_string());
    let grants = load_grants(conn, plugin_id)?;
    let was_running = runtime.is_running(plugin_id);
    let checked_at = Utc::now().to_rfc3339();
    let spawn_result = runtime.ensure_running(&row.manifest, &granted_set(&grants));
    if let Err(error) = spawn_result {
        persist_unavailable(conn, plugin_id, &account_ref, &error, &checked_at)?;
        record_event(conn, plugin_id, &row.version, "PROBE_FAILED", &error)?;
        return Ok(PluginProbeResult {
            plugin_id: plugin_id.to_string(),
            account_ref: account_ref.clone(),
            ok: false,
            error: Some(error),
            checked_at,
            sandboxed: runtime.isolation_summary(&row.manifest).strong,
            host_access: Vec::new(),
            capabilities: capability_views(
                &row.manifest,
                &load_capability_checks(conn, plugin_id, Some(&account_ref))?,
            ),
        });
    }
    let workspace = active_workspace(conn);
    let probe = runtime.request(
        &row.manifest,
        "probe",
        json!({ "accountRef": account_ref, "requestHostAccess": true }),
        &granted_set(&grants),
        workspace,
        Some(account_ref.clone()),
    );
    if !was_running && row.status != PluginStatus::Enabled {
        runtime.stop(plugin_id);
    }
    match probe.and_then(|value| parse_probe_response(&row.manifest, value, &checked_at)) {
        Ok(parsed) => {
            persist_probe(conn, plugin_id, &parsed)?;
            if row.status == PluginStatus::Enabled {
                conn.execute(
                    "UPDATE plugins SET last_error=NULL, updated_at=?1 WHERE id=?2",
                    params![Utc::now().to_rfc3339(), plugin_id],
                )
                .map_err(|error| format!("无法更新探测时间：{error}"))?;
            }
            record_event(
                conn,
                plugin_id,
                &row.version,
                "CAPABILITIES_PROBED",
                &format!(
                    "account={} supported={}",
                    parsed.account_ref,
                    parsed
                        .capabilities
                        .iter()
                        .filter(|capability| capability.publish == CapabilityLevel::Supported)
                        .map(|capability| capability.kind.as_str())
                        .collect::<Vec<_>>()
                        .join(",")
                ),
            )?;
            Ok(PluginProbeResult {
                plugin_id: plugin_id.to_string(),
                account_ref: parsed.account_ref.clone(),
                ok: true,
                error: None,
                checked_at,
                sandboxed: parsed.sandboxed,
                host_access: parsed.host_access,
                capabilities: capability_views(
                    &row.manifest,
                    &load_capability_checks(conn, plugin_id, Some(&parsed.account_ref))?,
                ),
            })
        }
        Err(error) => {
            runtime.stop(plugin_id);
            persist_unavailable(conn, plugin_id, &account_ref, &error, &checked_at)?;
            let status = if row.status == PluginStatus::Enabled {
                conn.execute(
                    "UPDATE plugins SET status=?1, last_error=?2, updated_at=?3 WHERE id=?4",
                    params![
                        PluginStatus::Error.as_str(),
                        error,
                        Utc::now().to_rfc3339(),
                        plugin_id
                    ],
                )
                .ok();
                PluginStatus::Error
            } else {
                row.status
            };
            record_event(conn, plugin_id, &row.version, "PROBE_FAILED", &error)?;
            let _ = status;
            Ok(PluginProbeResult {
                plugin_id: plugin_id.to_string(),
                account_ref: account_ref.clone(),
                ok: false,
                error: Some(error),
                checked_at,
                sandboxed: runtime.isolation_summary(&row.manifest).strong,
                host_access: Vec::new(),
                capabilities: capability_views(
                    &row.manifest,
                    &load_capability_checks(conn, plugin_id, Some(&account_ref))?,
                ),
            })
        }
    }
}

pub(super) fn capability_views(
    manifest: &AdapterManifest,
    checks: &HashMap<ContentKind, CapabilityCheck>,
) -> Vec<CapabilityStateView> {
    CONTENT_KINDS
        .iter()
        .map(|kind| {
            let declaration =
                manifest
                    .capability(*kind)
                    .cloned()
                    .unwrap_or(CapabilityDeclaration {
                        kind: *kind,
                        read: CapabilityLevel::Unsupported,
                        publish: CapabilityLevel::Unsupported,
                        note: None,
                    });
            let check = checks.get(kind);
            CapabilityStateView {
                kind: *kind,
                label: kind.label().to_string(),
                declared_read: declaration.read,
                declared_publish: declaration.publish,
                effective_read: check.map(|check| check.read).unwrap_or(declaration.read),
                effective_publish: check
                    .map(|check| check.publish)
                    .unwrap_or(declaration.publish),
                source: if check.is_some() {
                    "probe".to_string()
                } else {
                    "declared".to_string()
                },
                reason: check
                    .and_then(|check| check.reason.clone())
                    .or(declaration.note),
                checked_at: check.map(|check| check.checked_at.clone()),
            }
        })
        .collect()
}

#[derive(Debug, Clone)]
struct ProbedCapability {
    kind: ContentKind,
    read: CapabilityLevel,
    publish: CapabilityLevel,
    reason: Option<String>,
}

#[derive(Debug, Clone)]
pub(super) struct ParsedProbe {
    pub(super) account_ref: String,
    sandboxed: bool,
    host_access: Vec<HostAccessObservation>,
    capabilities: Vec<ProbedCapability>,
}

pub(super) fn parse_probe_response(
    manifest: &AdapterManifest,
    value: Value,
    checked_at: &str,
) -> Result<ParsedProbe, String> {
    if value.get("health").and_then(Value::as_str) != Some("ok") {
        return Err("Adapter 健康检查未返回 ok".to_string());
    }
    let account_ref = value
        .get("accountRef")
        .and_then(Value::as_str)
        .unwrap_or("fixture-image-text")
        .to_string();
    let sandboxed = value
        .get("sandboxed")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let host_access = value
        .get("hostAccess")
        .cloned()
        .and_then(|host| serde_json::from_value::<Vec<HostAccessObservation>>(host).ok())
        .unwrap_or_default();
    let capabilities = value
        .get("capabilities")
        .and_then(Value::as_array)
        .ok_or_else(|| "Adapter probe 缺少 capabilities 数组".to_string())?;
    let mut parsed = Vec::new();
    let mut seen = HashSet::new();
    for item in capabilities {
        let kind = item
            .get("kind")
            .and_then(Value::as_str)
            .and_then(ContentKind::parse)
            .ok_or_else(|| "Adapter probe 返回未知内容形态".to_string())?;
        if !seen.insert(kind) {
            return Err("Adapter probe 返回重复内容形态".to_string());
        }
        let read = item
            .get("read")
            .and_then(Value::as_str)
            .and_then(CapabilityLevel::parse)
            .ok_or_else(|| format!("Adapter probe 返回非法 read 状态：{kind:?}"))?;
        let publish = item
            .get("publish")
            .and_then(Value::as_str)
            .and_then(CapabilityLevel::parse)
            .ok_or_else(|| format!("Adapter probe 返回非法 publish 状态：{kind:?}"))?;
        parsed.push(ProbedCapability {
            kind,
            read,
            publish,
            reason: item
                .get("reason")
                .and_then(Value::as_str)
                .map(str::to_string),
        });
    }
    for kind in CONTENT_KINDS {
        if !seen.contains(&kind) {
            return Err(format!(
                "Adapter probe 缺少内容形态 `{}`，不能仅复制 Manifest 声明",
                kind.as_str()
            ));
        }
    }
    // 运行时探测不能把 Manifest 中明确不支持的形态翻转为支持，也不能隐藏受限标记。
    for capability in &parsed {
        if let Some(declaration) = manifest.capability(capability.kind)
            && declaration.publish == CapabilityLevel::Unsupported
            && capability.publish != CapabilityLevel::Unsupported
        {
            return Err(format!(
                "Adapter probe 与 Manifest 冲突：{} 声明 unsupported 但探测为 {}",
                capability.kind.as_str(),
                capability.publish.as_str()
            ));
        }
    }
    let _ = checked_at;
    Ok(ParsedProbe {
        account_ref,
        sandboxed,
        host_access,
        capabilities: parsed,
    })
}

pub(super) fn persist_probe(
    conn: &mut Connection,
    plugin_id: &str,
    parsed: &ParsedProbe,
) -> Result<(), String> {
    let transaction = conn
        .transaction()
        .map_err(|error| format!("无法开始能力结果事务：{error}"))?;
    let checked_at = Utc::now().to_rfc3339();
    transaction
        .execute(
            "DELETE FROM plugin_capability_checks WHERE plugin_id=?1 AND account_ref=?2",
            params![plugin_id, parsed.account_ref],
        )
        .map_err(|error| format!("无法刷新能力结果：{error}"))?;
    for capability in &parsed.capabilities {
        transaction
            .execute(
                "INSERT INTO plugin_capability_checks(
                    plugin_id, account_ref, content_kind, read_state, publish_state, reason, checked_at
                 ) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    plugin_id,
                    parsed.account_ref,
                    capability.kind.as_str(),
                    capability.read.as_str(),
                    capability.publish.as_str(),
                    capability.reason,
                    checked_at
                ],
            )
            .map_err(|error| format!("无法保存能力结果：{error}"))?;
    }
    transaction
        .commit()
        .map_err(|error| format!("无法提交能力结果：{error}"))
}

pub(super) fn persist_unavailable(
    conn: &mut Connection,
    plugin_id: &str,
    account_ref: &str,
    reason: &str,
    checked_at: &str,
) -> Result<(), String> {
    conn.execute(
        "DELETE FROM plugin_capability_checks WHERE plugin_id=?1 AND account_ref=?2",
        params![plugin_id, account_ref],
    )
    .map_err(|error| format!("无法刷新能力错误状态：{error}"))?;
    for kind in CONTENT_KINDS {
        conn.execute(
            "INSERT INTO plugin_capability_checks(
                plugin_id, account_ref, content_kind, read_state, publish_state, reason, checked_at
             ) VALUES(?1, ?2, ?3, 'unavailable', 'unavailable', ?4, ?5)",
            params![plugin_id, account_ref, kind.as_str(), reason, checked_at],
        )
        .map_err(|error| format!("无法保存能力错误状态：{error}"))?;
    }
    Ok(())
}
