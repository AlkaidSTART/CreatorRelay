use crate::app::AppState;
use crate::shared::fs::{atomic_write, atomic_write_bytes};
use crate::workspace::assets::list_document_assets;
use crate::workspace::documents::{digest, document_from_file, title_for};
use crate::workspace::history::{commit_document_content, open_history_repository};
use crate::workspace::index::database_document_path;
use crate::workspace::paths::{resolve_document, resolve_workspace_asset};
use crate::workspace::settings::active_workspace;
use crate::workspace::types::Document;
use chrono::Utc;
use rusqlite::params;
use std::fs;
use std::path::{Component, Path, PathBuf};
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub(crate) fn import_document_bundle(
    source_path: String,
    title: Option<String>,
    state: State<'_, AppState>,
) -> Result<Document, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let source = PathBuf::from(source_path);
    let source = source.canonicalize().map_err(|e| e.to_string())?;
    if !source.is_dir() {
        return Err("请选择已导出的内容包目录".to_string());
    }
    let body_path = source.join("contents/article/body.md");
    let body_metadata = fs::symlink_metadata(&body_path).map_err(|e| e.to_string())?;
    if body_metadata.file_type().is_symlink() || !body_metadata.is_file() {
        return Err("内容包缺少有效的文章正文".to_string());
    }
    if body_metadata.len() > 16 * 1024 * 1024 {
        return Err("文章正文超过 16 MiB 限制".to_string());
    }
    let content = fs::read_to_string(&body_path).map_err(|e| e.to_string())?;
    let mut asset_paths = Vec::new();
    for asset in list_document_assets_in_export(&source, &content)? {
        asset_paths.push(asset);
    }
    let id = Uuid::new_v4().to_string();
    let relative = format!("articles/{id}/article.md");
    let target = resolve_document(&workspace, &relative)?;
    atomic_write(&target, &content)?;
    let target_root = target.parent().ok_or("文章目录无效")?;
    for asset_path in asset_paths {
        let relative_asset = Path::new(&asset_path);
        let components = relative_asset.components().collect::<Vec<_>>();
        if components.len() != 2
            || components[0].as_os_str() != "assets"
            || !components
                .iter()
                .all(|part| matches!(part, Component::Normal(_)))
        {
            return Err("内容包包含无效素材路径".to_string());
        }
        let source_asset = source.join("contents/article").join(relative_asset);
        let metadata = fs::symlink_metadata(&source_asset).map_err(|e| e.to_string())?;
        if metadata.file_type().is_symlink()
            || !metadata.is_file()
            || metadata.len() > 256 * 1024 * 1024
        {
            return Err("内容包素材必须是小于 256 MiB 的普通文件".to_string());
        }
        let destination = target_root.join(relative_asset);
        atomic_write_bytes(
            &destination,
            &fs::read(source_asset).map_err(|e| e.to_string())?,
        )?;
    }
    let database_path = database_document_path(&workspace, &relative)?;
    let title = title.unwrap_or_else(|| title_for(&content, &target));
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO documents(id, path, title, updated_at, content_hash) VALUES(?1, ?2, ?3, ?4, ?5)",
        params![id, database_path, title, now, digest(&content)],
    )
    .map_err(|e| e.to_string())?;
    let history = open_history_repository(&state.history_root, &workspace)?;
    commit_document_content(&history, &relative, &content, "导入文章内容包", None)?;
    document_from_file(id, &target, &workspace)
}

pub(crate) fn list_document_assets_in_export(
    source: &Path,
    markdown: &str,
) -> Result<Vec<String>, String> {
    let mut output = Vec::new();
    let pattern = regex::Regex::new(r"(?:!\[[^\]]*\]|\[[^\]]+\])\((assets/[^)]+)\)")
        .map_err(|e| e.to_string())?;
    for captures in pattern.captures_iter(markdown) {
        let relative = captures.get(1).ok_or("invalid asset ref")?.as_str();
        if output.iter().any(|path: &String| path == relative) {
            continue;
        }
        let path = Path::new(relative);
        if path.components().count() != 2
            || !path
                .components()
                .all(|part| matches!(part, Component::Normal(_)))
        {
            return Err("内容包素材路径穿越被拒绝".to_string());
        }
        let file = source.join("contents/article").join(path);
        let metadata = fs::symlink_metadata(&file).map_err(|e| format!("内容包素材缺失：{e}"))?;
        if metadata.file_type().is_symlink() || !metadata.is_file() {
            return Err("内容包素材不是普通文件".to_string());
        }
        output.push(relative.to_string());
    }
    Ok(output)
}

#[tauri::command]
pub(crate) fn import_markdown(
    source_name: String,
    content: String,
    state: State<'_, AppState>,
) -> Result<Document, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let extension = Path::new(&source_name)
        .extension()
        .and_then(|value| value.to_str());
    if !matches!(extension, Some("md" | "markdown")) || content.len() > 16 * 1024 * 1024 {
        return Err("请选择不超过 16 MiB 的 Markdown 文件".to_string());
    }
    let id = Uuid::new_v4().to_string();
    let relative = format!("articles/{id}/article.md");
    let target = resolve_document(&workspace, &relative)?;
    atomic_write(&target, &content)?;
    let history = open_history_repository(&state.history_root, &workspace)?;
    commit_document_content(&history, &relative, &content, "导入 Markdown", None)?;
    let title = title_for(&content, &target);
    let database_path = database_document_path(&workspace, &relative)?;
    conn.execute(
        "INSERT INTO documents(id, path, title, updated_at, content_hash) VALUES(?1, ?2, ?3, ?4, ?5)",
        params![id, database_path, title, Utc::now().to_rfc3339(), digest(&content)],
    )
    .map_err(|e| e.to_string())?;
    document_from_file(id, &target, &workspace)
}

#[tauri::command]
pub(crate) fn export_document_bundle(
    document_path: String,
    destination_path: String,
    state: State<'_, AppState>,
) -> Result<PathBuf, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let source = resolve_document(&workspace, &document_path)?;
    let source_relative = Path::new(&document_path);
    if source_relative.extension().and_then(|value| value.to_str()) != Some("md") {
        return Err("仅支持导出 Markdown 内容包".to_string());
    }
    let content = fs::read_to_string(&source).map_err(|e| e.to_string())?;
    let entries = list_document_assets(&workspace, &document_path, &content)?;
    if entries.iter().any(|asset| !asset.available) {
        return Err("无法导出：文章包含缺失或不安全的素材引用".to_string());
    }
    let output = PathBuf::from(destination_path);
    if output.exists() {
        return Err("导出目标已存在，请选择新的目标路径".to_string());
    }
    let parent = output.parent().ok_or("导出目标无效")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let staging = tempfile::Builder::new()
        .prefix("creatorrelay-export-")
        .tempdir_in(parent)
        .map_err(|e| e.to_string())?;
    let content_dir = staging.path().join("contents/article");
    fs::create_dir_all(&content_dir).map_err(|e| e.to_string())?;
    let body_path = content_dir.join("body.md");
    atomic_write(&body_path, &content)?;
    for asset in entries {
        let media_path = resolve_workspace_asset(&workspace, &document_path, &asset.path)?;
        let bytes = fs::read(&media_path).map_err(|e| e.to_string())?;
        let target = content_dir.join(&asset.path);
        atomic_write_bytes(&target, &bytes)?;
    }
    fs::rename(staging.path(), &output).map_err(|e| e.to_string())?;
    Ok(output)
}
