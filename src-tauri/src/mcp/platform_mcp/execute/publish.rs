use super::*;

pub(in crate::mcp::platform_mcp) fn validate_draft_button(
    profile: &PlatformMcpProfile,
    args: &Value,
) -> Result<(), McpFieldError> {
    if args["mode"] == "draft"
        && !matches!(
            args["buttonLabel"].as_str(),
            Some(
                "存草稿"
                    | "保存草稿"
                    | "存为草稿"
                    | "保存到草稿箱"
                    | "保存为草稿"
                    | "Save draft"
                    | "Save as draft"
            )
        )
    {
        return Err(McpFieldError {
            path: "buttonLabel".into(),
            message: format!(
                "{}草稿模式只允许明确的保存草稿按钮，其他操作请人工核对",
                profile.platform_name
            ),
        });
    }
    Ok(())
}

pub(super) fn execute_publish_submit(
    profile: &PlatformMcpProfile,
    arguments: &Value,
    browser_bridge: Option<&BrowserBridge>,
) -> Result<CoreToolExecution, McpCallError> {
    let bridge = browser_bridge.ok_or_else(|| McpCallError {
        code: "BROWSER_BRIDGE_UNAVAILABLE".to_string(),
        message: "发布表单提交仅能从 CreatorRelay 桌面应用内使用".to_string(),
        field_errors: Vec::new(),
    })?;
    let content_id = arguments
        .get("contentId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let mode = arguments
        .get("mode")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if mode == "publish"
        && arguments
            .get("confirmFinalPublish")
            .and_then(Value::as_bool)
            != Some(true)
    {
        return Err(McpCallError {
            code: "FINAL_PUBLISH_CONFIRMATION_REQUIRED".to_string(),
            message: "最终公开发布必须显式确认".to_string(),
            field_errors: vec![McpFieldError {
                path: "confirmFinalPublish".to_string(),
                message: "publish 模式必须设置为 true".to_string(),
            }],
        });
    }
    let button_label = arguments
        .get("buttonLabel")
        .and_then(Value::as_str)
        .unwrap_or_default();
    validate_draft_button(profile, arguments).map_err(|e| McpCallError {
        code: "INVALID_DRAFT_BUTTON".into(),
        message: e.message.clone(),
        field_errors: vec![e],
    })?;
    let receipt = publishing::submit_current_publish(
        bridge,
        &profile.platform_id,
        content_id,
        mode,
        button_label,
    )
    .map_err(|error| McpCallError {
        code: "PUBLISH_SUBMIT_FAILED".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    let mut result = profile_summary(profile);
    result["submit"] = serde_json::to_value(receipt).map_err(|error| McpCallError {
        code: "PUBLISH_SUBMIT_SERIALIZE_ERROR".to_string(),
        message: error.to_string(),
        field_errors: Vec::new(),
    })?;
    result["nextStep"] = json!({
        "verifyOnPlatform": true,
        "verifyWithTool": format!("{}_work_list", profile.platform_id),
        "warning": "工具不会自动重试；请在平台页面确认保存/发布结果后再同步作品。"
    });
    Ok(success_result(result))
}

pub(super) fn execute_publish_validate(
    profile: &PlatformMcpProfile,
    workspace: &Path,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let content_id = arguments
        .get("contentId")
        .and_then(Value::as_str)
        .ok_or_else(|| McpCallError {
            code: "INVALID_ARGUMENT".to_string(),
            message: "缺少 contentId".to_string(),
            field_errors: vec![McpFieldError {
                path: "contentId".to_string(),
                message: "必须提供本地内容 ID".to_string(),
            }],
        })?;
    let package =
        content::read_content_package(workspace, content_id).map_err(|error| McpCallError {
            code: "CONTENT_NOT_FOUND".to_string(),
            message: error,
            field_errors: vec![McpFieldError {
                path: "contentId".to_string(),
                message: "本地内容无法读取".to_string(),
            }],
        })?;
    let content_kind = package.manifest.kind.as_str();
    let Some(rule) = profile
        .content_rules
        .iter()
        .find(|rule| rule.kind == content_kind)
    else {
        let mut result = profile_summary(profile);
        result["contentId"] = json!(content_id);
        result["contentKind"] = json!(content_kind);
        result["valid"] = json!(false);
        result["issues"] = json!([{
            "severity": "error",
            "field": "contentKind",
            "message": format!("{} 未声明 {} 形态的发布字段；请改用该平台支持的内容形态或人工发布。", profile.platform_name, content_kind),
        }]);
        result["fieldMappings"] = json!(profile.field_mappings);
        result["contentRules"] = json!(profile.content_rules);
        result["handoff"] = json!(profile.handoff);
        return Ok(success_result(result));
    };
    let mut issues = Vec::new();
    let video_count = package
        .manifest
        .media
        .iter()
        .filter(|asset| asset.kind == content::AssetKind::Video)
        .count();
    let image_count = package
        .manifest
        .media
        .iter()
        .filter(|asset| asset.kind == content::AssetKind::Image)
        .count();
    let media_count = package.manifest.media.len();
    if media_count < rule.min_media {
        issues.push(json!({
            "severity": "error",
            "field": "media",
            "message": format!("{} 需要至少 {} 个媒体素材，当前 {} 个", profile.platform_name, rule.min_media, media_count),
        }));
    }
    if let Some(max_media) = rule.max_media
        && media_count > max_media
    {
        issues.push(json!({
            "severity": if rule.constraints_verified { "error" } else { "warning" },
            "field": "media",
            "message": format!("{} 媒体数量 {} 超过{}上限 {}", profile.platform_name, media_count, if rule.constraints_verified { "平台" } else { "参考" }, max_media),
        }));
    }
    if rule.allowed_media.iter().all(|kind| kind == "video") && image_count > 0 {
        issues.push(json!({
            "severity": "error",
            "field": "media",
            "message": "该平台视频作品不能混入图片素材",
        }));
    }
    if rule.allowed_media.iter().all(|kind| kind == "image") && video_count > 0 {
        issues.push(json!({
            "severity": "error",
            "field": "media",
            "message": "该平台图文作品不能混入视频素材",
        }));
    }
    if rule.cover_required && package.manifest.cover.is_none() {
        issues.push(json!({
            "severity": if rule.constraints_verified { "error" } else { "warning" },
            "field": "cover",
            "message": format!("{} 未提供封面{}", profile.platform_name, if rule.constraints_verified { "" } else { "（平台封面要求尚未账号级验证）" }),
        }));
    }
    if matches!(content_kind, "article" | "imageArticle") && package.body.trim().is_empty() {
        issues.push(json!({
            "severity": "error",
            "field": "body",
            "message": "文章正文不能为空",
        }));
    }
    if let Some(max_title) = rule.max_title_chars {
        let title_len = package.manifest.title.chars().count();
        if title_len > max_title {
            issues.push(json!({
                "severity": if rule.constraints_verified { "error" } else { "warning" },
                "field": "title",
                "message": format!("标题 {} 字符，超过{}建议上限 {}", title_len, if rule.constraints_verified { "平台" } else { "参考" }, max_title),
            }));
        }
    }
    if let Some(max_body) = rule.max_body_chars {
        let body_len = package.body.chars().count();
        if body_len > max_body {
            issues.push(json!({
                "severity": if rule.constraints_verified { "error" } else { "warning" },
                "field": "body",
                "message": format!("正文 {} 字符，超过{}建议上限 {}", body_len, if rule.constraints_verified { "平台" } else { "参考" }, max_body),
            }));
        }
    }
    if let Some(max_tags) = rule.max_tags
        && package.manifest.tags.len() > max_tags
    {
        issues.push(json!({
            "severity": if rule.constraints_verified { "error" } else { "warning" },
            "field": "tags",
            "message": format!("标签 {} 个，超过建议上限 {}", package.manifest.tags.len(), max_tags),
        }));
    }
    if !rule.constraints_verified {
        issues.push(json!({
            "severity": "warning",
            "field": "constraints",
            "message": "该平台长度、媒体规格与审核规则尚未完成账号级验证；仅执行内容形态和本地结构校验。",
        }));
    }
    let valid = !issues
        .iter()
        .any(|issue| issue.get("severity").and_then(Value::as_str) == Some("error"));
    let mut platform_fields = json!({
        "title": package.manifest.title,
        "summary": package.manifest.summary,
        "body": package.body,
        "tags": package.manifest.tags,
        "media": package.manifest.media,
        "cover": package.manifest.cover,
    });
    platform_fields[&profile.native_work_id_field] = Value::Null;
    let mut result = profile_summary(profile);
    result["contentId"] = json!(content_id);
    result["contentKind"] = json!(content_kind);
    result["valid"] = json!(valid);
    result["issues"] = Value::Array(issues);
    result["fieldMappings"] = json!(
        profile
            .field_mappings
            .iter()
            .filter(|mapping| mapping.direction == "write")
            .collect::<Vec<_>>()
    );
    result["contentRule"] = serde_json::to_value(rule).map_err(|error| McpCallError {
        code: "PLATFORM_PROFILE_SERIALIZE_ERROR".to_string(),
        message: error.to_string(),
        field_errors: Vec::new(),
    })?;
    result["platformFields"] = platform_fields;
    result["handoff"] = json!(profile.handoff);
    result["interfaces"] = json!(
        profile
            .interfaces
            .iter()
            .filter(|interface| interface.direction != "read")
            .collect::<Vec<_>>()
    );
    Ok(success_result(result))
}
