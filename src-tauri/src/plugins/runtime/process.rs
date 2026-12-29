use super::{AdapterManifest, HostPolicy, PluginRuntime, sandbox::safe_entry_path};
use crate::plugins::manifest::RuntimeKind;
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    io::{BufRead, BufReader, Read, Write},
    path::Path,
    process::{Child, ChildStdin, Command, Stdio},
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

const MAX_STDERR_BYTES: usize = 8 * 1024;

impl PluginRuntime {
    pub(super) fn spawn_process(
        &self,
        manifest: &AdapterManifest,
        plugin_dir: &Path,
        data_dir: &Path,
        grants: &HashSet<String>,
    ) -> Result<(AdapterProcess, bool), String> {
        let sandboxed = self.sandbox_available;
        let mut command = if sandboxed {
            let profile = self.sandbox_profile(manifest, plugin_dir, data_dir, grants);
            let mut command = Command::new("/usr/bin/sandbox-exec");
            command.arg("-p").arg(profile).arg("--");
            command
        } else {
            Command::new(&self.runner_executable)
        };

        match manifest.runtime.kind {
            RuntimeKind::CoreTestRunner => {
                if !sandboxed {
                    command = Command::new(&self.runner_executable);
                } else {
                    command.arg(&self.runner_executable);
                }
                command.arg("--adapter-runner");
                command.arg("--profile");
                command.arg(manifest.runtime.profile.as_deref().unwrap_or("healthy"));
            }
            RuntimeKind::Executable => {
                let entry = safe_entry_path(plugin_dir, &manifest.entry)?;
                if sandboxed {
                    command.arg(&entry);
                } else {
                    command = Command::new(&entry);
                }
            }
        }

        command
            .current_dir(plugin_dir)
            .env_clear()
            .env("HOME", data_dir)
            .env("TMPDIR", data_dir.join("tmp"))
            .env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")
            .env("LANG", "en_US.UTF-8")
            .env("CREATORRELAY_ADAPTER_ID", &manifest.id)
            .env("CREATORRELAY_ADAPTER_VERSION", &manifest.version)
            .env("CREATORRELAY_PLUGIN_DIR", plugin_dir)
            .env("CREATORRELAY_PLUGIN_DATA_DIR", data_dir)
            .env(
                "CREATORRELAY_SANDBOX_ACTIVE",
                if sandboxed { "1" } else { "0" },
            )
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let mut child = command
            .spawn()
            .map_err(|error| format!("无法启动 Adapter 进程：{error}"))?;
        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "无法连接 Adapter stdin".to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "无法连接 Adapter stdout".to_string())?;
        let stderr = child
            .stderr
            .take()
            .ok_or_else(|| "无法连接 Adapter stderr".to_string())?;
        let (sender, receiver) = mpsc::channel::<String>();
        thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines() {
                match line {
                    Ok(line) => {
                        if sender.send(line).is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        });
        let stderr_buffer = Arc::new(Mutex::new(String::new()));
        let stderr_clone = Arc::clone(&stderr_buffer);
        thread::spawn(move || {
            let mut reader = BufReader::new(stderr);
            let mut chunk = [0_u8; 1024];
            loop {
                match reader.read(&mut chunk) {
                    Ok(0) => break,
                    Ok(read) => {
                        if let Ok(mut text) = stderr_clone.lock() {
                            text.push_str(&String::from_utf8_lossy(&chunk[..read]));
                            if text.len() > MAX_STDERR_BYTES {
                                let start = text.len() - MAX_STDERR_BYTES;
                                *text = text[start..].to_string();
                            }
                        }
                    }
                    Err(_) => break,
                }
            }
        });

        Ok((
            AdapterProcess {
                child,
                stdin,
                receiver,
                stderr: stderr_buffer,
                failed: false,
            },
            sandboxed,
        ))
    }
}

pub(super) struct AdapterProcess {
    child: Child,
    stdin: ChildStdin,
    receiver: mpsc::Receiver<String>,
    stderr: Arc<Mutex<String>>,
    failed: bool,
}

