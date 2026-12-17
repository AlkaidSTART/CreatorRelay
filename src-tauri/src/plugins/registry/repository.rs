use super::capabilities::capability_views;
use super::permissions::permission_views;
use super::{CapabilityCheck, PluginRow, PluginStatus, PluginSummary, TrustLevel};
use crate::plugins::manifest::{AdapterManifest, CapabilityLevel, ContentKind};
use crate::plugins::runtime::PluginRuntime;
use rusqlite::{Connection, OptionalExtension, params};
use std::collections::HashMap;
use std::path::PathBuf;

pub(super) fn plugin_rows(conn: &Connection) -> Result<Vec<PluginRow>, String> {
    let mut statement = conn
        .prepare(
            "SELECT id, name, version, adapter_contract_version, runtime_kind, runtime_profile,
                    entry, source, trust_level, status, enabled, manifest_json, manifest_hash,
                    previous_manifest_json, previous_manifest_hash, installed_at, updated_at,
                    last_error, install_path
             FROM plugins ORDER BY installed_at ASC",
        )
        .map_err(|error| format!("无法读取插件注册表：{error}"))?;
    let rows = statement
        .query_map([], plugin_row_from_sql)
        .map_err(|error| format!("无法读取插件注册表：{error}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("无法解析插件注册表：{error}"))
}

pub(super) fn plugin_row(conn: &Connection, plugin_id: &str) -> Result<Option<PluginRow>, String> {
    conn.query_row(
        "SELECT id, name, version, adapter_contract_version, runtime_kind, runtime_profile,
                entry, source, trust_level, status, enabled, manifest_json, manifest_hash,
                previous_manifest_json, previous_manifest_hash, installed_at, updated_at,
                last_error, install_path
         FROM plugins WHERE id=?1",
        [plugin_id],
        plugin_row_from_sql,
    )
    .optional()
    .map_err(|error| format!("无法读取插件 `{plugin_id}`：{error}"))
}

fn plugin_row_from_sql(row: &rusqlite::Row<'_>) -> rusqlite::Result<PluginRow> {
    let manifest_json: String = row.get(11)?;
    let manifest = serde_json::from_str::<AdapterManifest>(&manifest_json).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(11, rusqlite::types::Type::Text, Box::new(error))
    })?;
    let previous_manifest_json: Option<String> = row.get(13)?;
    let previous_manifest = previous_manifest_json
        .as_deref()
        .and_then(|raw| serde_json::from_str::<AdapterManifest>(raw).ok());
    let status: String = row.get(9)?;
    let trust_level: String = row.get(8)?;
    Ok(PluginRow {
        id: row.get(0)?,
        name: row.get(1)?,
        version: row.get(2)?,
        adapter_contract_version: row.get::<_, i64>(3)? as u32,
        runtime_kind: row.get(4)?,
        runtime_profile: row.get(5)?,
        entry: row.get(6)?,
        source: row.get(7)?,
        trust_level: TrustLevel::parse(&trust_level).map_err(|error| {
            rusqlite::Error::InvalidColumnType(8, error, rusqlite::types::Type::Text)
        })?,
        status: PluginStatus::parse(&status).map_err(|error| {
            rusqlite::Error::InvalidColumnType(9, error, rusqlite::types::Type::Text)
        })?,
        enabled: row.get::<_, i64>(10)? != 0,
        manifest_json,
        manifest_hash: row.get(12)?,
        previous_manifest_json,
        installed_at: row.get(15)?,
        updated_at: row.get(16)?,
        last_error: row.get(17)?,
        install_path: row.get(18)?,
        manifest,
        previous_manifest,
    })
}

