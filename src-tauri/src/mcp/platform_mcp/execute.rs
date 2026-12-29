mod account;
mod analytics;
mod cursor;
mod media;
mod publish;
mod schema;
mod works;

use super::*;
use crate::browser_bridge::BrowserBridge;
use crate::mcp::outcome::{CoreToolExecution, success_result};
use crate::mcp::{McpCallError, McpFieldError};
use crate::plugins::PluginRuntime;
use crate::{content, operations, platforms};
use rusqlite::Connection;
use std::path::Path;

use account::execute_account;
use analytics::execute_analytics;
use media::execute_media_stage;
pub(super) use media::stage_url;
pub(super) use publish::validate_draft_button;
use publish::{execute_publish_submit, execute_publish_validate};
use schema::profile_summary;
use works::{execute_work_changes, execute_work_get, execute_work_list, execute_work_sync};

pub(crate) fn execute_platform_tool(
    conn: &mut Connection,
    runtime: &PluginRuntime,
    workspace: &Path,
    tool_name: &str,
    arguments: &Value,
    browser_bridge: Option<&BrowserBridge>,
) -> Result<CoreToolExecution, McpCallError> {
    let Some((profile, tool)) = find_platform_tool(tool_name) else {
        return Err(McpCallError {
            code: "TOOL_NOT_FOUND".to_string(),
            message: format!("未注册平台工具：{tool_name}"),
            field_errors: Vec::new(),
        });
    };
    match tool.kind {
        PlatformToolKind::VisibleWorks => {
            let data = browser_bridge
                .ok_or("需要桌面浏览器".to_owned())
                .and_then(|b| b.links(&profile.platform_id))
                .and_then(|page| live::works(&profile, page))
                .map_err(|message| McpCallError {
                    code: format!("{}_WORKS_FAILED", profile.platform_id.to_ascii_uppercase()),
                    message,
                    field_errors: vec![],
                })?;
            Ok(success_result(data))
        }
        PlatformToolKind::CreatorOverview => {
            let data = browser_bridge
                .ok_or("需要桌面浏览器".to_string())
                .and_then(|b| b.read_current_page(&profile.platform_id))
                .and_then(|page| live::overview(&profile, page))
                .map_err(|message| McpCallError {
                    code: format!(
                        "{}_OVERVIEW_FAILED",
                        profile.platform_id.to_ascii_uppercase()
                    ),
                    message,
                    field_errors: vec![],
                })?;
            Ok(success_result(data))
        }
        PlatformToolKind::AccountInfo => execute_account(&profile, conn, arguments),
        PlatformToolKind::WorkList => execute_work_list(&profile, conn, arguments),
        PlatformToolKind::WorkGet => execute_work_get(&profile, conn, arguments),
        PlatformToolKind::WorkChanges => execute_work_changes(&profile, conn, arguments),
        PlatformToolKind::WorkSync => execute_work_sync(&profile, conn, runtime, arguments),
        PlatformToolKind::AnalyticsTrend => execute_analytics(&profile, conn, arguments),
        PlatformToolKind::PublishValidate => {
            execute_publish_validate(&profile, workspace, arguments)
        }
        PlatformToolKind::MediaStage => {
            execute_media_stage(&profile, conn, workspace, arguments, browser_bridge)
        }
        PlatformToolKind::PublishSubmit => {
            execute_publish_submit(&profile, arguments, browser_bridge)
        }
    }
}

