use crate::ai;
use crate::app::AppState;
use tauri::State;

#[tauri::command]
pub(crate) fn list_ai_providers(
    state: State<'_, AppState>,
) -> Result<Vec<ai::AiProviderSummary>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    ai::list_providers(&conn)
}

#[tauri::command]
pub(crate) fn save_ai_provider(
    input: ai::AiProviderInput,
    state: State<'_, AppState>,
) -> Result<ai::AiProviderSummary, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    ai::save_provider_with_vault(&conn, &input, &ai::keyring_vault())
}

#[tauri::command]
pub(crate) fn delete_ai_provider(
    provider_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    ai::delete_provider_with_vault(&conn, &provider_id, &ai::keyring_vault())
}

#[tauri::command]
pub(crate) fn set_default_ai_provider(
    provider_id: String,
    state: State<'_, AppState>,
) -> Result<ai::AiProviderSummary, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    ai::set_default_provider(&conn, &provider_id)
}

#[tauri::command]
pub(crate) fn test_ai_provider(
    provider_id: String,
    state: State<'_, AppState>,
) -> Result<ai::AiTestResult, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    ai::test_provider_with_vault(&conn, &provider_id, &ai::keyring_vault())
}

#[tauri::command(async)]
pub(crate) fn ai_generate(
    request: ai::AiGenerateRequest,
    state: State<'_, AppState>,
) -> Result<ai::AiGenerateResult, String> {
    // Keep the main connection available while waiting for the model.
    let conn = rusqlite::Connection::open_with_flags(
        &state.database_path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE,
    )
    .map_err(|e| e.to_string())?;
    ai::generate_with_vault(&conn, &request, &ai::keyring_vault())
}

fn draft_key(state: &AppState, input: &ai::AiProviderInput) -> Result<String, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    ai::draft_key(&conn, input, &ai::keyring_vault())
}

#[tauri::command(async)]
pub(crate) fn discover_ai_models(
    input: ai::AiProviderInput,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    ai::discover_models(&input.base_url, &draft_key(&state, &input)?)
}

#[tauri::command(async)]
pub(crate) fn test_ai_draft(
    input: ai::AiProviderInput,
    state: State<'_, AppState>,
) -> Result<u64, String> {
    let key = draft_key(&state, &input)?;
    let started = std::time::Instant::now();
    ai::chat_completion(
        &input.base_url,
        &key,
        input.model.trim(),
        "Reply with the single word OK.",
        std::time::Duration::from_secs(15),
    )?;
    Ok(started.elapsed().as_millis() as u64)
}
