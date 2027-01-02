pub(crate) mod engagement;
pub(crate) mod accounts;
pub(crate) mod moltskin;
pub(crate) mod viewport;
use self::process::{moltskin_executable, status_view, wait_for_devtools};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::process::{Command, Stdio};
mod reconnect;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const MAX_DEBUGGER_JSON: usize = 2 * 1024 * 1024;
const MAX_PAGE_TEXT: usize = 60_000;
const MCP_PROFILE: &str = "creatorrelay-moltskin";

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
    presentation: Option<(u64, String)>,
    child: Option<reconnect::Process>,
    lease: Option<std::fs::File>,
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
    hardware_seed: Option<u32>,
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
        let executable = moltskin_executable().ok();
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
            hardware_seed: None,
            state: Arc::new(Mutex::new(BrowserState {
                presentation: None,
                child: None,
                lease: None,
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
            state.lease = None;
            state.devtools_port = None;
            state.current_platform_id = None;
            state.current_target_id = None;
            state.current_url = None;
            state.current_page_status = None;
            state.staged_content_id = None;
            state.last_error = Some(format!("Moltskin 进程已退出：{status}"));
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
        self.connect_internal(true)
    }

    fn connect_internal(&self, launch: bool) -> Result<BrowserBridgeStatus, String> {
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
        state.lease = None;
        state.current_platform_id = None;
        state.current_target_id = None;
        state.current_url = None;
        state.current_page_status = None;
        state.staged_content_id = None;
        state.presentation = None;
        let profile = state.profile_directory.clone();
        state.devtools_port = None;
        let lease = reconnect::lease(&profile)?;
        if reconnect::attach(&mut state, self.hardware_seed)? {
            state.lease = Some(lease);
            return Ok(status_view(&state));
        }
        if !launch {
            return Ok(status_view(&state));
        }
        if let Err(error) = process::prepare_profile(&profile) {
            state.last_error = Some(error.clone());
            return Err(error);
        }
        let executable = state
            .executable
            .clone()
            .or_else(|| moltskin_executable().ok())
            .ok_or_else(|| "请安装 Moltskin 内核或设置 CREATORRELAY_MOLTSKIN_PATH".to_string())?;
        state.executable = Some(executable.clone());
        let mut child = Command::new(&executable)
            .args(
                self.hardware_seed
                    .map(|n| format!("--moltskin-hardware-seed={n}")),
            )
            .arg("--remote-debugging-port=0")
            .arg("--remote-debugging-address=127.0.0.1")
            .arg(format!("--user-data-dir={}", profile.display()))
            .arg("--no-first-run")
            .arg("--no-default-browser-check")
            .arg("--disable-extensions")
            .arg("--disable-sync")
            .arg("--headless=new")
            .arg("--window-size=1360,840")
            .arg("--force-device-scale-factor=1")
            .arg("--disable-backgrounding-occluded-windows")
            .arg("about:blank")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| format!("无法启动专用 Moltskin：{error}"))?;
        state.last_error = None;
        drop(state);
        let result = wait_for_devtools(
            &mut child,
            &profile,
            Instant::now() + Duration::from_secs(15),
        );
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        let (port, version) = match result {
            Ok(result) => result,
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                state.last_error = Some(error.clone());
                return Err(error);
            }
        };
        state.child = Some(reconnect::Process::Spawned(child));
        state.lease = Some(lease);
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
        state.shutdown()?;
        state.current_platform_id = None;
        state.current_target_id = None;
        state.current_url = None;
        state.current_page_status = None;
        state.staged_content_id = None;
        state.devtools_port = None;
        state.presentation = None;
        Ok(status_view(&state))
    }
}
impl BrowserState {
    fn shutdown(&mut self) -> Result<(), String> {
        let Some(child) = self.child.as_mut() else {
            return Ok(());
        };
        if child.try_wait().map_err(|e| e.to_string())?.is_none() {
            // Chromium needs a normal shutdown to flush its persistent cookie store.
            if let Some(port) = self.devtools_port
                && let Ok(version) =
                    tabs::get_json(&format!("http://127.0.0.1:{port}/json/version"))
                && let Some(ws) = version["webSocketDebuggerUrl"].as_str()
                && ws.starts_with(&format!("ws://127.0.0.1:{port}/devtools/browser/"))
                && child.matches_endpoint(ws)
                && let Ok(mut c) = cdp::Session::connect(ws)
            {
                let _ = c.set_timeout(2);
                let _ = c.call("Browser.close", serde_json::json!({}));
                let deadline = Instant::now() + Duration::from_secs(4);
                while Instant::now() < deadline && matches!(child.try_wait(), Ok(None)) {
                    std::thread::sleep(Duration::from_millis(30));
                }
            }
            match child {
                reconnect::Process::Spawned(process) => {
                    if matches!(process.try_wait(), Ok(None)) {
                        process.kill().map_err(|e| e.to_string())?;
                    }
                    process.wait().map_err(|e| e.to_string())?;
                }
                #[cfg(target_os = "macos")]
                reconnect::Process::Recovered { .. } => {
                    if matches!(child.try_wait(), Ok(None)) {
                        return Err("旧浏览器暂未关闭，请稍后重试".into());
                    }
                }
            }
        }
        self.child = None;
        self.lease = None;
        Ok(())
    }
}
impl Drop for BrowserState {
    fn drop(&mut self) {
        let _ = self.shutdown();
    }
}

#[cfg(test)]
mod tests;

mod navigation;

mod page;

mod process;

mod tabs;

mod snapshot;

mod forms;
pub(crate) use forms::Field;

mod cdp;

mod actions;
pub(crate) mod platforms;
