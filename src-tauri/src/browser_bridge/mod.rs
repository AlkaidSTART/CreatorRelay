use self::process::{chrome_executable, status_view, wait_for_devtools};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const MAX_DEBUGGER_JSON: usize = 2 * 1024 * 1024;
const MAX_PAGE_TEXT: usize = 60_000;
const MCP_PROFILE: &str = "creatorrelay-mcp-browser";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserBridgeStatus {
    pub state: String,
    pub devtools_ready: bool,
    pub isolated_profile: bool,
    pub browser_version: Option<String>,
    pub current_platform_id: Option<String>,
    pub current_url: Option<String>,
    pub current_page_status: Option<String>,
    pub staged_content_id: Option<String>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserPageSnapshot {
    pub platform_id: String,
    pub platform_name: String,
    pub url: String,
    pub title: String,
    pub text: String,
    pub page_status: String,
    pub captured_at: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserStageReceipt {
    pub platform_id: String,
    pub platform_name: String,
    pub content_id: String,
    pub url: String,
    pub page_status: String,
    pub uploaded_media_count: usize,
    pub uploaded_cover: bool,
    pub title_filled: bool,
    pub body_filled: bool,
    pub tags_filled: usize,
    pub captured_at: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserSubmitReceipt {
    pub platform_id: String,
    pub content_id: String,
    pub mode: String,
    pub button_label: String,
    pub clicked: bool,
    pub url: String,
    pub page_status: String,
    pub captured_at: String,
    pub note: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CdpTarget {
    id: String,
    #[serde(rename = "type")]
    target_type: String,
    url: String,
    title: String,
    #[serde(rename = "webSocketDebuggerUrl")]
    websocket_url: String,
}

#[derive(Debug)]
struct BrowserState {
    child: Option<Child>,
    profile_directory: PathBuf,
    executable: Option<PathBuf>,
    browser_version: Option<String>,
    current_platform_id: Option<String>,
    current_target_id: Option<String>,
    current_url: Option<String>,
    current_page_status: Option<String>,
    staged_content_id: Option<String>,
    last_error: Option<String>,
    devtools_port: Option<u16>,
}

#[derive(Debug, Clone)]
pub struct BrowserBridge {
    state: Arc<Mutex<BrowserState>>,
    operations: Arc<Mutex<()>>,
    database_path: PathBuf,
}

impl BrowserBridge {
    pub fn new(data_directory: PathBuf) -> Result<Self, String> {
        let database_path = data_directory.join("creatorrelay.sqlite3");
        Self::new_with_database(data_directory, database_path)
    }

    pub fn new_with_database(
        data_directory: PathBuf,
        database_path: PathBuf,
    ) -> Result<Self, String> {
        let executable = chrome_executable().ok();
        let profile_directory = data_directory.join(MCP_PROFILE);
        std::fs::create_dir_all(&profile_directory)
            .map_err(|error| format!("无法创建 MCP 浏览器专用配置：{error}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&profile_directory, std::fs::Permissions::from_mode(0o700))
                .map_err(|error| format!("无法保护 MCP 浏览器配置目录：{error}"))?;
        }
        Ok(Self {
            state: Arc::new(Mutex::new(BrowserState {
                child: None,
                profile_directory,
                executable,
                browser_version: None,
                current_platform_id: None,
                current_target_id: None,
                current_url: None,
                current_page_status: None,
                staged_content_id: None,
                last_error: None,
                devtools_port: None,
            })),
            operations: Arc::new(Mutex::new(())),
            database_path,
        })
    }

    pub fn status(&self) -> Result<BrowserBridgeStatus, String> {
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        if let Some(child) = state.child.as_mut()
            && let Some(status) = child.try_wait().map_err(|error| error.to_string())?
        {
            state.child = None;
            state.devtools_port = None;
            state.current_platform_id = None;
            state.current_target_id = None;
            state.current_url = None;
            state.current_page_status = None;
            state.staged_content_id = None;
            state.last_error = Some(format!("Chrome 进程已退出：{status}"));
        }
        Ok(BrowserBridgeStatus {
            state: if state.child.is_some() {
                "running"
            } else {
                "stopped"
            }
            .to_string(),
            devtools_ready: state.devtools_port.is_some(),
            isolated_profile: true,
            browser_version: state.browser_version.clone(),
            current_platform_id: state.current_platform_id.clone(),
            current_url: state.current_url.clone(),
            current_page_status: state.current_page_status.clone(),
            staged_content_id: state.staged_content_id.clone(),
            last_error: state.last_error.clone(),
        })
    }

    pub fn start(&self) -> Result<BrowserBridgeStatus, String> {
        let _operation = self.operations.lock().map_err(|error| error.to_string())?;
        self.start_internal()
    }

    fn start_internal(&self) -> Result<BrowserBridgeStatus, String> {
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        if let Some(child) = state.child.as_mut()
            && child
                .try_wait()
                .map_err(|error| error.to_string())?
                .is_none()
        {
            return Ok(status_view(&state));
        }
        state.child = None;
        let profile = state.profile_directory.clone();
        let _ = std::fs::remove_file(profile.join("DevToolsActivePort"));
        let executable = state
            .executable
            .clone()
            .or_else(|| chrome_executable().ok())
            .ok_or_else(|| {
                "找不到 Google Chrome/Chromium；请安装 Chrome 或设置 CREATORRELAY_CHROME_PATH"
                    .to_string()
            })?;
        state.executable = Some(executable.clone());
        let child = Command::new(&executable)
            .arg("--remote-debugging-port=0")
            .arg("--remote-debugging-address=127.0.0.1")
            .arg(format!("--user-data-dir={}", profile.display()))
            .arg("--no-first-run")
            .arg("--no-default-browser-check")
            .arg("--disable-extensions")
            .arg("--disable-sync")
            .arg("--new-window")
            .arg("about:blank")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| format!("无法启动专用 Chrome：{error}"))?;
        state.child = Some(child);
        state.last_error = None;
        drop(state);
        let (port, version) =
            match wait_for_devtools(&profile, Instant::now() + Duration::from_secs(15)) {
                Ok(result) => result,
                Err(error) => {
                    let mut state = self
                        .state
                        .lock()
                        .map_err(|lock_error| lock_error.to_string())?;
                    if let Some(mut child) = state.child.take() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                    state.devtools_port = None;
                    state.last_error = Some(error.clone());
                    return Err(error);
                }
            };
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        state.devtools_port = Some(port);
        state.browser_version = version
            .get("Browser")
            .and_then(Value::as_str)
            .map(str::to_owned);
        Ok(status_view(&state))
    }

    pub fn stop(&self) -> Result<BrowserBridgeStatus, String> {
        let _operation = self.operations.lock().map_err(|error| error.to_string())?;
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        if let Some(mut child) = state.child.take() {
            child
                .kill()
                .map_err(|error| format!("关闭 MCP Chrome 失败：{error}"))?;
            child
                .wait()
                .map_err(|error| format!("回收 MCP Chrome 失败：{error}"))?;
        }
        state.current_platform_id = None;
        state.current_target_id = None;
        state.current_url = None;
        state.current_page_status = None;
        state.staged_content_id = None;
        state.devtools_port = None;
        Ok(status_view(&state))
    }
}
impl Drop for BrowserBridge {
    fn drop(&mut self) {
        if Arc::strong_count(&self.state) == 1
            && let Ok(mut state) = self.state.lock()
            && let Some(mut child) = state.child.take()
        {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[cfg(test)]
mod tests;

mod navigation;

mod publishing;

mod process;

mod tabs;

mod snapshot;

mod forms;

mod cdp;
