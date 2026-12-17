use super::permissions::granted_set;
use super::repository::{active_workspace, load_capability_checks, load_grants, plugin_row};
use super::{
    AdapterOperationError, AdapterPublishOutput, PluginCapabilityStatus,
    PluginPublishValidationResult, PluginStatus, probe_plugin_capabilities,
};
use crate::plugins::manifest::{CapabilityLevel, ContentKind};
use crate::plugins::publish::{
    PublishInput, PublishIssue, publish_payload_self_check, validate_publish_payload,
};
use crate::plugins::runtime::PluginRuntime;
use rusqlite::Connection;
use serde_json::{Value, json};

pub fn validate_plugin_publish_input(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    account_ref: Option<String>,
    input: &PublishInput,
) -> Result<PluginPublishValidationResult, String> {
    let payload = validate_publish_payload(input);
    if !payload.ok {
        return Ok(PluginPublishValidationResult {
            ok: false,
            payload,
            capability: None,
            adapter_checked: false,
            adapter_message: None,
        });
    }
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    let account_ref = account_ref.unwrap_or_else(|| "fixture-image-text".to_string());
    let mut checks = load_capability_checks(conn, plugin_id, Some(&account_ref))?;
    if !checks.contains_key(&input.content_kind) {
        let _ = probe_plugin_capabilities(conn, runtime, plugin_id, Some(account_ref.clone()))?;
        checks = load_capability_checks(conn, plugin_id, Some(&account_ref))?;
    }
    let Some(check) = checks.get(&input.content_kind).cloned() else {
        return Ok(PluginPublishValidationResult {
            ok: false,
            payload,
            capability: Some(CapabilityLevel::Unavailable),
            adapter_checked: false,
            adapter_message: Some("适配器未返回该形态的能力状态".to_string()),
        });
    };
    if !check.publish.can_publish() {
        let mut payload_with_capability = payload;
        payload_with_capability.issues.push(PublishIssue {
            field: "contentKind".to_string(),
            code: "capability_not_available".to_string(),
            message: format!(
                "适配器对该账号的{}发布能力为 {}，Core 已拒绝调用平台",
                input.content_kind.label(),
                check.publish.as_str()
            ),
        });
        payload_with_capability.ok = false;
        return Ok(PluginPublishValidationResult {
            ok: false,
            payload: payload_with_capability,
            capability: Some(check.publish),
            adapter_checked: false,
            adapter_message: check.reason,
        });
    }
    if row.status != PluginStatus::Enabled || !runtime.is_running(plugin_id) {
        return Ok(PluginPublishValidationResult {
            ok: false,
            payload,
            capability: Some(check.publish),
            adapter_checked: false,
            adapter_message: Some("插件未启用，不能调用 Adapter 预检".to_string()),
        });
    }
    let grants = load_grants(conn, plugin_id)?;
    let adapter_result = runtime.request(
        &row.manifest,
        "validatePublish",
        json!({ "input": input }),
        &granted_set(&grants),
        active_workspace(conn),
        Some(account_ref),
    );
    match adapter_result {
        Ok(value) => Ok(PluginPublishValidationResult {
            ok: true,
            payload,
            capability: Some(check.publish),
            adapter_checked: true,
            adapter_message: value
                .get("message")
                .and_then(Value::as_str)
                .map(str::to_string),
        }),
        Err(error) => {
            let mut payload_with_error = payload;
            payload_with_error.ok = false;
            payload_with_error.issues.push(PublishIssue {
                field: "adapter".to_string(),
                code: "adapter_rejected".to_string(),
                message: error.clone(),
            });
            Ok(PluginPublishValidationResult {
                ok: false,
                payload: payload_with_error,
                capability: Some(check.publish),
                adapter_checked: true,
                adapter_message: Some(error),
            })
        }
    }
}

