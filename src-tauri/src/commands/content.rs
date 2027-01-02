use crate::app::AppState;
use crate::content;
use crate::workspace::settings::require_active_workspace;
use tauri::{State, ipc::Response};

async fn run_blocking<T, F>(f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("后台任务执行失败: {e}"))?
}

#[tauri::command]
pub(crate) async fn list_content_packages(
    state: State<'_, AppState>,
) -> Result<Vec<content::ContentPackageSummary>, String> {
    let workspace = require_active_workspace(&state)?;
    run_blocking(move || content::list_content_packages(&workspace)).await
}

#[tauri::command]
pub(crate) async fn create_content_package(
    kind: content::ContentKind,
    title: String,
    state: State<'_, AppState>,
) -> Result<content::ContentPackage, String> {
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result =
        run_blocking(move || content::create_content_package(&workspace, kind, &title)).await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    crate::operations::index_source(
        &conn,
        &root,
        crate::operations::PublishSourceType::Content,
        &result.manifest.id,
    )
    .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    Ok(result)
}

#[tauri::command]
pub(crate) async fn read_content_package(
    package_id: String,
    state: State<'_, AppState>,
) -> Result<content::ContentPackage, String> {
    let workspace = require_active_workspace(&state)?;
    run_blocking(move || content::read_content_package(&workspace, &package_id)).await
}

#[tauri::command]
pub(crate) async fn save_content_package(
    package_id: String,
    input: content::ContentSaveInput,
    state: State<'_, AppState>,
) -> Result<content::ContentPackage, String> {
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result =
        run_blocking(move || content::save_content_package(&workspace, &package_id, input)).await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    crate::operations::index_source(
        &conn,
        &root,
        crate::operations::PublishSourceType::Content,
        &result.manifest.id,
    )
    .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    Ok(result)
}

#[tauri::command]
pub(crate) async fn import_content_asset(
    package_id: String,
    role: String,
    source_name: String,
    mime_type: String,
    bytes: Vec<u8>,
    state: State<'_, AppState>,
) -> Result<content::ContentAsset, String> {
    let workspace = require_active_workspace(&state)?;
    run_blocking(move || {
        content::import_content_asset(
            &workspace,
            &package_id,
            &role,
            &source_name,
            &mime_type,
            &bytes,
        )
    })
    .await
}

#[tauri::command]
pub(crate) async fn read_content_asset(
    package_id: String,
    asset_id: String,
    state: State<'_, AppState>,
) -> Result<Response, String> {
    let workspace = require_active_workspace(&state)?;
    let asset =
        run_blocking(move || content::read_content_asset(&workspace, &package_id, &asset_id))
            .await?;
    Ok(Response::new(asset.bytes))
}

#[tauri::command]
pub(crate) async fn derive_content_package(
    source_id: String,
    target_kind: content::ContentKind,
    title: Option<String>,
    state: State<'_, AppState>,
) -> Result<content::ContentPackage, String> {
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result = run_blocking(move || {
        content::derive_content_package(&workspace, &source_id, target_kind, title)
    })
    .await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    crate::operations::index_source(
        &conn,
        &root,
        crate::operations::PublishSourceType::Content,
        &result.manifest.id,
    )
    .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    Ok(result)
}

#[tauri::command]
pub(crate) async fn list_platform_drafts(
    content_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<content::PlatformDraft>, String> {
    let workspace = require_active_workspace(&state)?;
    run_blocking(move || content::list_platform_drafts(&workspace, content_id.as_deref())).await
}

#[tauri::command]
pub(crate) async fn create_platform_drafts(
    content_id: String,
    targets: Vec<content::DraftTarget>,
    state: State<'_, AppState>,
) -> Result<Vec<content::PlatformDraft>, String> {
    if targets.len() > 12 {
        return Err("一次最多生成 12 个平台稿".to_string());
    }
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result =
        run_blocking(move || content::create_platform_drafts(&workspace, &content_id, &targets))
            .await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    for result in &result {
        crate::operations::index_source(
            &conn,
            &root,
            crate::operations::PublishSourceType::PlatformDraft,
            &result.id,
        )
        .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    }
    Ok(result)
}

#[tauri::command]
pub(crate) async fn read_platform_draft(
    draft_id: String,
    state: State<'_, AppState>,
) -> Result<content::PlatformDraft, String> {
    let workspace = require_active_workspace(&state)?;
    run_blocking(move || content::read_platform_draft(&workspace, &draft_id)).await
}

#[tauri::command]
pub(crate) async fn save_platform_draft(
    draft_id: String,
    input: content::DraftSaveInput,
    state: State<'_, AppState>,
) -> Result<content::PlatformDraft, String> {
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result =
        run_blocking(move || content::save_platform_draft(&workspace, &draft_id, input)).await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    crate::operations::index_source(
        &conn,
        &root,
        crate::operations::PublishSourceType::PlatformDraft,
        &result.id,
    )
    .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    Ok(result)
}

#[tauri::command]
pub(crate) async fn acknowledge_platform_draft(
    draft_id: String,
    state: State<'_, AppState>,
) -> Result<content::PlatformDraft, String> {
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result =
        run_blocking(move || content::acknowledge_platform_draft_source(&workspace, &draft_id))
            .await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    crate::operations::index_source(
        &conn,
        &root,
        crate::operations::PublishSourceType::PlatformDraft,
        &result.id,
    )
    .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    Ok(result)
}

#[tauri::command]
pub(crate) async fn regenerate_platform_draft(
    draft_id: String,
    state: State<'_, AppState>,
) -> Result<content::PlatformDraft, String> {
    let workspace = require_active_workspace(&state)?;
    let root = workspace.clone();
    let result =
        run_blocking(move || content::regenerate_platform_draft(&workspace, &draft_id)).await?;
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    crate::operations::index_source(
        &conn,
        &root,
        crate::operations::PublishSourceType::PlatformDraft,
        &result.id,
    )
    .map_err(|e| format!("文件已保存，但内容版本登记失败：{e}"))?;
    Ok(result)
}

#[tauri::command]
pub(crate) async fn read_platform_draft_asset(
    draft_id: String,
    asset_id: String,
    state: State<'_, AppState>,
) -> Result<Response, String> {
    let workspace = require_active_workspace(&state)?;
    let asset =
        run_blocking(move || content::read_platform_draft_asset(&workspace, &draft_id, &asset_id))
            .await?;
    Ok(Response::new(asset.bytes))
}
