use super::AppState;
use crate::{browser_bridge, database, logging, mcp, plugins};
use rusqlite::Connection;
use std::{fs, path::PathBuf, sync::Mutex, time::Instant};
use tauri::{AppHandle, Manager};

fn app_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("creatorrelay.sqlite3"))
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(debug_assertions)]
    if let Ok(path) = std::env::var("CREATORRELAY_DATA_DIR")
        && !path.trim().is_empty()
    {
        return Ok(PathBuf::from(path));
    }
    app.path().app_data_dir().map_err(|e| e.to_string())
}

pub(crate) fn initialize(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = app_data_dir(app.handle()).map_err(std::io::Error::other)?;
    fs::create_dir_all(&data_dir).map_err(std::io::Error::other)?;
    let database_path = app_db_path(app.handle()).map_err(std::io::Error::other)?;
    let log_path = logging::initialize(&data_dir).map_err(std::io::Error::other)?;
    let mut conn = Connection::open(&database_path).map_err(std::io::Error::other)?;
    let migration = match database::migrate(&mut conn) {
        Ok(report) => report,
        Err(error) => {
            let _ = logging::append_log(
                &log_path,
                "error",
                "startup.migration",
                &format!("数据库迁移失败 error={error}"),
            );
            eprintln!("CreatorRelay startup migration failed: {error}");
            return Err(Box::new(std::io::Error::other(format!(
                "数据库迁移失败：{error}"
            ))));
        }
    };
    let _ = logging::append_log(
        &log_path,
        "info",
        "startup.ready",
        &format!(
            "应用初始化完成 schema_from={} schema_to={} applied={:?} data_dir={}",
            migration.from_version,
            migration.to_version,
            migration.applied_versions,
            data_dir.to_string_lossy()
        ),
    );
    let history_root = data_dir.join("article-history");
    let platform_session_root = data_dir.join("platform-sessions");
    let plugin_root = data_dir.join("plugins");
    let runner_executable = std::env::current_exe()
        .map_err(|error| std::io::Error::other(format!("无法定位应用运行时：{error}")))?;
    let plugin_runtime = plugins::PluginRuntime::new(
        plugin_root,
        data_dir.clone(),
        database_path.clone(),
        runner_executable.clone(),
    )
    .map_err(std::io::Error::other)?;
    let mcp_settings = mcp::get_settings(&conn).unwrap_or_default();
    let mcp_host = mcp::McpHost::new(runner_executable);
    let browser_bridge =
        browser_bridge::BrowserBridge::new_with_database(data_dir.clone(), database_path.clone())
            .map_err(std::io::Error::other)?;
    if let Err(error) = mcp_host.start(Some(mcp::McpHostConfig {
        auto_restart: mcp_settings.auto_restart,
        max_restarts: mcp_settings.max_restarts,
    })) {
        let _ = logging::append_log(
            &log_path,
            "warn",
            "startup.mcp",
            &format!(
                "本地 MCP Server 启动失败 error={}",
                mcp::redact_text(&error)
            ),
        );
    }
    let environments = browser_bridge::accounts::Environments::default();
    app.manage(AppState {
        db: Mutex::new(conn),
        history_root,
        platform_session_root,
        data_dir,
        database_path,
        log_path,
        started_at: Instant::now(),
        plugin_runtime,
        mcp_host,
        streams: Default::default(),
        environments,
        browser_bridge,
    });

    // Process ownership checks and CDP handshakes must not delay the first window.
    #[cfg(target_os = "macos")]
    {
        let handle = app.handle().clone();
        tauri::async_runtime::spawn_blocking(move || {
            let state = handle.state::<AppState>();
            let result = Connection::open_with_flags(
                &state.database_path,
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
            )
            .map_err(|e| e.to_string())
            .and_then(|reader| {
                state.environments.restore(
                    &reader,
                    &state.platform_session_root,
                    &state.database_path,
                )
            });
            if let Err(e) = result {
                let _ = logging::append_log(&state.log_path, "warn", "startup.browser", &e);
            }
        });
    }
    Ok(())
}
