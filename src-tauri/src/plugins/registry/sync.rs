use super::permissions::granted_set;
use super::repository::{active_workspace, load_grants, plugin_row};
use super::{
    AdapterOperationError, AdapterSyncMetric, AdapterSyncOutput, AdapterSyncWork, PluginStatus,
};
use crate::plugins::manifest::ContentKind;
use crate::plugins::runtime::PluginRuntime;
use rusqlite::Connection;
use serde_json::{Value, json};

pub fn execute_plugin_sync(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    account_ref: &str,
    as_of: Option<&str>,
    cursor: Option<&str>,
) -> Result<AdapterSyncOutput, AdapterOperationError> {
    let row = plugin_row(conn, plugin_id)
        .map_err(|message| AdapterOperationError {
            code: "PLUGIN_LOOKUP_FAILED".to_string(),
            message,
            uncertain: false,
        })?
        .ok_or_else(|| AdapterOperationError {
            code: "PLUGIN_NOT_FOUND".to_string(),
            message: format!("未找到插件 `{plugin_id}`"),
            uncertain: false,
        })?;
    if row.status != PluginStatus::Enabled || !runtime.is_running(plugin_id) {
        return Err(AdapterOperationError {
            code: "PLUGIN_NOT_ENABLED".to_string(),
            message: "插件未启用，不能执行平台作品同步".to_string(),
            uncertain: false,
        });
    }
    let grants = load_grants(conn, plugin_id).map_err(|message| AdapterOperationError {
        code: "PLUGIN_GRANTS_FAILED".to_string(),
        message,
        uncertain: false,
    })?;
    let value = runtime
        .request(
            &row.manifest,
            "syncWorks",
            json!({ "accountRef": account_ref, "asOf": as_of, "cursor": cursor }),
            &granted_set(&grants),
            active_workspace(conn),
            Some(account_ref.to_string()),
        )
        .map_err(|message| {
            let uncertain = message.contains("超时");
            let account_invalid = message.starts_with("AUTH_EXPIRED");
            AdapterOperationError {
                code: if uncertain {
                    "SYNC_UNCERTAIN".to_string()
                } else if account_invalid {
                    "AUTH_EXPIRED".to_string()
                } else {
                    "ADAPTER_SYNC_FAILED".to_string()
                },
                message,
                uncertain,
            }
        })?;
    parse_adapter_sync_output(&value).map_err(|message| AdapterOperationError {
        code: "INVALID_ADAPTER_RESPONSE".to_string(),
        message,
        uncertain: false,
    })
}

fn parse_adapter_sync_output(value: &Value) -> Result<AdapterSyncOutput, String> {
    let works = value
        .get("works")
        .and_then(Value::as_array)
        .ok_or_else(|| "Adapter 同步结果缺少 works 数组".to_string())?;
    let mut parsed = Vec::new();
    for (index, work) in works.iter().enumerate() {
        let external_id = work
            .get("externalId")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| format!("works[{index}] 缺少 externalId"))?
            .to_string();
        let title = work
            .get("title")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| format!("works[{index}] 缺少 title"))?
            .to_string();
        let content_type = work
            .get("contentType")
            .and_then(Value::as_str)
            .unwrap_or("unknown")
            .to_string();
        let content_kind = work
            .get("contentKind")
            .and_then(Value::as_str)
            .and_then(ContentKind::parse);
        let raw_fields = work.get("rawFields").cloned().unwrap_or_else(|| json!({}));
        if !raw_fields.is_object() {
            return Err(format!("works[{index}].rawFields 必须是 JSON 对象"));
        }
        let published_at = work
            .get("publishedAt")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| format!("works[{index}] 缺少 publishedAt"))?
            .to_string();
        let metrics = work
            .get("metrics")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(|metric| {
                        let name = metric.get("name").and_then(Value::as_str)?.to_string();
                        let value = metric.get("value").and_then(Value::as_f64)?;
                        Some(AdapterSyncMetric {
                            name,
                            value,
                            unit: metric
                                .get("unit")
                                .and_then(Value::as_str)
                                .unwrap_or("")
                                .to_string(),
                            definition: metric
                                .get("definition")
                                .and_then(Value::as_str)
                                .unwrap_or("")
                                .to_string(),
                        })
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        parsed.push(AdapterSyncWork {
            external_id,
            title,
            content_type,
            content_kind,
            raw_fields,
            url: work.get("url").and_then(Value::as_str).map(str::to_string),
            published_at,
            captured_at: work
                .get("capturedAt")
                .and_then(Value::as_str)
                .map(str::to_string),
            metrics,
        });
    }
    let errors = value
        .get("errors")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let next_cursor = value
        .get("nextCursor")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .map(str::to_string);
    Ok(AdapterSyncOutput {
        works: parsed,
        errors,
        next_cursor,
    })
}
