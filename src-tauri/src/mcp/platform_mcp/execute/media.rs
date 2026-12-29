use super::*;

pub(in crate::mcp::platform_mcp) fn stage_url(
    profile: &PlatformMcpProfile,
    kind: content::ContentKind,
) -> Result<&str, String> {
    if !profile
        .content_rules
        .iter()
        .any(|rule| rule.kind == kind.as_str())
    {
        return Err(format!(
            "{}未配置该内容形态的投稿入口",
            profile.platform_name
        ));
    }
    (platform(&profile.platform_id)?.stage_url)(profile, kind)
}

pub(super) fn execute_media_stage(
    profile: &PlatformMcpProfile,
    conn: &Connection,
    workspace: &Path,
    arguments: &Value,
    browser_bridge: Option<&BrowserBridge>,
) -> Result<CoreToolExecution, McpCallError> {
    let bridge = browser_bridge.ok_or_else(|| McpCallError {
        code: "BROWSER_BRIDGE_UNAVAILABLE".to_string(),
        message: "发布页暂存仅能从 CreatorRelay 桌面应用内使用".to_string(),
        field_errors: Vec::new(),
    })?;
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
    let selected_assets = arguments
        .get("assetIds")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect::<std::collections::HashSet<_>>();
    let package =
        content::read_content_package(workspace, content_id).map_err(|error| McpCallError {
            code: "CONTENT_NOT_FOUND".to_string(),
            message: error,
            field_errors: vec![McpFieldError {
                path: "contentId".to_string(),
                message: "本地内容无法读取".to_string(),
            }],
        })?;
    let package_dir = workspace.join(&package.path);
    let cover_id = package
        .manifest
        .cover
        .as_ref()
        .map(|asset| asset.id.as_str());
    let mut media_files = Vec::new();
    let mut unknown_assets = Vec::new();
    for asset in &package.manifest.media {
        if selected_assets.is_empty() || selected_assets.contains(asset.id.as_str()) {
            media_files.push(package_dir.join(&asset.file));
        }
    }
    for asset_id in &selected_assets {
        let known = package
            .manifest
            .media
            .iter()
            .any(|asset| asset.id == **asset_id)
            || cover_id == Some(*asset_id);
        if !known {
            unknown_assets.push((*asset_id).to_string());
        }
    }
    if !unknown_assets.is_empty() {
        return Err(McpCallError {
            code: "ASSET_NOT_FOUND".to_string(),
            message: "内容包中不存在指定素材".to_string(),
            field_errors: vec![McpFieldError {
                path: "assetIds".to_string(),
                message: format!("未知素材：{}", unknown_assets.join(", ")),
            }],
        });
    }
    let cover_file = package
        .manifest
        .cover
        .as_ref()
        .filter(|asset| selected_assets.is_empty() || selected_assets.contains(asset.id.as_str()))
        .map(|asset| package_dir.join(&asset.file));
    let selected_kinds = package
        .manifest
        .media
        .iter()
        .filter(|asset| selected_assets.is_empty() || selected_assets.contains(asset.id.as_str()))
        .map(|asset| asset.kind)
        .collect::<Vec<_>>();
    let missing_required_media = match package.manifest.kind {
        content::ContentKind::Video => !selected_kinds.contains(&content::AssetKind::Video),
        content::ContentKind::ImageText => selected_kinds.is_empty(),
        content::ContentKind::ImageArticle | content::ContentKind::Article => false,
    };
    if missing_required_media {
        return Err(McpCallError {
            code: "ASSET_REQUIRED".to_string(),
            message: "该内容形态至少需要一个媒体素材".to_string(),
            field_errors: vec![McpFieldError {
                path: "assetIds".to_string(),
                message: "视频发布必须选择视频素材；图文发布必须至少选择一个媒体素材".to_string(),
            }],
        });
    }
    let body = if package.body.trim().is_empty() {
        package.manifest.summary.clone()
    } else {
        package.body.clone()
    };
    let receipt = publishing::stage_publish(
        bridge,
        conn,
        &profile.platform_id,
        stage_url(profile, package.manifest.kind).map_err(|message| McpCallError {
            code: "UNSUPPORTED_CONTENT_KIND".into(),
            message,
            field_errors: vec![],
        })?,
        content_id,
        &package.manifest.title,
        &body,
        &package.manifest.tags,
        &media_files,
        cover_file.as_deref(),
    )
    .map_err(|error| McpCallError {
        code: "PUBLISH_STAGE_FAILED".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    let mut result = profile_summary(profile);
    result["stage"] = serde_json::to_value(&receipt).map_err(|error| McpCallError {
        code: "PUBLISH_STAGE_SERIALIZE_ERROR".to_string(),
        message: error.to_string(),
        field_errors: Vec::new(),
    })?;
    result["nextStep"] = json!({
        "manualReviewRequired": true,
        "submitTool": format!("{}_publish_submit", profile.platform_id),
        "warning": "页面已填写但未提交；请先在隔离浏览器核对标题、正文、媒体顺序、封面、可见范围和账号。"
    });
    let body_required = matches!(
        package.manifest.kind,
        content::ContentKind::ImageArticle | content::ContentKind::Article
    );
    let complete = receipt.title_filled
        && (!body_required || receipt.body_filled)
        && (cover_file.is_none() || receipt.uploaded_cover);
    Ok(CoreToolExecution {
        status: if complete { "success" } else { "partial" }.to_string(),
        result,
    })
}
