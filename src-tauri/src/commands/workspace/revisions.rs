use crate::app::AppState;
use crate::shared::fs::atomic_write;
use crate::workspace::documents::{digest, document_from_file, ensure_base_hash, title_for};
use crate::workspace::history::{
    commit_document_content, ensure_document_history, list_document_revisions,
    managed_history_path, open_history_repository, tree_blob_id,
};
use crate::workspace::index::database_document_path;
use crate::workspace::paths::resolve_document;
use crate::workspace::settings::active_workspace;
use crate::workspace::types::{Document, Revision};
use chrono::Utc;
use rusqlite::params;
use std::fs;
use tauri::State;

#[tauri::command]
pub(crate) fn list_revisions(
    path: String,
    state: State<'_, AppState>,
) -> Result<Vec<Revision>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let file = resolve_document(&workspace, &path)?;
    if !file.exists() {
        return Err("文档文件已不存在".to_string());
    }
    let (_, relative) = managed_history_path(&path)?;
    let database_path = database_document_path(&workspace, &path)?;
    let indexed_id: String = conn
        .query_row(
            "SELECT id FROM documents WHERE path=?1",
            [&database_path],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    let current = fs::read_to_string(&file).map_err(|e| e.to_string())?;
    let repository = open_history_repository(&state.history_root, &workspace)?;
    ensure_document_history(&repository, &conn, &indexed_id, &relative, &current)?;
    list_document_revisions(&repository, &relative)
}

#[tauri::command]
pub(crate) fn create_document_revision(
    path: String,
    label: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<Revision>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let file = resolve_document(&workspace, &path)?;
    if !file.exists() {
        return Err("文档文件已不存在".to_string());
    }
    let relative = managed_history_path(&path)?.1;
    let database_path = database_document_path(&workspace, &path)?;
    let id: String = conn
        .query_row(
            "SELECT id FROM documents WHERE path=?1",
            [&database_path],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    let current = fs::read_to_string(&file).map_err(|e| e.to_string())?;
    let repository = open_history_repository(&state.history_root, &workspace)?;
    ensure_document_history(&repository, &conn, &id, &relative, &current)?;
    let label = label.unwrap_or_else(|| "手动保存版本".to_string());
    if label.trim().is_empty() || label.len() > 120 {
        return Err("版本说明需为 1 至 120 个字符".to_string());
    }
    commit_document_content(&repository, &relative, &current, label.trim(), None)?;
    list_document_revisions(&repository, &relative)
}

#[tauri::command]
pub(crate) fn restore_revision(
    path: String,
    revision_id: String,
    base_hash: Option<String>,
    state: State<'_, AppState>,
) -> Result<Document, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let file = resolve_document(&workspace, &path)?;
    if !file.exists() {
        return Err("文档文件已不存在".to_string());
    }
    let relative = managed_history_path(&path)?.1;
    let database_path = database_document_path(&workspace, &path)?;
    let id: String = conn
        .query_row(
            "SELECT id FROM documents WHERE path=?1",
            [&database_path],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    let current = fs::read_to_string(&file).map_err(|e| e.to_string())?;
    ensure_base_hash(&current, base_hash.as_deref())?;
    let repository = open_history_repository(&state.history_root, &workspace)?;
    ensure_document_history(&repository, &conn, &id, &relative, &current)?;
    commit_document_content(&repository, &relative, &current, "恢复前保留当前版本", None)?;
    let oid = git2::Oid::from_str(&revision_id).map_err(|e| e.message().to_string())?;
    let revision = repository
        .find_commit(oid)
        .map_err(|_| "找不到所选版本".to_string())?;
    let tree = revision.tree().map_err(|e| e.message().to_string())?;
    let blob_id = tree_blob_id(&tree, &relative).ok_or("所选版本不包含此文章")?;
    let restored_blob = repository
        .find_blob(blob_id)
        .map_err(|e| e.message().to_string())?;
    let restored = std::str::from_utf8(restored_blob.content())
        .map_err(|_| "所选版本不是有效 UTF-8 Markdown")?;
    atomic_write(&file, restored)?;
    let now = fs::read_to_string(&file).map_err(|e| e.to_string())?;
    commit_document_content(&repository, &relative, &now, "恢复选定版本", None)?;
    conn.execute(
        "UPDATE documents SET title=?1, updated_at=?2, content_hash=?3 WHERE id=?4",
        params![
            title_for(&now, &file),
            Utc::now().to_rfc3339(),
            digest(&now),
            id
        ],
    )
    .map_err(|e| e.to_string())?;
    document_from_file(id, &file, &workspace)
}
