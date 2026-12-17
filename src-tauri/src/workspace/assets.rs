use super::paths::{asset_mime_type, resolve_workspace_asset};
use super::types::WorkspaceAsset;
use std::fs;
use std::path::Path;

pub(crate) fn markdown_url_is_external(url: &str) -> bool {
    ["http://", "https://", "mailto:", "tel:", "data:", "#", "?"]
        .iter()
        .any(|prefix| url.starts_with(prefix))
}

pub(crate) fn markdown_url_is_unsafe_local(url: &str) -> bool {
    url.starts_with('/')
        || url.starts_with("file:")
        || url.split('/').any(|component| component == "..")
}

pub(crate) fn list_document_assets(
    workspace: &Path,
    document_path: &str,
    markdown: &str,
) -> Result<Vec<WorkspaceAsset>, String> {
    let mut output = Vec::new();
    let patterns = [
        (
            regex::Regex::new(r"!\[[^\]]*\]\(([^)]+)\)").map_err(|e| e.to_string())?,
            true,
        ),
        (
            regex::Regex::new(r"\[[^\]]+\]\(([^)]+)\)").map_err(|e| e.to_string())?,
            false,
        ),
    ];
    for (captures, is_image) in patterns {
        for capture in captures.captures_iter(markdown) {
            let raw_url = capture
                .get(1)
                .ok_or("invalid Markdown link")?
                .as_str()
                .trim();
            let url = raw_url
                .trim_matches(['<', '>'])
                .split_whitespace()
                .next()
                .unwrap_or("");
            if url.is_empty() {
                continue;
            }
            if markdown_url_is_unsafe_local(url) {
                return Err("Markdown 本地引用不能使用绝对路径或目录穿越".to_string());
            }
            if markdown_url_is_external(url) || !url.starts_with("assets/") {
                if is_image && !markdown_url_is_external(url) {
                    return Err("文章图片必须使用文章目录下的 assets/ 相对路径".to_string());
                }
                continue;
            }
            let relative = url;
            if output
                .iter()
                .any(|asset: &WorkspaceAsset| asset.path == relative)
            {
                continue;
            }
            let path = match resolve_workspace_asset(workspace, document_path, relative) {
                Ok(path) => path,
                Err(error) => {
                    output.push(WorkspaceAsset {
                        path: relative.to_string(),
                        markdown: String::new(),
                        mime_type: "application/octet-stream".to_string(),
                        size: 0,
                        available: false,
                        warning: Some(error),
                    });
                    continue;
                }
            };
            let metadata = match fs::metadata(&path) {
                Ok(metadata) if metadata.is_file() => metadata,
                Ok(_) => {
                    output.push(WorkspaceAsset {
                        path: relative.to_string(),
                        markdown: String::new(),
                        mime_type: "application/octet-stream".to_string(),
                        size: 0,
                        available: false,
                        warning: Some("素材不是普通文件".to_string()),
                    });
                    continue;
                }
                Err(error) => {
                    output.push(WorkspaceAsset {
                        path: relative.to_string(),
                        markdown: String::new(),
                        mime_type: "application/octet-stream".to_string(),
                        size: 0,
                        available: false,
                        warning: Some(format!("素材无法定位：{error}")),
                    });
                    continue;
                }
            };
            output.push(WorkspaceAsset {
                path: relative.to_string(),
                markdown: String::new(),
                mime_type: asset_mime_type(&path).to_string(),
                size: metadata.len(),
                available: true,
                warning: None,
            });
        }
    }
    Ok(output)
}

pub(crate) fn validate_asset_references(
    workspace: &Path,
    relative: &str,
    content: &str,
) -> Result<(), String> {
    let assets = list_document_assets(workspace, relative, content)?;
    if let Some(asset) = assets.iter().find(|asset| !asset.available) {
        return Err(asset
            .warning
            .clone()
            .unwrap_or_else(|| format!("素材无法定位：{}", asset.path)));
    }
    Ok(())
}
