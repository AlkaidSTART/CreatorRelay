//! Desktop-only MCP surface. Mutating page primitives stay internal to authorized platform workflows.
use super::content_tools::field_error;
use super::outcome::CoreToolExecution;
use super::schema::{object_schema, tool};
use super::*;
use crate::browser_bridge::BrowserBridge;

pub(super) fn handles(name: &str) -> bool {
    matches!(
        name,
        "creator_extension_status"
            | "creator_extension_request"
            | "creator_browser_status"
            | "creator_browser_open"
            | "creator_browser_read_page"
            | "creator_browser_wait"
            | "creator_browser_scroll"
            | "creator_browser_screenshot"
    )
}
pub(super) fn definitions() -> Vec<McpToolDefinition> {
    let platform = json!({"type":"string","minLength":1,"maxLength":64});
    vec![
        tool(
            "creator_extension_status",
            "查看日常浏览器回传",
            "只读本地状态，返回当前小红书账号的 target、accountId、续传页码、人工任务版本和近期回执。",
            ToolPermission::Read,
            object_schema(json!({}), vec![]),
        ),
        tool(
            "creator_extension_request",
            "请求小红书页面辅助操作",
            "先用 creator_extension_status 获取目标。fill 需 taskId 和 version，会在用户确认后把该任务标题和正文填入当前小红书发布编辑页，不上传素材也不提交；sync 需 page；draft 需 taskId 和 version；reconcile 还需用户确认的 noteId。每次须在扩展确认。",
            ToolPermission::ExternalAction,
            object_schema(
                json!({
                "accountId":{"type":"string","minLength":1,"maxLength":128},
                "target":{"type":"string","minLength":64,"maxLength":64},
                "operation":{"type":"string","enum":["sync","fill","draft","reconcile"]},
                "taskId":{"type":"string","minLength":1,"maxLength":128},
                "version":{"type":"string","minLength":1,"maxLength":256},
                "noteId":{"type":"string","minLength":24,"maxLength":24},
                "page":{"type":"integer","minimum":1,"maximum":10000}
                }),
                vec!["accountId", "target", "operation"],
            ),
        ),
        tool(
            "creator_browser_screenshot",
            "截取当前平台视口",
            "将隔离浏览器当前可见区域以 JPEG Base64 返回给调用方，可能包含个人信息。",
            ToolPermission::ExternalAction,
            object_schema(json!({"platformId":platform}), vec!["platformId"]),
        ),
        tool(
            "creator_browser_scroll",
            "滚动平台页面",
            "按像素上下滚动，可能触发加载更多内容。",
            ToolPermission::ExternalAction,
            object_schema(
                json!({"platformId":platform,"pixels":{"type":"integer","minimum":-2000,"maximum":2000}}),
                vec!["platformId", "pixels"],
            ),
        ),
        tool(
            "creator_browser_wait",
            "等待页面元素",
            "等待指定控件出现，最多轮询五秒。",
            ToolPermission::ExternalAction,
            object_schema(
                json!({"platformId":platform,"element":{"type":"string","enum":["editor","button","file","video"]}}),
                vec!["platformId", "element"],
            ),
        ),
        tool(
            "creator_browser_status",
            "查看专用浏览器状态",
            "查看 CreatorRelay 专用 Chrome 是否运行及当前页面信息。不会连接用户日常浏览器配置。",
            ToolPermission::Read,
            object_schema(json!({}), vec![]),
        ),
        tool(
            "creator_browser_open",
            "在专用浏览器打开创作者中心",
            "仅在隔离的 CreatorRelay Chrome 配置中打开 SQLite 已配置的创作者中心 HTTPS 链接。页面会显示给用户；此工具不会提交表单或发布内容。",
            ToolPermission::ExternalAction,
            object_schema(
                json!({ "platformId": { "type": "string", "minLength": 1, "maxLength": 64 } }),
                vec!["platformId"],
            ),
        ),
        tool(
            "creator_browser_read_page",
            "读取当前创作者中心页面",
            "读取当前平台页可见文本并返回给 MCP 调用方，可能包含账号个人信息/作品指标；每次读取须单独确认。不会读取 Cookie/隐藏接口或触发表单动作。",
            ToolPermission::ExternalAction,
            object_schema(
                json!({ "platformId": { "type": "string", "minLength": 1, "maxLength": 64 } }),
                vec!["platformId"],
            ),
        ),
    ]
}
pub(super) fn execute(
    conn: &Connection,
    tool_name: &str,
    arguments: &Value,
    browser_bridge: Option<&BrowserBridge>,
) -> Result<CoreToolExecution, McpCallError> {
    let bridge = browser_bridge.ok_or_else(|| McpCallError {
        code: "BROWSER_BRIDGE_UNAVAILABLE".to_string(),
        message: "浏览器桥接仅能从桌面应用内使用".to_string(),
        field_errors: Vec::new(),
    })?;
    if matches!(
        tool_name,
        "creator_extension_status" | "creator_extension_request"
    ) {
        let result = if tool_name == "creator_extension_status" {
            crate::extension_bridge::jobs::status(conn)
        } else {
            crate::extension_bridge::jobs::request(conn, arguments, true)
        };
        return result
            .map(crate::mcp::outcome::success_result)
            .map_err(|e| McpCallError {
                code: "EXTENSION_UNAVAILABLE".into(),
                message: e.to_string(),
                field_errors: vec![],
            });
    }
    let id = arguments["platformId"].as_str().unwrap_or_default();
    let action = match tool_name {
        "creator_browser_screenshot" => Some(bridge.screenshot(id)),
        "creator_browser_scroll" => {
            Some(bridge.scroll(id, arguments["pixels"].as_i64().unwrap_or(i64::MAX)))
        }
        "creator_browser_wait" => {
            Some(bridge.wait_for(id, arguments["element"].as_str().unwrap_or_default()))
        }
        _ => None,
    };
    if let Some(result) = action {
        return result
            .map(outcome::success_result)
            .map_err(|message| McpCallError {
                code: "BROWSER_ACTION_FAILED".into(),
                message,
                field_errors: vec![],
            });
    }
    if tool_name == "creator_browser_status" {
        let status = bridge.status().map_err(|error| McpCallError {
            code: "BROWSER_BRIDGE_ERROR".to_string(),
            message: error,
            field_errors: Vec::new(),
        })?;
        return Ok(crate::mcp::outcome::success_result(
            serde_json::to_value(status).unwrap_or(Value::Null),
        ));
    }
    if tool_name == "creator_browser_open" {
        let platform_id = arguments
            .get("platformId")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let mut page = bridge
            .open_creator_center(conn, platform_id)
            .map_err(|error| McpCallError {
                code: "BROWSER_OPEN_FAILED".to_string(),
                message: error,
                field_errors: Vec::new(),
            })?;
        page.note.push_str(match page.page_status.as_str() {
            "login_required" => " 平台需要登录：请在 CreatorRelay 专用浏览器窗口手动完成登录，然后调用 creator_browser_read_page。",
            "page_shell_or_loading" => " 页面目前只有空壳或加载状态；可等待后再调用 creator_browser_read_page。",
            _ => " 页面可见文本已读取；不会访问隐藏数据接口。",
        });
        page.note.push_str(" 没有访问或复用日常浏览器的会话数据。 ");
        return Ok(crate::mcp::outcome::success_result(
            serde_json::to_value(page).unwrap_or(Value::Null),
        ));
    }
    if tool_name == "creator_browser_read_page" {
        let platform_id = arguments
            .get("platformId")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let page = bridge
            .read_current_page(platform_id)
            .map_err(|error| McpCallError {
                code: "BROWSER_READ_FAILED".to_string(),
                message: error,
                field_errors: Vec::new(),
            })?;
        return Ok(crate::mcp::outcome::success_result(
            serde_json::to_value(page).unwrap_or(Value::Null),
        ));
    }

    Err(McpCallError {
        code: "TOOL_NOT_FOUND".into(),
        message: format!("未注册浏览器工具：{tool_name}"),
        field_errors: vec![],
    })
}
pub(super) fn preview(
    conn: &Connection,
    tool_name: &str,
    arguments: &Value,
) -> Result<Value, Vec<McpFieldError>> {
    match tool_name {
        "creator_extension_request" => {
            crate::extension_bridge::jobs::request(conn, arguments, false)
                .map_err(|e| vec![field_error("target", &e.to_string())])
        }
        "creator_browser_read_page" => {
            let platform_id = arguments
                .get("platformId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let link = crate::creator_centers::list(conn, Some(platform_id))
                .map_err(|error| vec![field_error("platformId", &error)])?
                .into_iter()
                .next()
                .ok_or_else(|| vec![field_error("platformId", "未找到创作者中心链接")])?;
            Ok(json!({
                "platformId": link.platform_id,
                "platformName": link.platform_name,
                "url": link.url,
                "dataReturnedTo": "MCP caller",
                "maximumVisibleTextCharacters": 60000,
                "mayContainPersonalAccountData": true,
                "excludes": ["cookies", "passwords", "hidden API responses", "form submission", "publishing"]
            }))
        }
        "creator_browser_open" => {
            let platform_id = arguments
                .get("platformId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let link = crate::creator_centers::list(conn, Some(platform_id))
                .map_err(|error| vec![field_error("platformId", &error)])?
                .into_iter()
                .next()
                .ok_or_else(|| vec![field_error("platformId", "未找到创作者中心链接")])?;
            Ok(json!({
                "platformId": link.platform_id,
                "platformName": link.platform_name,
                "url": link.url,
                "browserProfile": "CreatorRelay isolated profile",
                "pageOperation": "navigate only; no form submission or publishing",
                "readsAccountData": false
            }))
        }
        _ => Ok(arguments.clone()),
    }
}
pub(super) fn effects(name: &str) -> Option<Vec<String>> {
    match name {
        "creator_extension_request"=>return Some(vec!["替换此工作区未完成的浏览器请求。请在五分钟内到扩展复核当前账号和当前页。".into(),"fill 会将选定任务的标题与正文填入小红书发布编辑页；不会上传素材或提交。最终提交必须由用户本人完成。sync 与核对只读取当前可见页面。".into()]),
        "creator_browser_screenshot" => {
            return Some(vec![
                "当前视口截图将返回 MCP 调用方，可能包含账号、隐私信息或登录二维码，请先检查页面"
                    .into(),
            ]);
        }
        "creator_browser_scroll" => return Some(vec!["滚动当前页面，可能触发平台网络加载".into()]),
        "creator_browser_wait" => return Some(vec!["检测当前页面指定控件是否就绪".into()]),
        _ => {}
    }
    Some(if name == "creator_browser_read_page" {
        vec![
            "最多读取 60,000 字符的当前页面可见文本，并将其返回给 MCP Client/AI".to_string(),
            "页面可能含有账号个人信息、作品或数据指标；确认后将发送给当前 MCP 调用方".to_string(),
            "不会读取 Cookie、密码或隐藏 API 响应；不会提交表单或发布".to_string(),
        ]
    } else if name == "creator_browser_open" {
        vec![
            "在 CreatorRelay 隔离浏览器配置中导航至已配置的 HTTPS 平台链接".to_string(),
            "网络连接会向该平台暴露常规连接元数据（如 IP 和请求 URL）；不提交表单、不发布内容"
                .to_string(),
            "不会访问日常浏览器 profile、Cookie 或密码".to_string(),
        ]
    } else {
        return None;
    })
}

#[test]
fn browser_and_platform_tools_have_disjoint_routes() {
    let names: Vec<_> = tool_catalog()
        .into_iter()
        .filter(|t| handles(&t.name))
        .map(|t| t.name)
        .collect();
    assert_eq!(names.len(), 8);
    for t in definitions() {
        assert!(names.contains(&t.name));
        assert!(platform_mcp::find_platform_tool(&t.name).is_none());
        if !matches!(
            t.name.as_str(),
            "creator_browser_status" | "creator_extension_status"
        ) {
            assert!(matches!(t.permission, ToolPermission::ExternalAction));
            assert!(effects(&t.name).is_some());
        }
    }
}
