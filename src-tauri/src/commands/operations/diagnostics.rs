use crate::app::AppState;
use crate::diagnostics;
use crate::workspace::settings::active_workspace;
use tauri::State;

#[tauri::command]
pub(crate) fn get_runtime_diagnostics(
    state: State<'_, AppState>,
) -> Result<diagnostics::RuntimeDiagnostics, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    let workspace = active_workspace(&conn)?;
    diagnostics::collect(
        &conn,
        &state.data_dir,
        &state.database_path,
        &state.log_path,
        workspace,
        state.started_at.elapsed(),
    )
}

#[tauri::command]
pub(crate) fn run_diagnostic_probe(
    probe: String,
    request_context: Option<String>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    diagnostics::run_probe(&conn, &state.log_path, &probe, request_context.as_deref())
}
