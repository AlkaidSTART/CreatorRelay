use super::{BrowserState, cdp::Session, tabs::get_json};
use std::{fs::File, path::Path, process::Child};

#[derive(Debug)]
pub(super) enum Process {
    Spawned(Child),
    #[cfg(target_os = "macos")]
    Recovered {
        lock: std::path::PathBuf,
        owner: std::path::PathBuf,
        socket: std::net::TcpStream,
        endpoint: String,
    },
}

impl Process {
    pub(super) fn try_wait(&mut self) -> std::io::Result<Option<String>> {
        match self {
            Self::Spawned(child) => Ok(child.try_wait()?.map(|s| s.to_string())),
            #[cfg(target_os = "macos")]
            Self::Recovered {
                lock,
                owner,
                socket,
                ..
            } => {
                let same_lock = std::fs::read_link(lock).ok().as_ref() == Some(owner);
                let connected = match socket.peek(&mut [0; 1]) {
                    Err(e) => e.kind() == std::io::ErrorKind::WouldBlock,
                    Ok(n) => n != 0,
                };
                Ok((!connected || !same_lock).then(|| "原会话已断开".into()))
            }
        }
    }
    pub(super) fn matches_endpoint(&self, ws: &str) -> bool {
        match self {
            Self::Spawned(_) => true,
            #[cfg(target_os = "macos")]
            Self::Recovered { endpoint, .. } => ws == endpoint,
        }
    }
}

pub(super) fn lease(profile: &Path) -> Result<File, String> {
    let file = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(profile.join("CreatorRelay.lock"))
        .map_err(|e| format!("无法锁定浏览器目录：{e}"))?;
    file.try_lock().map_err(
        |_| "此账号的 Moltskin 仍在运行，已由另一个 CreatorRelay 实例管理。请在原窗口操作。",
    )?;
    Ok(file)
}

#[cfg(target_os = "macos")]
fn output(program: &str, args: &[&str]) -> Result<String, String> {
    let out = std::process::Command::new(program)
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("无法核对原浏览器进程，请稍后重试".into());
    }
    String::from_utf8(out.stdout).map_err(|_| "无法解析原浏览器信息".into())
}

#[cfg(target_os = "macos")]
pub(super) fn attach(state: &mut BrowserState, seed: Option<u32>) -> Result<bool, String> {
    let Some(seed) = seed else { return Ok(false) };
    let profile = &state.profile_directory;
    let lock = profile.join("SingletonLock");
    let Ok(owner) = std::fs::read_link(&lock) else {
        return Ok(false);
    };
    let pid = owner
        .to_str()
        .and_then(|s| s.rsplit_once('-'))
        .and_then(|(_, v)| v.parse::<u32>().ok())
        .filter(|n| *n > 1)
        .ok_or("账号目录锁异常，已保留原环境")?
        .to_string();
    let ps = std::process::Command::new("/bin/ps")
        .args(["-ww", "-p", &pid, "-o", "ppid=,command="])
        .output()
        .map_err(|e| e.to_string())?;
    if !ps.status.success() {
        return Ok(false);
    }
    let cmd = String::from_utf8(ps.stdout).map_err(|_| "无法解析浏览器启动参数")?;
    let (parent, command) = cmd
        .trim()
        .split_once(char::is_whitespace)
        .ok_or("无法核对浏览器归属")?;
    if parent != "1" {
        return Err(format!(
            "此账号的 Moltskin 仍在运行（进程 {pid}），请在原窗口操作。"
        ));
    }
    let exe = state.executable.as_ref().ok_or("未找到本机 Moltskin")?;
    let expected = format!(
        "{} --moltskin-hardware-seed={seed} --remote-debugging-port=0 --remote-debugging-address=127.0.0.1 --user-data-dir={} --no-first-run ",
        exe.display(),
        profile.display()
    );
    if !command.trim_start().starts_with(&expected)
        || command.matches("--user-data-dir=").count() != 1
    {
        return Err("原浏览器的程序、账号目录或环境标识不匹配，未连接".into());
    }
    let listeners = output(
        "/usr/sbin/lsof",
        &["-nP", "-a", "-p", &pid, "-iTCP", "-sTCP:LISTEN", "-Fun"],
    )?;
    let user = output("/usr/bin/id", &["-u"])?;
    let ports: Vec<u16> = listeners
        .lines()
        .filter_map(|s| s.strip_prefix("n127.0.0.1:")?.parse().ok())
        .collect();
    let [port] = ports.as_slice() else {
        return Err("无法唯一确定原浏览器端口，请稍后重试".into());
    };
    if !listeners
        .lines()
        .any(|line| line == format!("u{}", user.trim()))
    {
        return Err("原进程属于其他用户".into());
    }
    // Older releases could delete the file on a failed second launch. Only
    // fall back to the verified process's single loopback listener if absent.
    let recorded = match std::fs::read_to_string(profile.join("DevToolsActivePort")) {
        Ok(contents) => Some(contents),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.to_string()),
    };
    let version = get_json(&format!("http://127.0.0.1:{port}/json/version"))?;
    let endpoint = version["webSocketDebuggerUrl"]
        .as_str()
        .ok_or("缺少浏览器端点")?;
    let path = endpoint
        .strip_prefix(&format!("ws://127.0.0.1:{port}"))
        .ok_or("浏览器地址异常")?;
    if !path
        .strip_prefix("/devtools/browser/")
        .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
        || recorded.as_ref().is_some_and(|s| {
            s.lines().next().and_then(|v| v.parse::<u16>().ok()) != Some(*port)
                || s.lines().nth(1) != Some(path)
        })
    {
        return Err("浏览器端口文件与进程不一致，已保留原环境".into());
    }
    let mut session = Session::connect(endpoint)?;
    session.set_timeout(3)?;
    let processes = session.call("SystemInfo.getProcessInfo", serde_json::json!({}))?;
    if !processes["result"]["processInfo"]
        .as_array()
        .is_some_and(|ps| {
            ps.iter().any(|p| {
                p["type"] == "browser"
                    && p["id"].as_u64().map(|n| n.to_string()).as_ref() == Some(&pid)
            })
        })
        || std::fs::read_link(&lock).ok().as_ref() != Some(&owner)
    {
        return Err("未通过浏览器进程核对，已停止恢复".into());
    }
    let socket = session.socket()?;
    socket.set_nonblocking(true).map_err(|e| e.to_string())?;
    state.child = Some(Process::Recovered {
        lock,
        owner,
        socket,
        endpoint: endpoint.to_owned(),
    });
    state.devtools_port = Some(*port);
    state.browser_version = version["Browser"].as_str().map(str::to_owned);
    state.last_error = None;
    Ok(true)
}

#[cfg(not(target_os = "macos"))]
pub(super) fn attach(_: &mut BrowserState, _: Option<u32>) -> Result<bool, String> {
    Ok(false)
}
