use crate::app::AppState;
use crate::browser_bridge;
use tauri::State;

#[tauri::command]
pub(crate) fn creator_browser_status(
    state: State<'_, AppState>,
) -> Result<browser_bridge::BrowserBridgeStatus, String> {
    state
        .running_browser(state.environments.selected().as_deref())?
        .status()
}

#[tauri::command]
pub(crate) fn creator_browser_stop(
    state: State<'_, AppState>,
) -> Result<browser_bridge::BrowserBridgeStatus, String> {
    state
        .running_browser(state.environments.selected().as_deref())?
        .stop()
}