impl AdapterProcess {
    pub(super) fn is_alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    pub(super) fn request(
        &mut self,
        method: &str,
        params: Value,
        policy: &HostPolicy,
        timeout: Duration,
    ) -> Result<Value, String> {
        if self.failed {
            return Err("Adapter 进程已因上一次超时或协议错误关闭".to_string());
        }
        let request_id = Uuid::new_v4().to_string();
        let request = json!({
          "type": "request",
          "id": request_id,
          "method": method,
          "params": params
        });
        let mut serialized = serde_json::to_vec(&request)
            .map_err(|error| format!("无法编码 Adapter 请求：{error}"))?;
        serialized.push(b'\n');
        self.stdin
            .write_all(&serialized)
            .and_then(|_| self.stdin.flush())
            .map_err(|error| format!("无法写入 Adapter stdin：{error}"))?;

        let deadline = Instant::now() + timeout;
        loop {
            let remaining = deadline
                .checked_duration_since(Instant::now())
                .unwrap_or_else(|| Duration::from_millis(0));
            if remaining.is_zero() {
                self.fail_with_timeout(method);
                return Err(format!(
                    "Adapter 响应超时（{} ms，方法 {method}）",
                    timeout.as_millis()
                ));
            }
            let line = match self.receiver.recv_timeout(remaining) {
                Ok(line) => line,
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    self.fail_with_timeout(method);
                    return Err(format!(
                        "Adapter 响应超时（{} ms，方法 {method}）",
                        timeout.as_millis()
                    ));
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    let _ = self.child.wait();
                    self.failed = true;
                    let stderr = self.stderr_snapshot();
                    return Err(if stderr.is_empty() {
                        "Adapter 进程已退出或崩溃".to_string()
                    } else {
                        format!("Adapter 进程已退出或崩溃：{stderr}")
                    });
                }
            };
            let message: Value = serde_json::from_str(&line)
                .map_err(|error| format!("Adapter 返回非 JSON 协议消息：{error}"))?;
            match message.get("type").and_then(Value::as_str) {
                Some("hostCall") => {
                    let call_id = message
                        .get("callId")
                        .and_then(Value::as_str)
                        .ok_or_else(|| "Adapter hostCall 缺少 callId".to_string())?;
                    let host_method = message
                        .get("method")
                        .and_then(Value::as_str)
                        .ok_or_else(|| "Adapter hostCall 缺少 method".to_string())?;
                    let host_params = message.get("params").cloned().unwrap_or(Value::Null);
                    let outcome = policy.handle(host_method, &host_params);
                    let host_result = json!({
                      "type": "hostResult",
                      "callId": call_id,
                      "ok": outcome.get("ok").and_then(Value::as_bool).unwrap_or(false),
                      "result": outcome.get("result").cloned().unwrap_or(Value::Null),
                      "error": outcome.get("error").cloned().unwrap_or(Value::Null)
                    });
                    let mut encoded = serde_json::to_vec(&host_result)
                        .map_err(|error| format!("无法编码 hostResult：{error}"))?;
                    encoded.push(b'\n');
                    self.stdin
                        .write_all(&encoded)
                        .and_then(|_| self.stdin.flush())
                        .map_err(|error| format!("无法写入 Adapter hostResult：{error}"))?;
                }
                Some("response") => {
                    if message.get("id").and_then(Value::as_str) != Some(request_id.as_str()) {
                        return Err("Adapter 返回了不匹配的请求 ID".to_string());
                    }
                    if message.get("ok").and_then(Value::as_bool).unwrap_or(false) {
                        return Ok(message.get("result").cloned().unwrap_or(Value::Null));
                    }
                    let error = message.get("error").cloned().unwrap_or(Value::Null);
                    let code = error
                        .get("code")
                        .and_then(Value::as_str)
                        .unwrap_or("ADAPTER_ERROR");
                    let text = error
                        .get("message")
                        .and_then(Value::as_str)
                        .unwrap_or("Adapter 返回失败");
                    return Err(format!("{code}: {text}"));
                }
                Some(other) => {
                    self.failed = true;
                    return Err(format!("Adapter 协议违规：未知消息类型 `{other}`"));
                }
                None => {
                    self.failed = true;
                    return Err("Adapter 协议违规：消息缺少 type".to_string());
                }
            }
        }
    }

    fn fail_with_timeout(&mut self, method: &str) {
        self.failed = true;
        let _ = self.child.kill();
        let _ = self.child.wait();
        let _ = method;
    }

    fn stderr_snapshot(&self) -> String {
        self.stderr
            .lock()
            .map(|text| text.trim().replace(['\r', '\n'], " | "))
            .unwrap_or_default()
    }

    pub(super) fn wait_or_kill(&mut self, timeout: Duration) {
        let started = Instant::now();
        loop {
            match self.child.try_wait() {
                Ok(Some(_)) => return,
                Ok(None) if started.elapsed() < timeout => {
                    thread::sleep(Duration::from_millis(20));
                }
                _ => {
                    let _ = self.child.kill();
                    let _ = self.child.wait();
                    return;
                }
            }
        }
    }
}

impl Drop for PluginRuntime {
    fn drop(&mut self) {
        let processes = self
            .processes
            .lock()
            .map(|mut processes| std::mem::take(&mut *processes))
            .unwrap_or_default();
        for process in processes.values() {
            if let Ok(mut process) = process.lock() {
                let _ = process.child.kill();
                let _ = process.child.wait();
            }
        }
    }
}
