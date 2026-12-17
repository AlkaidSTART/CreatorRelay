use super::capabilities::{parse_probe_response, persist_probe, persist_unavailable};
use super::catalog::format_manifest_issues;
use super::events::{record_event, record_event_tx};
use super::permissions::{granted_set, migrate_grants, permissions_complete, status_after_review};
use super::repository::{active_workspace, load_grants, plugin_row, plugin_summary};
use super::{
    EMBEDDED_MANIFEST_SOURCES, PluginSourceKind, PluginStatus, PluginSummary,
    PluginUninstallResult, TrustLevel,
};
use crate::plugins::manifest::{SUPPORTED_ADAPTER_CONTRACT_VERSION, validate_manifest_json};
use crate::plugins::runtime::PluginRuntime;
use chrono::Utc;
use rusqlite::{Connection, params};
use serde_json::json;
use std::fs;

pub fn install_official_plugin(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
) -> Result<PluginSummary, String> {
    let source = EMBEDDED_MANIFEST_SOURCES
        .iter()
        .find_map(|raw| {
            let validation = validate_manifest_json(raw);
            validation
                .manifest
                .filter(|manifest| manifest.id == plugin_id)
                .map(|_| *raw)
        })
        .ok_or_else(|| format!("未找到官方适配器 `{plugin_id}`"))?;
    install_manifest(
        conn,
        runtime,
        source,
        PluginSourceKind::Bundled,
        TrustLevel::Official,
    )
}

pub fn install_manifest(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    raw: &str,
    source: PluginSourceKind,
    trust: TrustLevel,
) -> Result<PluginSummary, String> {
    let validation = validate_manifest_json(raw);
    if !validation.valid {
        return Err(format_manifest_issues(&validation));
    }
    let manifest = validation
        .manifest
        .ok_or_else(|| "Manifest 校验后没有可用对象".to_string())?;
    if plugin_row(conn, &manifest.id)?.is_some() {
        return Err(format!(
            "适配器 `{}` 已安装，请先卸载或使用版本更新",
            manifest.id
        ));
    }
    let isolation = runtime.isolation_summary(&manifest);
    if trust != TrustLevel::Official && !isolation.strong {
        return Err(
            "当前平台没有强隔离能力，不能安装或启用非官方第三方代码；只能安装官方适配器"
                .to_string(),
        );
    }

    let plugin_dir = runtime.plugin_directory(&manifest.id)?;
    fs::create_dir_all(&plugin_dir).map_err(|error| format!("无法创建插件目录：{error}"))?;
    fs::write(plugin_dir.join("manifest.json"), raw)
        .map_err(|error| format!("无法写入插件 Manifest：{error}"))?;
    if let Err(error) = fs::create_dir_all(runtime.plugin_data_directory(&manifest.id)?) {
        let _ = fs::remove_dir_all(&plugin_dir);
        return Err(format!("无法创建插件数据目录：{error}"));
    }

    let now = Utc::now().to_rfc3339();
    let manifest_hash = validation.manifest_hash.unwrap_or_default();
    let transaction = conn
        .transaction()
        .map_err(|error| format!("无法开始插件安装事务：{error}"))?;
    transaction
        .execute(
            "INSERT INTO plugins(
                id, name, version, adapter_contract_version, runtime_kind, runtime_profile,
                entry, source, trust_level, status, enabled, manifest_json, manifest_hash,
                previous_manifest_json, previous_manifest_hash, installed_at, updated_at,
                last_error, install_path
            ) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, ?11, ?12, NULL, NULL, ?13, ?13, NULL, ?14)",
            params![
                manifest.id,
                manifest.name,
                manifest.version,
                manifest.adapter_contract_version,
                manifest.runtime.kind.as_str(),
                manifest.runtime.profile,
                manifest.entry,
                source.as_str(),
                trust.as_str(),
                PluginStatus::ReviewRequired.as_str(),
                raw,
                manifest_hash,
                now,
                plugin_dir.to_string_lossy().to_string(),
            ],
        )
        .map_err(|error| format!("无法写入插件注册表：{error}"))?;
    record_event_tx(
        &transaction,
        &manifest.id,
        &manifest.version,
        "INSTALLED",
        &format!(
            "source={} trust={} contract={}",
            source.as_str(),
            trust.as_str(),
            manifest.adapter_contract_version
        ),
    )?;
    transaction
        .commit()
        .map_err(|error| format!("无法提交插件安装：{error}"))?;
    let row = plugin_row(conn, &manifest.id)?.ok_or_else(|| "安装后未找到插件记录".to_string())?;
    plugin_summary(conn, runtime, &row)
}

