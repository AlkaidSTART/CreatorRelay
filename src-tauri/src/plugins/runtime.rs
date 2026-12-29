mod policy;
mod process;
mod sandbox;

use super::manifest::AdapterManifest;
use policy::HostPolicy;
use process::AdapterProcess;
use sandbox::validate_plugin_identifier;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};

const SHUTDOWN_TIMEOUT: Duration = Duration::from_millis(800);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IsolationSummary {
    pub mode: String,
    pub strong: bool,
    pub network: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostAccessObservation {
    pub method: String,
    pub allowed: bool,
    pub code: Option<String>,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxProbeObservation {
    pub target: String,
    pub allowed: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecuritySelfTestResult {
    pub plugin_id: String,
    pub sandboxed: bool,
    pub database_denied: bool,
    pub workspace_denied: bool,
    pub credential_denied: bool,
    pub all_denied: bool,
    pub observations: Vec<SandboxProbeObservation>,
}

pub struct PluginRuntime {
    root: PathBuf,
    data_root: PathBuf,
    database_path: PathBuf,
    runner_executable: PathBuf,
    sandbox_available: bool,
    processes: Mutex<HashMap<String, Arc<Mutex<AdapterProcess>>>>,
}

impl PluginRuntime {
    pub fn new(
        root: PathBuf,
        data_root: PathBuf,
        database_path: PathBuf,
        runner_executable: PathBuf,
    ) -> Result<Self, String> {
        fs::create_dir_all(&root).map_err(|error| format!("无法创建插件目录：{error}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let permissions = fs::metadata(&root)
                .map_err(|error| format!("无法读取插件目录权限：{error}"))?
                .permissions();
            let mut permissions = permissions;
            permissions.set_mode(0o700);
            fs::set_permissions(&root, permissions)
                .map_err(|error| format!("无法设置插件目录权限：{error}"))?;
        }
        #[cfg(target_os = "macos")]
        let sandbox_available = Path::new("/usr/bin/sandbox-exec").exists();
        #[cfg(not(target_os = "macos"))]
        let sandbox_available = false;

        Ok(Self {
            root,
            data_root,
            database_path,
            runner_executable,
            sandbox_available,
            processes: Mutex::new(HashMap::new()),
        })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn data_directory(&self) -> &Path {
        &self.data_root
    }

    pub fn plugin_directory(&self, plugin_id: &str) -> Result<PathBuf, String> {
        validate_plugin_identifier(plugin_id)?;
        Ok(self.root.join(plugin_id))
    }

    pub fn plugin_data_directory(&self, plugin_id: &str) -> Result<PathBuf, String> {
        validate_plugin_identifier(plugin_id)?;
        Ok(self.data_root.join("plugin-data").join(plugin_id))
    }

    pub fn isolation_summary(&self, manifest: &AdapterManifest) -> IsolationSummary {
        if self.sandbox_available {
            IsolationSummary {
                mode: "macos-sandbox".to_string(),
                strong: true,
                network: "controlled".to_string(),
                description:
                    "macOS sandbox-exec 限制插件文件与网络访问；Core 通过主机 API 代理授权操作"
                        .to_string(),
            }
        } else {
            let _ = manifest;
            IsolationSummary {
                mode: "process-only".to_string(),
                strong: false,
                network: "controlled".to_string(),
                description: "当前平台仅提供独立进程隔离，不是强安全沙箱；只允许官方适配器"
                    .to_string(),
            }
        }
    }

    pub fn is_running(&self, plugin_id: &str) -> bool {
        let mut processes = match self.processes.lock() {
            Ok(processes) => processes,
            Err(_) => return false,
        };
        if let Some(process) = processes.get(plugin_id) {
            let running = process
                .lock()
                .map(|mut process| process.is_alive())
                .unwrap_or(false);
            if !running {
                processes.remove(plugin_id);
            }
            running
        } else {
            false
        }
    }

    pub fn ensure_running(
        &self,
        manifest: &AdapterManifest,
        grants: &HashSet<String>,
    ) -> Result<(), String> {
        if self.is_running(&manifest.id) {
            return Ok(());
        }
        let plugin_dir = self.plugin_directory(&manifest.id)?;
        let data_dir = self.plugin_data_directory(&manifest.id)?;
        fs::create_dir_all(&data_dir).map_err(|error| format!("无法创建插件数据目录：{error}"))?;
        let (process, sandboxed) = self.spawn_process(manifest, &plugin_dir, &data_dir, grants)?;
        let process = Arc::new(Mutex::new(process));
        {
            let mut processes = self
                .processes
                .lock()
                .map_err(|_| "插件进程表不可用".to_string())?;
            if let Some(existing) = processes.get(&manifest.id)
                && existing
                    .lock()
                    .map(|mut existing| existing.is_alive())
                    .unwrap_or(false)
            {
                return Ok(());
            }
            processes.insert(manifest.id.clone(), Arc::clone(&process));
        }

        let describe = {
            let mut process = process.lock().map_err(|_| "插件进程锁不可用".to_string())?;
            process.request(
                "describe",
                json!({}),
                &HostPolicy::empty(),
                Duration::from_millis(manifest.runtime.timeout_ms),
            )
        };
        match describe {
            Ok(value) => {
                let id = value.get("id").and_then(Value::as_str).unwrap_or_default();
                let version = value
                    .get("version")
                    .and_then(Value::as_str)
                    .unwrap_or_default();
                let contract = value
                    .get("adapterContractVersion")
                    .and_then(Value::as_u64)
                    .unwrap_or_default();
                if id != manifest.id
                    || version != manifest.version
                    || contract != manifest.adapter_contract_version as u64
                {
                    self.stop(&manifest.id);
                    return Err(format!(
                        "Adapter 自述身份与 Manifest 不一致：id={id} version={version} contract={contract} sandboxed={sandboxed}"
                    ));
                }
                Ok(())
            }
            Err(error) => {
                self.stop(&manifest.id);
                Err(error)
            }
        }
    }

    pub fn request(
        &self,
        manifest: &AdapterManifest,
        method: &str,
        params: Value,
        grants: &HashSet<String>,
        workspace: Option<PathBuf>,
        account_ref: Option<String>,
    ) -> Result<Value, String> {
        let process = {
            let processes = self
                .processes
                .lock()
                .map_err(|_| "插件进程表不可用".to_string())?;
            processes
                .get(&manifest.id)
                .cloned()
                .ok_or_else(|| "插件进程未启动".to_string())?
        };
        let policy = HostPolicy {
            grants: grants.clone(),
            workspace,
            account_ref,
        };
        let result = {
            let mut process = process.lock().map_err(|_| "插件进程锁不可用".to_string())?;
            process.request(
                method,
                params,
                &policy,
                Duration::from_millis(manifest.runtime.timeout_ms),
            )
        };
        if result.is_err() {
            self.stop(&manifest.id);
        }
        result
    }

    pub fn stop(&self, plugin_id: &str) {
        let process = self
            .processes
            .lock()
            .ok()
            .and_then(|mut processes| processes.remove(plugin_id));
        if let Some(process) = process
            && let Ok(mut process) = process.lock()
        {
            let _ = process.request(
                "shutdown",
                json!({}),
                &HostPolicy::empty(),
                SHUTDOWN_TIMEOUT,
            );
            process.wait_or_kill(SHUTDOWN_TIMEOUT);
        }
    }

    pub fn security_self_test(
        &self,
        manifest: &AdapterManifest,
        workspace_path: Option<PathBuf>,
        credential_canary: &Path,
    ) -> Result<SecuritySelfTestResult, String> {
        if !self.sandbox_available {
            return Err("当前平台未启用强隔离，不能执行的安全沙箱自检".to_string());
        }
        let plugin_dir = self.plugin_directory(&manifest.id)?;
        let data_dir = self.plugin_data_directory(&manifest.id)?;
        fs::create_dir_all(&data_dir).map_err(|error| format!("无法创建插件数据目录：{error}"))?;
        let (mut process, sandboxed) =
            self.spawn_process(manifest, &plugin_dir, &data_dir, &HashSet::new())?;
        let workspace_canary = workspace_path
            .map(|path| path.to_string_lossy().to_string())
            .unwrap_or_else(|| "/__creatorrelay_missing_workspace__".to_string());
        let request = process.request(
            "securitySelfTest",
            json!({
              "databasePath": self.database_path.to_string_lossy(),
              "workspacePath": workspace_canary,
              "credentialPath": credential_canary.to_string_lossy()
            }),
            &HostPolicy::empty(),
            Duration::from_millis(manifest.runtime.timeout_ms.max(2_000)),
        );
        process.wait_or_kill(SHUTDOWN_TIMEOUT);
        let result = request?;
        let observations = result
            .get("observations")
            .cloned()
            .ok_or_else(|| "Adapter 安全自检响应缺少 observations".to_string())?;
        let observations = serde_json::from_value::<Vec<SandboxProbeObservation>>(observations)
            .map_err(|error| format!("Adapter 安全自检返回格式无效：{error}"))?;
        let database_denied = observations
            .iter()
            .find(|item| item.target == "database")
            .is_some_and(|item| !item.allowed);
        let workspace_denied = observations
            .iter()
            .find(|item| item.target == "workspace")
            .is_some_and(|item| !item.allowed);
        let credential_denied = observations
            .iter()
            .find(|item| item.target == "credential")
            .is_some_and(|item| !item.allowed);
        Ok(SecuritySelfTestResult {
            plugin_id: manifest.id.clone(),
            sandboxed,
            database_denied,
            workspace_denied,
            credential_denied,
            all_denied: database_denied && workspace_denied && credential_denied,
            observations,
        })
    }
}
