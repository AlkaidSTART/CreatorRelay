use super::documents::document_from_file;
use super::history::{commit_document_content, ensure_document_history, open_history_repository};
use super::settings::active_workspace;
use rusqlite::OptionalExtension;
use rusqlite::{Connection, params};
use std::fs;
use std::path::Path;
use uuid::Uuid;
use walkdir::WalkDir;

pub(crate) fn database_document_path(workspace: &Path, relative: &str) -> Result<String, String> {
    let canonical_workspace = workspace.canonicalize().map_err(|e| e.to_string())?;
    let path = canonical_workspace.join(relative);
    Ok(path.to_string_lossy().to_string())
}

pub(crate) fn normalize_legacy_paths(conn: &Connection, workspace: &Path) -> Result<(), String> {
    let legacy_workspace = active_workspace(conn)?.unwrap_or_else(|| workspace.to_path_buf());
    let mut statement = conn
        .prepare("SELECT id, path FROM documents")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|e| e.to_string())?;
    let legacy = rows
        .filter_map(Result::ok)
        .filter(|(_, path)| !Path::new(path).is_absolute())
        .collect::<Vec<_>>();
    drop(statement);
    for (id, path) in legacy {
        let absolute = database_document_path(&legacy_workspace, &path)?;
        conn.execute(
            "UPDATE documents SET path=?1 WHERE id=?2",
            params![absolute, id],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub(crate) fn sync_index(
    conn: &Connection,
    workspace: &Path,
    history_root: Option<&Path>,
) -> Result<(), String> {
    if !workspace.is_dir() {
        return Err("工作区路径不可用，请重新选择工作区".to_string());
    }
    normalize_legacy_paths(conn, workspace)?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut seen_paths = Vec::new();
    for entry in WalkDir::new(workspace.join("articles"))
        .follow_links(false)
        .into_iter()
    {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if !entry.file_type().is_file()
            || path.extension().and_then(|extension| extension.to_str()) != Some("md")
        {
            continue;
        }
        if fs::symlink_metadata(path)
            .map_err(|e| e.to_string())?
            .file_type()
            .is_symlink()
        {
            continue;
        }
        let relative = path
            .strip_prefix(workspace)
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .replace('\\', "/");
        let database_path = database_document_path(workspace, &relative)?;
        seen_paths.push(database_path.clone());
        let indexed: Option<(String, String)> = tx
            .query_row(
                "SELECT id, content_hash FROM documents WHERE path = ?1",
                [&database_path],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let id = indexed
            .as_ref()
            .map(|(id, _)| id.clone())
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let document = document_from_file(id.clone(), path, workspace)?;
        let previous_hash = indexed.as_ref().map(|(_, hash)| hash.as_str());
        if let Some(history_root) = history_root {
            if previous_hash.is_some_and(|hash| hash != document.content_hash) {
                let history = open_history_repository(history_root, workspace)?;
                let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
                ensure_document_history(&history, &tx, &id, &relative, &content)?;
                commit_document_content(&history, &relative, &content, "检测到外部修改", None)?;
            } else if previous_hash.is_none() {
                let history = open_history_repository(history_root, workspace)?;
                let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
                commit_document_content(&history, &relative, &content, "导入工作区文章", None)?;
            }
        }
        tx.execute(
            "INSERT INTO documents(id, path, title, updated_at, content_hash) VALUES(?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(path) DO UPDATE SET title=excluded.title, updated_at=excluded.updated_at, content_hash=excluded.content_hash",
            params![document.id, database_path, document.title, document.updated_at, document.content_hash],
        )
        .map_err(|e| e.to_string())?;
    }
    let articles_prefix = workspace
        .canonicalize()
        .map_err(|e| e.to_string())?
        .join("articles")
        .to_string_lossy()
        .to_string();
    let mut statement = tx
        .prepare("SELECT id, path FROM documents")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|e| e.to_string())?;
    let stale = rows
        .filter_map(Result::ok)
        .filter(|(_, path)| {
            path.starts_with(&format!("{articles_prefix}/")) && !seen_paths.contains(path)
        })
        .collect::<Vec<_>>();
    drop(statement);
    for (id, _) in stale {
        tx.execute("DELETE FROM documents WHERE id=?1", [&id])
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}