pub fn update_plugin_manifest(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    raw: &str,
) -> Result<PluginSummary, String> {
    let validation = validate_manifest_json(raw);
    if !validation.valid {
        return Err(format_manifest_issues(&validation));
    }
    let manifest = validation
        .manifest
        .ok_or_else(|| "Manifest 校验后没有可用对象".to_string())?;
    let current = plugin_row(conn, &manifest.id)?
        .ok_or_else(|| format!("适配器 `{}` 尚未安装", manifest.id))?;
    if current.enabled || current.status == PluginStatus::Enabled {
        return Err("请先禁用适配器再更新或回退版本".to_string());
    }
    let plugin_dir = runtime.plugin_directory(&manifest.id)?;
    fs::write(plugin_dir.join("manifest.json"), raw)
        .map_err(|error| format!("无法写入新版本 Manifest：{error}"))?;
    migrate_grants(conn, &manifest.id, &current.manifest, &manifest)?;
    let now = Utc::now().to_rfc3339();
    let status = status_after_review(conn, &manifest)?;
    conn.execute(
        "UPDATE plugins SET
            name=?1, version=?2, adapter_contract_version=?3, runtime_kind=?4, runtime_profile=?5,
            entry=?6, status=?7, enabled=0, manifest_json=?8, manifest_hash=?9,
            previous_manifest_json=?10, previous_manifest_hash=?11, updated_at=?12, last_error=NULL
         WHERE id=?13",
        params![
            manifest.name,
            manifest.version,
            manifest.adapter_contract_version,
            manifest.runtime.kind.as_str(),
            manifest.runtime.profile,
            manifest.entry,
            status.as_str(),
            raw,
            validation.manifest_hash.unwrap_or_default(),
            current.manifest_json,
            current.manifest_hash,
            now,
            manifest.id,
        ],
    )
    .map_err(|error| format!("无法更新插件注册表：{error}"))?;
    record_event(
        conn,
        &manifest.id,
        &manifest.version,
        "VERSION_CHANGED",
        &format!(
            "from={} to={} contract={}",
            current.version, manifest.version, manifest.adapter_contract_version
        ),
    )?;
    let row = plugin_row(conn, &manifest.id)?.ok_or_else(|| "更新后未找到插件记录".to_string())?;
    plugin_summary(conn, runtime, &row)
}

pub fn rollback_plugin(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
) -> Result<PluginSummary, String> {
    let current =
        plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    if current.enabled || current.status == PluginStatus::Enabled {
        return Err("请先禁用适配器再回退版本".to_string());
    }
    let previous_json = current
        .previous_manifest_json
        .clone()
        .ok_or_else(|| "没有可回退的上一个版本".to_string())?;
    let validation = validate_manifest_json(&previous_json);
    if !validation.valid {
        return Err(format_manifest_issues(&validation));
    }
    let previous_manifest = validation
        .manifest
        .ok_or_else(|| "回退 Manifest 无效".to_string())?;
    if previous_manifest.id != current.id {
        return Err("回退 Manifest 的 id 与当前插件不一致".to_string());
    }
    let plugin_dir = runtime.plugin_directory(plugin_id)?;
    fs::write(plugin_dir.join("manifest.json"), &previous_json)
        .map_err(|error| format!("无法写入回退 Manifest：{error}"))?;
    migrate_grants(conn, plugin_id, &current.manifest, &previous_manifest)?;
    let now = Utc::now().to_rfc3339();
    let status = status_after_review(conn, &previous_manifest)?;
    conn.execute(
        "UPDATE plugins SET
            name=?1, version=?2, adapter_contract_version=?3, runtime_kind=?4, runtime_profile=?5,
            entry=?6, status=?7, enabled=0, manifest_json=?8, manifest_hash=?9,
            previous_manifest_json=?10, previous_manifest_hash=?11, updated_at=?12, last_error=NULL
         WHERE id=?13",
        params![
            previous_manifest.name,
            previous_manifest.version,
            previous_manifest.adapter_contract_version,
            previous_manifest.runtime.kind.as_str(),
            previous_manifest.runtime.profile,
            previous_manifest.entry,
            status.as_str(),
            previous_json,
            validation.manifest_hash.unwrap_or_default(),
            current.manifest_json,
            current.manifest_hash,
            now,
            plugin_id,
        ],
    )
    .map_err(|error| format!("无法回退插件注册表：{error}"))?;
    record_event(
        conn,
        plugin_id,
        &previous_manifest.version,
        "ROLLED_BACK",
        &format!(
            "from={} to={} contract={} grants=intersection-only",
            current.version, previous_manifest.version, previous_manifest.adapter_contract_version
        ),
    )?;
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| "回退后未找到插件记录".to_string())?;
    plugin_summary(conn, runtime, &row)
}

