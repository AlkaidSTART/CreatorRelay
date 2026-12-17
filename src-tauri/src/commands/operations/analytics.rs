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