pub fn plugin_publish_capability(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    account_ref: &str,
    content_kind: ContentKind,
) -> Result<PluginCapabilityStatus, String> {
    let row = plugin_row(conn, plugin_id)?.ok_or_else(|| format!("未找到插件 `{plugin_id}`"))?;
    let mut checks = load_capability_checks(conn, plugin_id, Some(account_ref))?;
    if !checks.contains_key(&content_kind) {
        let _ = probe_plugin_capabilities(conn, runtime, plugin_id, Some(account_ref.to_string()))?;
        checks = load_capability_checks(conn, plugin_id, Some(account_ref))?;
    }
    let check = checks.get(&content_kind);
    let declaration = row.manifest.capability(content_kind);
    Ok(PluginCapabilityStatus {
        level: check
            .map(|check| check.publish)
            .or_else(|| declaration.map(|item| item.publish))
            .unwrap_or(CapabilityLevel::Unavailable),
        reason: check
            .and_then(|check| check.reason.clone())
            .or_else(|| declaration.and_then(|item| item.note.clone())),
        checked_at: check.map(|check| check.checked_at.clone()),
    })
}

pub fn execute_plugin_publish(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    plugin_id: &str,
    account_ref: &str,
    input: &PublishInput,
) -> Result<AdapterPublishOutput, AdapterOperationError> {
    let validation = validate_plugin_publish_input(
        conn,
        runtime,
        plugin_id,
        Some(account_ref.to_string()),
        input,
    )
    .map_err(|message| AdapterOperationError {
        code: "ADAPTER_PREFLIGHT_FAILED".to_string(),
        message,
        uncertain: false,
    })?;
    if !validation.ok {
        return Err(AdapterOperationError {
            code: validation
                .payload
                .issues
                .first()
                .map(|issue| issue.code.clone())
                .unwrap_or_else(|| "ADAPTER_REJECTED".to_string()),
            message: validation
                .adapter_message
                .or_else(|| {
                    validation
                        .payload
                        .issues
                        .first()
                        .map(|issue| issue.message.clone())
                })
                .unwrap_or_else(|| "Adapter 拒绝发布载荷".to_string()),
            uncertain: false,
        });
    }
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
            message: "插件未启用，不能执行外部发布".to_string(),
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
            "publish",
            json!({ "input": input }),
            &granted_set(&grants),
            active_workspace(conn),
            Some(account_ref.to_string()),
        )
        .map_err(|message| {
            let uncertain = message.contains("超时");
            AdapterOperationError {
                code: if uncertain {
                    "RESULT_UNCERTAIN".to_string()
                } else {
                    "ADAPTER_PUBLISH_FAILED".to_string()
                },
                message,
                uncertain,
            }
        })?;
    parse_adapter_publish_output(&value, input.content_kind).map_err(|message| {
        AdapterOperationError {
            code: "INVALID_ADAPTER_RESPONSE".to_string(),
            message,
            uncertain: true,
        }
    })
}

fn parse_adapter_publish_output(
    value: &Value,
    content_kind: ContentKind,
) -> Result<AdapterPublishOutput, String> {
    let external_id = value
        .get("externalId")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| "Adapter 发布结果缺少 externalId".to_string())?
        .to_string();
    let returned_kind = value
        .get("contentKind")
        .and_then(Value::as_str)
        .and_then(ContentKind::parse)
        .ok_or_else(|| "Adapter 发布结果缺少有效 contentKind".to_string())?;
    if returned_kind != content_kind {
        return Err(format!(
            "Adapter 发布结果内容形态不一致：期望 {}，实际 {}",
            content_kind.as_str(),
            returned_kind.as_str()
        ));
    }
    let media_order = value
        .get("submittedMedia")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item.get("order").and_then(Value::as_u64))
                .filter_map(|order| u32::try_from(order).ok())
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let cover_asset_id = value
        .get("submittedCover")
        .and_then(|cover| cover.get("assetId"))
        .and_then(Value::as_str)
        .map(str::to_string);
    Ok(AdapterPublishOutput {
        external_id,
        external_url: value
            .get("externalUrl")
            .and_then(Value::as_str)
            .map(str::to_string),
        content_kind,
        media_order,
        cover_asset_id,
    })
}

pub fn payload_self_check() -> Vec<crate::plugins::publish::PublishPayloadCheckResult> {
    publish_payload_self_check()
}