pub(crate) fn preview_platform_tool(
    conn: &Connection,
    workspace: &Path,
    tool_name: &str,
    arguments: &Value,
) -> Result<Value, Vec<McpFieldError>> {
    let Some((profile, tool)) = find_platform_tool(tool_name) else {
        return Err(vec![McpFieldError {
            path: "toolName".to_string(),
            message: "平台工具不存在".to_string(),
        }]);
    };
    let mut preview = json!({
        "platformId": profile.platform_id,
        "platformName": profile.platform_name,
        "toolKind": tool.kind,
        "arguments": arguments,
    });
    match tool.kind {
        PlatformToolKind::WorkSync => {
            let account_id = arguments
                .get("accountId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let account = platforms::list_accounts(conn)
                .map_err(|error| {
                    vec![McpFieldError {
                        path: "accountId".to_string(),
                        message: error,
                    }]
                })?
                .into_iter()
                .find(|account| account.id == account_id)
                .ok_or_else(|| {
                    vec![McpFieldError {
                        path: "accountId".to_string(),
                        message: "账号不存在".to_string(),
                    }]
                })?;
            preview["account"] = json!({
                "id": account.id,
                "alias": account.alias,
                "status": account.status,
            });
            preview["adapterId"] = arguments.get("adapterId").cloned().unwrap_or(Value::Null);
            preview["networkRequest"] = json!(true);
        }
        PlatformToolKind::MediaStage => {
            let content_id = arguments
                .get("contentId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let package =
                content::read_content_package(workspace, content_id).map_err(|error| {
                    vec![McpFieldError {
                        path: "contentId".to_string(),
                        message: error,
                    }]
                })?;
            preview["content"] = json!({
                "id": package.manifest.id,
                "title": package.manifest.title,
                "kind": package.manifest.kind,
                "version": package.content_version,
                "mediaCount": package.manifest.media.len(),
                "hasCover": package.manifest.cover.is_some(),
            });
            preview["publishUrl"] = json!(stage_url(&profile, package.manifest.kind).map_err(
                |message| vec![McpFieldError {
                    path: "contentId".into(),
                    message
                }]
            )?);
            preview["operation"] = json!(
                "open isolated browser, attach local files, fill title/body; do not click save or publish"
            );
        }
        PlatformToolKind::PublishSubmit => {
            validate_draft_button(&profile, arguments).map_err(|e| vec![e])?;
            if arguments.get("mode").and_then(Value::as_str) == Some("publish")
                && arguments
                    .get("confirmFinalPublish")
                    .and_then(Value::as_bool)
                    != Some(true)
            {
                return Err(vec![McpFieldError {
                    path: "confirmFinalPublish".to_string(),
                    message: "publish 模式必须设置为 true".to_string(),
                }]);
            }
            preview["mode"] = arguments.get("mode").cloned().unwrap_or(Value::Null);
            preview["buttonLabel"] = arguments.get("buttonLabel").cloned().unwrap_or(Value::Null);
            preview["risk"] = if arguments.get("mode").and_then(Value::as_str) == Some("publish") {
                json!("最终公开发布内容；点击后不能由 CreatorRelay 自动撤销")
            } else {
                json!("保存草稿；可能与平台现有草稿发生覆盖或重复")
            };
        }
        _ => {}
    }
    Ok(preview)
}

pub(crate) fn platform_tool_effects(tool_name: &str) -> Vec<String> {
    let Some((profile, tool)) = find_platform_tool(tool_name) else {
        return vec!["执行平台工具".to_string()];
    };
    match tool.kind {
        PlatformToolKind::VisibleWorks => {
            vec![format!(
                "向 MCP 调用方返回当前{}页面可见的作品标题、链接和标识",
                profile.platform_name
            )]
        }
        PlatformToolKind::CreatorOverview => {
            vec![format!(
                "向 MCP 调用方返回当前{}页面可见的统计指标",
                profile.platform_name
            )]
        }
        PlatformToolKind::WorkSync => vec![
            "通过指定 Adapter 向外部平台发起作品与指标同步请求".to_string(),
            "导入/更新本地 external_works 与 metric_snapshots；失败不会自动重复".to_string(),
        ],
        PlatformToolKind::MediaStage => vec![
            "在 CreatorRelay 隔离 Chrome 中打开平台官方发布页".to_string(),
            "向平台上传本地内容包媒体并填写标题、正文、标签".to_string(),
            "不会点击保存草稿或最终发布；仍需人工核对后单独确认提交".to_string(),
        ],
        PlatformToolKind::PublishSubmit => vec![
            "在隔离 Chrome 页面点击一个精确匹配且启用的按钮".to_string(),
            "publish 模式会最终公开发布；creatorrelay 不会自动重试或撤销".to_string(),
            "执行前必须核对账号、标题、正文、媒体顺序、封面和可见范围".to_string(),
        ],
        _ => vec!["读取或处理平台结构化数据".to_string()],
    }
}
