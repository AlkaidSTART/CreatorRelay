use crate::app::AppState;
use crate::operations;
use tauri::State;

#[tauri::command]
pub(crate) fn get_analytics_trend(
    query: operations::AnalyticsQuery,
    state: State<'_, AppState>,
) -> Result<operations::AnalyticsResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    operations::analytics_trend(&conn, &query)
}

#[tauri::command]
pub(crate) fn get_operations_dashboard(
    filter: Option<operations::DashboardFilter>,
    state: State<'_, AppState>,
) -> Result<operations::OperationsDashboard, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "数据库状态不可用".to_string())?;
    operations::operations_dashboard(&conn, &filter.unwrap_or_default())
}

#[tauri::command]
pub(crate) fn get_content_performance(
    content_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<serde_json::Value>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let workspace = crate::workspace::settings::active_workspace(&conn)?.ok_or("请先选择工作区")?;
    operations::content_performance(&conn, &workspace, &content_id)
}

#[tauri::command]
pub(crate) fn confirm_publication(
    task_id: String,
    work_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let mut conn = state.db.lock().map_err(|e| e.to_string())?;
    operations::confirm_publication(&mut conn, &task_id, &work_id)
}