pub(super) fn plugin_summary(
    conn: &Connection,
    runtime: &PluginRuntime,
    row: &PluginRow,
) -> Result<PluginSummary, String> {
    let grants = load_grants(conn, &row.id)?;
    let checks = load_capability_checks(conn, &row.id, None)?;
    let isolation = runtime.isolation_summary(&row.manifest);
    let runtime_state = if runtime.is_running(&row.id) {
        "running"
    } else {
        "stopped"
    };
    let last_probe_at = checks.values().map(|check| check.checked_at.clone()).max();
    Ok(PluginSummary {
        id: row.id.clone(),
        name: row.name.clone(),
        description: row.manifest.description.clone().unwrap_or_default(),
        version: row.version.clone(),
        adapter_contract_version: row.adapter_contract_version,
        plugin_type: row.manifest.plugin_type.as_str().to_string(),
        runtime_kind: row.runtime_kind.clone(),
        runtime_profile: row.runtime_profile.clone(),
        entry: row.entry.clone(),
        source: row.source.clone(),
        trust_level: row.trust_level.as_str().to_string(),
        status: row.status,
        enabled: row.enabled,
        runtime_state: runtime_state.to_string(),
        sandboxed: isolation.strong,
        isolation,
        manifest_hash: row.manifest_hash.clone(),
        install_path: row.install_path.clone(),
        installed_at: row.installed_at.clone(),
        updated_at: row.updated_at.clone(),
        last_error: row.last_error.clone(),
        previous_version: row
            .previous_manifest
            .as_ref()
            .map(|manifest| manifest.version.clone()),
        last_probe_at,
        permissions: permission_views(&row.manifest, &grants),
        capabilities: capability_views(&row.manifest, &checks),
    })
}

pub(super) fn load_grants(
    conn: &Connection,
    plugin_id: &str,
) -> Result<HashMap<String, bool>, String> {
    let mut statement = conn
        .prepare("SELECT permission, granted FROM plugin_grants WHERE plugin_id=?1")
        .map_err(|error| format!("无法读取插件权限：{error}"))?;
    let rows = statement
        .query_map([plugin_id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)? != 0))
        })
        .map_err(|error| format!("无法读取插件权限：{error}"))?;
    let mut grants = HashMap::new();
    for row in rows {
        let (permission, granted) = row.map_err(|error| format!("无法解析插件权限：{error}"))?;
        grants.insert(permission, granted);
    }
    Ok(grants)
}

pub(super) fn load_capability_checks(
    conn: &Connection,
    plugin_id: &str,
    account_ref: Option<&str>,
) -> Result<HashMap<ContentKind, CapabilityCheck>, String> {
    let map_row = |row: &rusqlite::Row<'_>| {
        let kind: String = row.get(0)?;
        let read: String = row.get(1)?;
        let publish: String = row.get(2)?;
        Ok((
            kind,
            read,
            publish,
            row.get::<_, Option<String>>(3)?,
            row.get::<_, String>(4)?,
        ))
    };
    let mut checks = HashMap::new();
    if let Some(account_ref) = account_ref {
        let mut statement = conn
            .prepare(
                "SELECT content_kind, read_state, publish_state, reason, checked_at
                 FROM plugin_capability_checks WHERE plugin_id=?1 AND account_ref=?2",
            )
            .map_err(|error| format!("无法读取能力探测结果：{error}"))?;
        let rows = statement
            .query_map(params![plugin_id, account_ref], map_row)
            .map_err(|error| format!("无法读取能力探测结果：{error}"))?;
        for row in rows {
            insert_capability_check(
                &mut checks,
                row.map_err(|error| format!("无法解析能力探测结果：{error}"))?,
            );
        }
    } else {
        let mut statement = conn
            .prepare(
                "SELECT content_kind, read_state, publish_state, reason, checked_at
                 FROM plugin_capability_checks WHERE plugin_id=?1",
            )
            .map_err(|error| format!("无法读取能力探测结果：{error}"))?;
        let rows = statement
            .query_map([plugin_id], map_row)
            .map_err(|error| format!("无法读取能力探测结果：{error}"))?;
        for row in rows {
            insert_capability_check(
                &mut checks,
                row.map_err(|error| format!("无法解析能力探测结果：{error}"))?,
            );
        }
    }
    Ok(checks)
}

fn insert_capability_check(
    checks: &mut HashMap<ContentKind, CapabilityCheck>,
    row: (String, String, String, Option<String>, String),
) {
    let (kind, read, publish, reason, checked_at) = row;
    let Some(kind) = ContentKind::parse(&kind) else {
        return;
    };
    if checks
        .get(&kind)
        .is_some_and(|existing| existing.checked_at >= checked_at)
    {
        return;
    }
    checks.insert(
        kind,
        CapabilityCheck {
            read: CapabilityLevel::parse(&read).unwrap_or(CapabilityLevel::Unavailable),
            publish: CapabilityLevel::parse(&publish).unwrap_or(CapabilityLevel::Unavailable),
            reason,
            checked_at,
        },
    );
}

pub(super) fn active_workspace(conn: &Connection) -> Option<PathBuf> {
    crate::workspace::settings::active_workspace(conn)
        .ok()
        .flatten()
}
