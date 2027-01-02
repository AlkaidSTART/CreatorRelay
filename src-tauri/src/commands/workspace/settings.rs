use crate::app::{AppState, log_command_outcome};
use crate::workspace::index::sync_index;
use crate::workspace::settings::{active_workspace, set_workspace, setup_workspace};
use crate::workspace::types::WorkspaceInfo;
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub(crate) fn get_workspace(state: State<'_, AppState>) -> Result<Option<WorkspaceInfo>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    Ok(active_workspace(&conn)?.map(|path| WorkspaceInfo {
        name: path
            .file_name()
            .and_then(|part| part.to_str())
            .unwrap_or("CreatorRelay")
            .to_string(),
        path: path.to_string_lossy().to_string(),
    }))
}

#[tauri::command]
pub(crate) fn set_workspace_path(
    path: String,
    state: State<'_, AppState>,
) -> Result<WorkspaceInfo, String> {
    let requested_path = path.clone();
    let result = (|| {
        let path = PathBuf::from(path)
            .canonicalize()
            .map_err(|_| "工作区路径不存在或不可访问".to_string())?;
        if !path.is_dir() {
            return Err("请选择一个文件夹作为工作区".to_string());
        }
        setup_workspace(&path)?;
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        sync_index(&conn, &path, Some(&state.history_root))?;
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        set_workspace(&tx, &path)?;
        crate::operations::backfill_versions(&tx)?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(WorkspaceInfo {
            name: path
                .file_name()
                .and_then(|part| part.to_str())
                .unwrap_or("CreatorRelay")
                .to_string(),
            path: path.to_string_lossy().to_string(),
        })
    })();
    log_command_outcome(
        &state,
        "ipc.workspace.set",
        &format!("requested_path={requested_path}"),
        &result,
    );
    result
}

#[tauri::command]
pub(crate) fn rebuild_workspace_index(state: State<'_, AppState>) -> Result<usize, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = active_workspace(&conn)?.ok_or("请先选择工作区")?;
    sync_index(&conn, &workspace, Some(&state.history_root))?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    crate::operations::backfill_versions(&tx)?;
    tx.commit().map_err(|e| e.to_string())?;
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM documents", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;
    usize::try_from(count).map_err(|_| "文档数量超出可表示范围".to_string())
}
