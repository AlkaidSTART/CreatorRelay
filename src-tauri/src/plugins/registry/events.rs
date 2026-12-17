use super::PluginEvent;
use chrono::Utc;
use rusqlite::{Connection, params};

pub fn list_plugin_events(
    conn: &Connection,
    plugin_id: Option<&str>,
    limit: Option<usize>,
) -> Result<Vec<PluginEvent>, String> {
    let limit = limit.unwrap_or(100).clamp(1, 500) as i64;
    let mut statement = if plugin_id.is_some() {
        conn.prepare(
            "SELECT id, plugin_id, plugin_version, action, detail, created_at
             FROM plugin_events WHERE plugin_id=?1 ORDER BY id DESC LIMIT ?2",
        )
        .map_err(|error| format!("无法读取插件事件：{error}"))?
    } else {
        conn.prepare(
            "SELECT id, plugin_id, plugin_version, action, detail, created_at
             FROM plugin_events ORDER BY id DESC LIMIT ?1",
        )
        .map_err(|error| format!("无法读取插件事件：{error}"))?
    };
    let map_row = |row: &rusqlite::Row<'_>| {
        Ok(PluginEvent {
            id: row.get(0)?,
            plugin_id: row.get(1)?,
            plugin_version: row.get(2)?,
            action: row.get(3)?,
            detail: row.get(4)?,
            created_at: row.get(5)?,
        })
    };
    let rows = if let Some(plugin_id) = plugin_id {
        statement.query_map(params![plugin_id, limit], map_row)
    } else {
        statement.query_map(params![limit], map_row)
    }
    .map_err(|error| format!("无法读取插件事件：{error}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("无法解析插件事件：{error}"))
}

pub(super) fn record_event(
    conn: &Connection,
    plugin_id: &str,
    plugin_version: &str,
    action: &str,
    detail: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO plugin_events(plugin_id, plugin_version, action, detail, created_at)
         VALUES(?1, ?2, ?3, ?4, ?5)",
        params![
            plugin_id,
            plugin_version,
            action,
            detail,
            Utc::now().to_rfc3339()
        ],
    )
    .map_err(|error| format!("无法写入插件事件：{error}"))?;
    Ok(())
}

pub(super) fn record_event_tx(
    conn: &rusqlite::Transaction<'_>,
    plugin_id: &str,
    plugin_version: &str,
    action: &str,
    detail: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO plugin_events(plugin_id, plugin_version, action, detail, created_at)
         VALUES(?1, ?2, ?3, ?4, ?5)",
        params![
            plugin_id,
            plugin_version,
            action,
            detail,
            Utc::now().to_rfc3339()
        ],
    )
    .map_err(|error| format!("无法写入插件事件：{error}"))?;
    Ok(())
}