pub fn enable_plugin(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
) -> Result<PluginSummary, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    if row.status == PluginStatus::Enabled && runtime.is_running(plugin_id) {
        return plugin_summary(conn, runtime, &row);
    }
    if row.adapter_contract_version != SUPPORTED_ADAPTER_CONTRACT_VERSION
        || row.manifest.adapter_contract_version != SUPPORTED_ADAPTER_CONTRACT_VERSION
    {
        return Err(format!(
            "Adapter 合约版本 {} 不受支持；当前支持 {}",
            row.adapter_contract_version, SUPPORTED_ADAPTER_CONTRACT_VERSION
        ));
    }
    let grants = load_grants(conn, plugin_id)?;
    if !permissions_complete(&row.manifest, &grants) {
        return Err("请先完成全部权限审查".to_string());
    }
    let missing_required = row
        .manifest
        .permissions
        .iter()
        .filter(|permission| permission.required)
        .filter(|permission| grants.get(&permission.id) != Some(&true))
        .map(|permission| permission.id.clone())
        .collect::<Vec<_>>();
    if !missing_required.is_empty() {
        return Err(format!(
            "必需权限未授权，不能启用：{}",
            missing_required.join("、")
        ));
    }
    let isolation = runtime.isolation_summary(&row.manifest);
    if row.trust_level != TrustLevel::Official && !isolation.strong {
        return Err("当前平台没有强隔离，不能启用非官方适配器".to_string());
    }

    runtime.ensure_running(&row.manifest, &granted_set(&grants))?;
    let workspace = active_workspace(conn);
    let probe = runtime.request(
        &row.manifest,
        "probe",
        json!({ "accountRef": "fixture-image-text", "requestHostAccess": true }),
        &granted_set(&grants),
        workspace,
        Some("fixture-image-text".to_string()),
    );
    let checked_at = Utc::now().to_rfc3339();
    match probe.and_then(|value| parse_probe_response(&row.manifest, value, &checked_at)) {
        Ok(parsed) => {
            persist_probe(conn, plugin_id, &parsed)?;
            conn.execute(
                "UPDATE plugins SET status=?1, enabled=1, last_error=NULL, updated_at=?2 WHERE id=?3",
                params![PluginStatus::Enabled.as_str(), Utc::now().to_rfc3339(), plugin_id],
            )
            .map_err(|error| format!("无法更新插件启用状态：{error}"))?;
            record_event(
                conn,
                plugin_id,
                &row.version,
                "ENABLED",
                &format!(
                    "contract={} isolation={} account={}",
                    row.manifest.adapter_contract_version, isolation.mode, parsed.account_ref
                ),
            )?;
            let row = plugin_row(conn, plugin_id)?.ok_or_else(|| "启用后未找到插件".to_string())?;
            plugin_summary(conn, runtime, &row)
        }
        Err(error) => {
            runtime.stop(plugin_id);
            persist_unavailable(conn, plugin_id, "fixture-image-text", &error, &checked_at)?;
            conn.execute(
                "UPDATE plugins SET status=?1, enabled=1, last_error=?2, updated_at=?3 WHERE id=?4",
                params![
                    PluginStatus::Error.as_str(),
                    error,
                    Utc::now().to_rfc3339(),
                    plugin_id
                ],
            )
            .map_err(|db_error| format!("无法记录插件启用失败：{db_error}"))?;
            record_event(conn, plugin_id, &row.version, "ENABLE_FAILED", &error)?;
            Err(error)
        }
    }
}

pub fn disable_plugin(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
) -> Result<PluginSummary, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    runtime.stop(plugin_id);
    conn.execute(
        "UPDATE plugins SET status=?1, enabled=0, updated_at=?2 WHERE id=?3",
        params![
            PluginStatus::Disabled.as_str(),
            Utc::now().to_rfc3339(),
            plugin_id
        ],
    )
    .map_err(|error| format!("无法停用插件：{error}"))?;
    record_event(conn, plugin_id, &row.version, "DISABLED", "process stopped")?;
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| "停用后未找到插件".to_string())?;
    plugin_summary(conn, runtime, &row)
}

pub fn restart_plugin(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
) -> Result<PluginSummary, String> {
    runtime.stop(plugin_id);
    enable_plugin(conn, runtime, plugin_id)
}

pub fn uninstall_plugin(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    delete_plugin_data: bool,
) -> Result<PluginUninstallResult, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    runtime.stop(plugin_id);
    let plugin_dir = runtime.plugin_directory(plugin_id)?;
    let data_dir = runtime.plugin_data_directory(plugin_id)?;
    if plugin_dir.exists() {
        fs::remove_dir_all(&plugin_dir).map_err(|error| format!("无法删除插件文件：{error}"))?;
    }
    let deleted_data = if delete_plugin_data && data_dir.exists() {
        fs::remove_dir_all(&data_dir).map_err(|error| format!("无法删除插件数据：{error}"))?;
        true
    } else {
        false
    };
    record_event(
        conn,
        plugin_id,
        &row.version,
        "UNINSTALLED",
        &format!("deleteData={delete_plugin_data}"),
    )?;
    conn.execute("DELETE FROM plugins WHERE id=?1", [plugin_id])
        .map_err(|error| format!("无法删除插件注册记录：{error}"))?;
    let retained_events: u64 =
        conn.query_row(
            "SELECT COUNT(*) FROM plugin_events WHERE plugin_id=?1",
            [plugin_id],
            |row| row.get::<_, i64>(0),
        )
        .map_err(|error| format!("无法读取插件审计事件：{error}"))? as u64;
    Ok(PluginUninstallResult {
        plugin_id: plugin_id.to_string(),
        deleted_plugin_files: true,
        deleted_plugin_data: deleted_data,
        retained_events,
        message: if delete_plugin_data {
            "已卸载插件并删除插件数据；审计事件保留".to_string()
        } else {
            "已卸载插件；插件数据按确认规则保留，审计事件保留".to_string()
        },
    })
}
