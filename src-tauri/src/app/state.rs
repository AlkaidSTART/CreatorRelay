use crate::{browser_bridge, mcp, plugins};
use rusqlite::Connection;
use std::{path::PathBuf, sync::Mutex, time::Instant};

pub(crate) struct AppState {
    pub(crate) db: Mutex<Connection>,
    pub(crate) history_root: PathBuf,
    pub(crate) platform_session_root: PathBuf,
    pub(crate) data_dir: PathBuf,
    pub(crate) database_path: PathBuf,
    pub(crate) log_path: PathBuf,
    pub(crate) started_at: Instant,
    pub(crate) plugin_runtime: plugins::PluginRuntime,
    pub(crate) mcp_host: mcp::McpHost,
    pub(crate) streams: browser_bridge::viewport::Streams,
    pub(crate) environments: browser_bridge::accounts::Environments,
    pub(crate) browser_bridge: browser_bridge::BrowserBridge,
}
