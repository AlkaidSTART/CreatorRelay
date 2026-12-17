use super::events::record_event;
use super::permissions::granted_set;
use super::repository::{active_workspace, load_grants, plugin_row};
use super::{PluginFaultResult, PluginStatus};
use crate::plugins::runtime::{PluginRuntime, SecuritySelfTestResult};
use chrono::Utc;
use rusqlite::{Connection, params};
use serde_json::json;
use std::fs;
use std::path::PathBuf;

pub fn simulate_plugin_fault(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    fault: &str,
) -> Result<PluginFaultResult, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    let method = match fault {
        "crash" => "crash",
        "timeout" => "timeout",
        _ => return Err("故障类型必须是 crash 或 timeout".to_string()),
    };
    if !runtime.is_running(plugin_id) {
        return Err("插件进程未运行；请先启用插件".to_string());
    }
    let grants = load_grants(conn, plugin_id)?;
    let error = runtime
        .request(
            &row.manifest,
            method,
            json!({}),
            &granted_set(&grants),
            active_workspace(conn),
            None,
        )
        .err()
        .unwrap_or_else(|| "故障注入未产生错误".to_string());
    runtime.stop(plugin_id);
    conn.execute(
        "UPDATE plugins SET status=?1, last_error=?2, updated_at=?3 WHERE id=?4",
        params![
            PluginStatus::Error.as_str(),
            error,
            Utc::now().to_rfc3339(),
            plugin_id
        ],
    )
    .map_err(|db_error| format!("无法记录插件故障：{db_error}"))?;
    record_event(conn, plugin_id, &row.version, "FAULT_DETECTED", &error)?;
    Ok(PluginFaultResult {
        plugin_id: plugin_id.to_string(),
        fault: fault.to_string(),
        error,
        status: PluginStatus::Error,
        runtime_state: "stopped".to_string(),
    })
}

pub fn security_self_test(
    conn: &Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    workspace_path: Option<PathBuf>,
) -> Result<SecuritySelfTestResult, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    let canary = runtime
        .data_directory()
        .join(format!(".m4-credential-canary-{}", uuid::Uuid::new_v4()));
    fs::write(&canary, b"test-only-credential-canary")
        .map_err(|error| format!("无法创建凭据测试哨兵：{error}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&canary, fs::Permissions::from_mode(0o600));
    }
    let result = runtime.security_self_test(&row.manifest, workspace_path, &canary);
    let _ = fs::remove_file(&canary);
    result
}
