use crate::app::AppState;
use crate::browser_bridge;
use tauri::State;

#[tauri::command]
pub(crate) fn creator_browser_status(
    state: State<'_, AppState>,
    account_id: Option<String>,
) -> Result<browser_bridge::BrowserBridgeStatus, String> {
    state.running_browser(account_id.as_deref())?.status()
}

#[tauri::command]
pub(crate) fn creator_browser_stop(
    state: State<'_, AppState>,
    account_id: String,
) -> Result<browser_bridge::BrowserBridgeStatus, String> {
    state.running_browser(Some(&account_id))?.stop()
}
