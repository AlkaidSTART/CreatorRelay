use crate::app::AppState;
use crate::shared::fs::atomic_write_bytes;
use crate::workspace::assets::list_document_assets;
use crate::workspace::index::database_document_path;
use crate::workspace::paths::{asset_mime_type, resolve_document, resolve_workspace_asset};
use crate::workspace::settings::active_workspace;
use crate::workspace::types::{WorkspaceAsset, WorkspaceAssetContent};
use std::fs;
use std::path::Path;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub(crate) fn import_workspace_asset(
    document_path: String,
    source_name: String,
    bytes: Vec<u8>,
    state: State<'_, AppState>,
) -> Result<WorkspaceAsset, String> {
    const MAX_ASSET_BYTES: usize = 256 * 1024 * 1024;
    if bytes.is_empty() || bytes.len() > MAX_ASSET_BYTES {
        return Err("素材必须大于 0 且不超过 256 MiB".to_string());
    }
    let extension = Path::new(&source_name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if extension.is_empty()
        || extension.len() > 12
        || !extension.bytes().all(|byte| byte.is_ascii_alphanumeric())
    {
        return Err("无法识别素材文件扩展名".to_string());
    }
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let document = resolve_document(&workspace, &document_path)?;
    if !document.is_file() {
        return Err("请先保存文章后再导入素材".to_string());
    }
    let database_path = database_document_path(&workspace, &document_path)?;
    let _: String = conn
        .query_row(
            "SELECT id FROM documents WHERE path=?1",
            [&database_path],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    let name = format!("{}.{}", Uuid::new_v4(), extension);
    let relative = format!("assets/{name}");
    let target = resolve_workspace_asset(&workspace, &document_path, &relative)?;
    atomic_write_bytes(&target, &bytes)?;
    let markdown = if asset_mime_type(&target).starts_with("image/") {
        format!("![素材]({relative})")
    } else {
        format!(
            "[{}]({relative})",
            source_name.replace(['[', ']', '\n', '\r'], "_")
        )
    };
    Ok(WorkspaceAsset {
        path: relative,
        markdown,
        mime_type: asset_mime_type(&target).to_string(),
        size: bytes.len() as u64,
        available: true,
        warning: None,
    })
}

#[tauri::command]
pub(crate) fn list_document_assets_for_document(
    path: String,
    state: State<'_, AppState>,
) -> Result<Vec<WorkspaceAsset>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let document_path = resolve_document(&workspace, &path)?;
    let database_path = database_document_path(&workspace, &path)?;
    let _: String = conn
        .query_row(
            "SELECT id FROM documents WHERE path=?1",
            [&database_path],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    let content = fs::read_to_string(document_path).map_err(|e| e.to_string())?;
    list_document_assets(&workspace, &path, &content)
}

#[tauri::command]
pub(crate) fn read_workspace_asset(
    document_path: String,
    asset_path: String,
    state: State<'_, AppState>,
) -> Result<WorkspaceAssetContent, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let path = resolve_workspace_asset(&workspace, &document_path, &asset_path)?;
    let metadata = fs::metadata(&path).map_err(|e| e.to_string())?;
    if metadata.len() > 32 * 1024 * 1024 {
        return Err("预览素材超过 32 MiB 限制".to_string());
    }
    Ok(WorkspaceAssetContent {
        bytes: fs::read(&path).map_err(|e| e.to_string())?,
        mime_type: asset_mime_type(&path).to_string(),
    })
}

#[tauri::command]
pub(crate) fn reveal_workspace_asset(
    document_path: String,
    asset_path: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let path = resolve_workspace_asset(&workspace, &document_path, &asset_path)?;
    let canonical = path.canonicalize().map_err(|e| e.to_string())?;
    if !canonical.is_file() {
        return Err("素材不是普通文件".to_string());
    }
    Ok(canonical.to_string_lossy().to_string())
}
