use crate::app::{AppState, log_command_outcome};
use crate::shared::fs::atomic_write;
use crate::workspace::assets::validate_asset_references;
use crate::workspace::documents::{
    digest, document_from_file, document_matches_query, ensure_base_hash, title_for,
};
use crate::workspace::history::{
    commit_document_content, ensure_document_history, managed_history_path, open_history_repository,
};
use crate::workspace::index::{database_document_path, sync_index};
use crate::workspace::paths::resolve_document;
use crate::workspace::settings::active_workspace;
use crate::workspace::types::{Document, DocumentContent};
use chrono::Utc;
use rusqlite::params;
use std::fs;
use tauri::State;
use uuid::Uuid;
use walkdir::WalkDir;

#[tauri::command]
pub(crate) fn list_documents(
    query: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<Document>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let Some(workspace) = active_workspace(&conn)? else {
        return Ok(Vec::new());
    };
    sync_index(&conn, &workspace, Some(&state.history_root))?;
    let filter = query.unwrap_or_default().trim().to_lowercase();
    let mut output = Vec::new();
    for entry in WalkDir::new(workspace.join("articles"))
        .follow_links(false)
        .into_iter()
    {
        let entry = entry.map_err(|e| e.to_string())?;
        if !entry.file_type().is_file()
            || entry
                .path()
                .extension()
                .and_then(|extension| extension.to_str())
                != Some("md")
        {
            continue;
        }
        let relative = entry
            .path()
            .strip_prefix(&workspace)
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .replace('\\', "/");
        let database_path = database_document_path(&workspace, &relative)?;
        let id: String = conn
            .query_row(
                "SELECT id FROM documents WHERE path = ?1",
                [&database_path],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        let document = document_from_file(id, entry.path(), &workspace)?;
        if document_matches_query(&document, entry.path(), &filter)? {
            output.push(document);
        }
    }
    output.sort_by(|left, right| right.updated_at.cmp(&left.updated_at));
    Ok(output)
}

#[tauri::command]
pub(crate) fn read_document(
    path: String,
    state: State<'_, AppState>,
) -> Result<DocumentContent, String> {
    let requested_path = path.clone();
    let result = (|| {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
        let path = resolve_document(&workspace, &path)?;
        let content = fs::read_to_string(path).map_err(|_| "文档读取失败".to_string())?;
        Ok(DocumentContent {
            content_hash: digest(&content),
            content,
        })
    })();
    if result.is_err() {
        log_command_outcome(
            &state,
            "ipc.document.read",
            &format!("path={requested_path}"),
            &result,
        );
    }
    result
}

#[tauri::command]
pub(crate) fn create_document(
    title: String,
    state: State<'_, AppState>,
) -> Result<Document, String> {
    let requested_title = title.trim().to_string();
    let result = (|| {
        if requested_title.is_empty() {
            return Err("标题不能为空".to_string());
        }
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
        let id = Uuid::new_v4().to_string();
        let relative = format!("articles/{id}/article.md");
        let path = resolve_document(&workspace, &relative)?;
        let title_yaml = serde_json::to_string(&requested_title).map_err(|e| e.to_string())?;
        let created_at = Utc::now().to_rfc3339();
        let content = format!(
            "---\nid: {id}\ntitle: {title_yaml}\ncreated_at: {created_at}\nupdated_at: {created_at}\ntags: []\nstatus: draft\n---\n\n# {requested_title}\n\n"
        );
        atomic_write(&path, &content)?;
        let history = open_history_repository(&state.history_root, &workspace)?;
        commit_document_content(&history, &relative, &content, "创建文章", None)?;
        let database_path = database_document_path(&workspace, &relative)?;
        conn.execute(
            "INSERT INTO documents(id, path, title, updated_at, content_hash) VALUES(?1, ?2, ?3, ?4, ?5)",
            params![id, database_path, requested_title, created_at, digest(&content)],
        )
        .map_err(|e| e.to_string())?;
        document_from_file(id, &path, &workspace)
    })();
    log_command_outcome(
        &state,
        "ipc.document.create",
        &format!("title_length={}", requested_title.chars().count()),
        &result,
    );
    result
}

#[tauri::command]
pub(crate) fn preserve_external_document(
    path: String,
    state: State<'_, AppState>,
) -> Result<DocumentContent, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    let file = resolve_document(&workspace, &path)?;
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
    commit_document_content(&repository, &relative, &current, "检测到外部版本", None)?;
    Ok(DocumentContent {
        content_hash: digest(&current),
        content: current,
    })
}

#[tauri::command]
pub(crate) fn save_document(
    path: String,
    content: String,
    base_hash: Option<String>,
    state: State<'_, AppState>,
) -> Result<Document, String> {
    let requested_path = path.clone();
    let result = (|| {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
        let file = resolve_document(&workspace, &path)?;
        let database_path = database_document_path(&workspace, &path)?;
        let id: String = conn
            .query_row(
                "SELECT id FROM documents WHERE path = ?1",
                [&database_path],
                |row| row.get(0),
            )
            .map_err(|_| "文档索引记录不存在".to_string())?;
        let existing = fs::read_to_string(&file).map_err(|_| "文档读取失败".to_string())?;
        ensure_base_hash(&existing, base_hash.as_deref())?;
        if existing == content {
            return document_from_file(id, &file, &workspace);
        }
        validate_asset_references(&workspace, &path, &content)?;
        atomic_write(&file, &content)?;
        conn.execute(
            "UPDATE documents SET title=?1, updated_at=?2, content_hash=?3 WHERE id=?4",
            params![
                title_for(&content, &file),
                Utc::now().to_rfc3339(),
                digest(&content),
                id
            ],
        )
        .map_err(|e| e.to_string())?;
        document_from_file(id, &file, &workspace)
    })();
    log_command_outcome(
        &state,
        "ipc.document.save",
        &format!("path={requested_path}"),
        &result,
    );
    result
}
