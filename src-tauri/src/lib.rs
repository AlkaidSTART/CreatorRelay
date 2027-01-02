pub mod ai;
pub mod browser_bridge;
pub mod content;
pub mod creator_centers;
pub mod database;
mod diagnostics;
pub mod ecosystem;

mod logging;
pub mod mcp;
pub mod operations;
mod platforms;
pub mod plugins;

mod app;
mod commands;
mod shared;
mod workspace;

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(app::initialize)
        .invoke_handler(tauri::generate_handler![
            commands::content::list_content_packages,
            commands::content::create_content_package,
            commands::content::read_content_package,
            commands::content::save_content_package,
            commands::content::import_content_asset,
            commands::content::read_content_asset,
            commands::content::derive_content_package,
            commands::content::list_platform_drafts,
            commands::content::create_platform_drafts,
            commands::content::read_platform_draft,
            commands::content::save_platform_draft,
            commands::content::acknowledge_platform_draft,
            commands::content::regenerate_platform_draft,
            commands::content::read_platform_draft_asset,
            commands::ai::list_ai_providers,
            commands::ai::save_ai_provider,
            commands::ai::delete_ai_provider,
            commands::ai::set_default_ai_provider,
            commands::ai::test_ai_provider,
            commands::ai::discover_ai_models,
            commands::ai::test_ai_draft,
            commands::ai::ai_generate,
            commands::workspace::get_workspace,
            commands::workspace::set_workspace_path,
            commands::workspace::list_documents,
            commands::workspace::rebuild_workspace_index,
            commands::workspace::read_document,
            commands::workspace::import_markdown,
            commands::workspace::import_document_bundle,
            commands::workspace::create_document,
            commands::workspace::save_document,
            commands::workspace::export_document_bundle,
            commands::workspace::import_workspace_asset,
            commands::workspace::list_document_assets_for_document,
            commands::workspace::read_workspace_asset,
            commands::workspace::reveal_workspace_asset,
            commands::workspace::preserve_external_document,
            commands::workspace::list_revisions,
            commands::workspace::create_document_revision,
            commands::workspace::restore_revision,
            commands::platforms::list_platform_catalog,
            commands::platforms::list_platform_accounts,
            commands::platforms::create_platform_account,
            commands::platforms::update_platform_account,
            commands::platforms::begin_platform_authentication,
            commands::platforms::cancel_platform_authentication,
            commands::platforms::complete_platform_authentication,
            commands::platforms::check_platform_account_status,
            commands::platforms::ensure_platform_account_active,
            commands::platforms::preview_platform_account_deletion,
            commands::platforms::delete_platform_account,
            commands::platforms::list_platform_audit_logs,
            commands::plugins::validate_adapter_manifest,
            commands::plugins::list_adapter_catalog,
            commands::plugins::list_plugins,
            commands::plugins::install_official_adapter,
            commands::plugins::save_plugin_permissions,
            commands::plugins::enable_plugin,
            commands::plugins::disable_plugin,
            commands::plugins::restart_plugin,
            commands::plugins::rollback_plugin,
            commands::plugins::probe_plugin_capabilities,
            commands::plugins::simulate_plugin_fault,
            commands::plugins::uninstall_plugin,
            commands::plugins::list_plugin_events,
            commands::plugins::run_plugin_security_self_test,
            commands::plugins::run_publish_payload_self_check,
            commands::plugins::validate_plugin_publish_input,
            commands::operations::create_publish_tasks,
            commands::operations::list_publish_tasks,
            commands::operations::prepare_publish_task,
            commands::operations::confirm_publish_task,
            commands::operations::cancel_publish_task,
            commands::operations::retry_publish_task,
            commands::operations::update_publish_task_schedule,
            commands::operations::resolve_uncertain_publish_task,
            commands::operations::export_manual_publish_package,
            commands::operations::complete_manual_publish_task,
            commands::operations::resume_account_publish_tasks,
            commands::operations::run_due_publish_tasks,
            commands::operations::sync_platform_works,
            commands::operations::list_external_works,
            commands::operations::get_external_work_detail,
            commands::operations::get_analytics_trend,
            commands::operations::get_content_performance,
            commands::operations::confirm_publication,
            commands::operations::get_operations_dashboard,
            commands::operations::list_sync_runs,
            commands::operations::list_publish_task_events,
            commands::operations::get_runtime_diagnostics,
            commands::operations::run_diagnostic_probe,
            commands::ecosystem::get_ecosystem_overview,
            commands::mcp::get_mcp_host_status,
            commands::mcp::start_mcp_server,
            commands::mcp::stop_mcp_server,
            commands::mcp::mcp_health_check,
            commands::creator_centers::list_creator_center_links,
            commands::creator_centers::save_creator_center_link,
            commands::browser_bridge::creator_browser_status,
            browser_bridge::moltskin::open_platform,
            browser_bridge::viewport::browser_view,
            browser_bridge::viewport::browser_input,
            browser_bridge::viewport::browser_stream,
            browser_bridge::viewport::browser_health,
            browser_bridge::viewport::browser_detach,
            browser_bridge::viewport::browser_link,
            browser_bridge::engagement::xhs_engage,
            browser_bridge::engagement::xhs_history,
            browser_bridge::viewport::browser_pick_files,
            browser_bridge::moltskin::xhs_browser_status,
            browser_bridge::moltskin::xhs_identity,
            browser_bridge::moltskin::xhs_compose,
            browser_bridge::platforms::platform_identity,
            browser_bridge::platforms::platform_compose,
            commands::browser_bridge::creator_browser_stop,
            commands::mcp::list_platform_mcp_servers,
            commands::mcp::mcp_list_tools,
            commands::mcp::mcp_cancel_tool,
            commands::mcp::get_mcp_settings,
            commands::mcp::save_mcp_settings,
            commands::mcp::mcp_preview_tool_call,
            commands::mcp::mcp_call_tool,
            commands::mcp::list_mcp_audit,
            commands::mcp::mcp_security_self_test,
            commands::mcp::list_assistant_threads,
            commands::mcp::create_assistant_thread,
            commands::mcp::get_assistant_thread,
            commands::mcp::delete_assistant_thread,
            commands::mcp::assistant_plan_message,
            commands::mcp::assistant_context_preview,
            commands::mcp::assistant_generate_reply
        ])
        .build(tauri::generate_context!())
        .expect("error while building CreatorRelay")
        .run(|handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                use tauri::Manager;
                if let Some(state) = handle.try_state::<app::AppState>()
                    && let Ok(environments) = state.browsers()
                {
                    for environment in environments {
                        let _ = environment.bridge.stop();
                    }
                }
            }
        });
}
