use super::tabs::get_json;
use super::{BrowserBridgeStatus, BrowserState};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

pub(super) fn status_view(state: &BrowserState) -> BrowserBridgeStatus {
    BrowserBridgeStatus {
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
    }
}

pub(super) fn moltskin_executable() -> Result<PathBuf, String> {
    let mut path = std::env::var_os("CREATORRELAY_MOLTSKIN_PATH").map(PathBuf::from);
    #[cfg(target_os = "macos")]
    if path.is_none() {
        path = std::env::var_os("HOME").map(|home| PathBuf::from(home).join("Library/Application Support/CreatorRelay/moltskin/Moltskin Browser.app/Contents/MacOS/Chromium"));
    }
    path.filter(|p| p.is_absolute() && p.is_file())
        .ok_or_else(|| "请安装 Moltskin 内核或设置 CREATORRELAY_MOLTSKIN_PATH".into())
}

// A Chromium SingletonLock is a symlink to hostname-pid. Never remove the
// live owner's port file or reuse a debugging endpoint from another process.
pub(super) fn prepare_profile(profile: &Path) -> Result<(), String> {
    #[cfg(unix)]
    if let Ok(lock) = std::fs::read_link(profile.join("SingletonLock"))
        && let Some(pid) = lock
            .to_str()
            .and_then(|s| s.rsplit_once('-'))
            .and_then(|(_, s)| s.parse::<u32>().ok())
            .filter(|p| *p > 0)
        && std::process::Command::new("/bin/ps")
            .args(["-p", &pid.to_string(), "-o", "pid="])
            .output()
            .is_ok_and(|o| o.status.success() && !o.stdout.is_empty())
    {
        return Err(format!(
            "此账号的 Moltskin 仍在运行（进程 {pid}）。请关闭旧窗口或退出旧版 CreatorRelay 后重试。"
        ));
    }
    match std::fs::remove_file(profile.join("DevToolsActivePort")) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("无法清理旧的 Moltskin 端口文件：{e}")),
    }
}

pub(super) fn wait_for_devtools(
    child: &mut std::process::Child,
    profile: &Path,
    deadline: Instant,
) -> Result<(u16, Value), String> {
    let port_file = profile.join("DevToolsActivePort");
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            return Err(format!(
                "Moltskin 在端口就绪前退出（{status}），请检查账号目录是否被其他实例占用。"
            ));
        }
        if let Ok(contents) = std::fs::read_to_string(&port_file)
            && let Some(port) = contents
                .lines()
                .next()
                .and_then(|line| line.parse::<u16>().ok())
        {
            match get_json(&format!("http://127.0.0.1:{port}/json/version")) {
                Ok(value) => {
                    let path = contents.lines().nth(1).unwrap_or_default();
                    if path.starts_with("/devtools/browser/")
                        && value["webSocketDebuggerUrl"] == format!("ws://127.0.0.1:{port}{path}")
                    {
                        return Ok((port, value));
                    }
                }
                Err(error) if Instant::now() < deadline => {
                    let _ = error;
                    thread::sleep(Duration::from_millis(150));
                }
                Err(error) => return Err(format!("Moltskin DevTools 端点未就绪：{error}")),
            }
        }
        if Instant::now() >= deadline {
            return Err("Moltskin 未在限时内创建随机 DevTools 端口".to_string());
        }
        thread::sleep(Duration::from_millis(150));
    }
}
