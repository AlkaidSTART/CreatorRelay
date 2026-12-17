use crate::app::{AppState, log_command_outcome};
use crate::operations;
use tauri::State;

#[tauri::command]
pub(crate) fn sync_platform_works(
    input: operations::SyncPlatformWorksInput,
    state: State<'_, AppState>,
) -> Result<operations::SyncRunResult, String> {
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    let result = operations::sync_platform_works(&mut conn, &state.plugin_runtime, &input);
    log_command_outcome(
        &state,
        "operations.sync",
        &format!("account={} adapter={}", input.account_id, input.adapter_id),
        &result,
    );
    result
}

#[tauri::command]
pub(crate) fn list_external_works(
    filter: Option<operations::ExternalWorkFilter>,
    state: State<'_, AppState>,
) -> Result<Vec<operations::ExternalWork>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    operations::list_external_works(&conn, &filter.unwrap_or_default())
}

#[tauri::command]
pub(crate) fn get_external_work_detail(
    work_id: String,
    state: State<'_, AppState>,
) -> Result<operations::ExternalWork, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    operations::external_work(&conn, &work_id)
}

#[tauri::command]
pub(crate) fn list_sync_runs(
    limit: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<operations::SyncRunResult>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    operations::list_sync_runs(&conn, limit.unwrap_or(20).min(200))
}
