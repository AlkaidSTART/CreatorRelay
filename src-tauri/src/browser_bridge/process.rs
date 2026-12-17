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

pub(super) fn chrome_executable() -> Result<PathBuf, String> {
    if let Some(path) = std::env::var_os("CREATORRELAY_CHROME_PATH") {
        let path = PathBuf::from(path);
        return if path.is_file() {
            Ok(path)
        } else {
            Err("CREATORRELAY_CHROME_PATH 不是有效文件".to_string())
        };
    }
    #[cfg(target_os = "macos")]
    {
        let candidates = [
            PathBuf::from("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
            PathBuf::from(format!(
                "{}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                std::env::var("HOME").unwrap_or_default()
            )),
        ];
        candidates
            .into_iter()
            .find(|path| path.is_file())
            .ok_or_else(|| {
                "找不到 Google Chrome；请安装 Chrome 或设置 CREATORRELAY_CHROME_PATH".to_string()
            })
    }
    #[cfg(target_os = "windows")]
    {
        let roots = [
            std::env::var_os("PROGRAMFILES"),
            std::env::var_os("PROGRAMFILES(X86)"),
            std::env::var_os("LOCALAPPDATA"),
        ];
        roots
            .into_iter()
            .flatten()
            .map(PathBuf::from)
            .map(|root| root.join("Google/Chrome/Application/chrome.exe"))
            .find(|path| path.is_file())
            .ok_or_else(|| "找不到 Google Chrome；请设置 CREATORRELAY_CHROME_PATH".to_string())
    }
    #[cfg(target_os = "linux")]
    {
        for name in [
            "google-chrome",
            "google-chrome-stable",
            "chromium",
            "chromium-browser",
        ] {
            if let Ok(path) = which(name) {
                return Ok(path);
            }
        }
        Err("找不到 Chrome/Chromium；请设置 CREATORRELAY_CHROME_PATH".to_string())
    }
}

#[cfg(target_os = "linux")]
fn which(name: &str) -> Result<PathBuf, String> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    std::env::split_paths(&path)
        .map(|dir| dir.join(name))
        .find(|candidate| candidate.is_file())
        .ok_or_else(|| format!("未找到 {name}"))
}

pub(super) fn wait_for_devtools(profile: &Path, deadline: Instant) -> Result<(u16, Value), String> {
    let port_file = profile.join("DevToolsActivePort");
    loop {
        if let Ok(contents) = std::fs::read_to_string(&port_file)
            && let Some(port) = contents
                .lines()
                .next()
                .and_then(|line| line.parse::<u16>().ok())
        {
            match get_json(&format!("http://127.0.0.1:{port}/json/version")) {
                Ok(value) => return Ok((port, value)),
                Err(error) if Instant::now() < deadline => {
                    let _ = error;
                    thread::sleep(Duration::from_millis(150));
                }
                Err(error) => return Err(format!("Chrome DevTools 端点未就绪：{error}")),
            }
        }
        if Instant::now() >= deadline {
            return Err("Chrome 未在限时内创建随机 DevTools 端口".to_string());
        }
        thread::sleep(Duration::from_millis(150));
    }
}
