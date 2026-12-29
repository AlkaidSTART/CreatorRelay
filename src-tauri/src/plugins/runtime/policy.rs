use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    path::{Component, Path, PathBuf},
};

#[derive(Clone)]
pub(super) struct HostPolicy {
    pub(super) grants: HashSet<String>,
    pub(super) workspace: Option<PathBuf>,
    pub(super) account_ref: Option<String>,
}

impl HostPolicy {
    pub(super) fn empty() -> Self {
        Self {
            grants: HashSet::new(),
            workspace: None,
            account_ref: None,
        }
    }

    pub(super) fn handle(&self, method: &str, params: &Value) -> Value {
        let denied = |code: &str, message: &str| {
            json!({
              "ok": false,
              "error": { "code": code, "message": message }
            })
        };

        match method {
            "credentials.get" => {
                if !self.grants.contains("account.credentials") {
                    return denied(
                        "PERMISSION_DENIED",
                        "用户尚未授予 account.credentials；插件不能读取账号会话或凭据",
                    );
                }
                json!({
                  "ok": true,
                  "result": {
                    "proxy": "credential-service",
                    "accountRef": self.account_ref,
                    "rawAccess": false,
                    "sessionScope": "publish-only"
                  }
                })
            }
            "workspace.read" => {
                if !self.grants.contains("workspace.read") {
                    return denied(
                        "PERMISSION_DENIED",
                        "用户尚未授予 workspace.read；插件不能读取工作区素材",
                    );
                }
                let Some(path) = params.get("path").and_then(Value::as_str) else {
                    return denied("INVALID_ARGUMENT", "workspace.read 缺少 path");
                };
                let Some(root) = &self.workspace else {
                    return denied("WORKSPACE_UNAVAILABLE", "当前没有活动工作区");
                };
                if !path_is_within_workspace(root, Path::new(path)) {
                    return denied("PATH_OUTSIDE_WORKSPACE", "请求路径不在当前授权工作区内");
                }
                let asset_hash = format!("{:x}", Sha256::digest(path.as_bytes()));
                json!({
                  "ok": true,
                  "result": {
                    "proxy": "asset-service",
                    "assetRef": format!("asset:{asset_hash}"),
                    "rawPath": false
                  }
                })
            }
            "network.request" => {
                if !self.grants.contains("network") {
                    return denied(
                        "PERMISSION_DENIED",
                        "用户尚未授予 network；插件不能通过 Core 发起网络请求",
                    );
                }
                json!({
                  "ok": true,
                  "result": {
                    "proxy": "network-proxy",
                    "rawAccess": false,
                    "status": "not_implemented_in_m4",
                    "message": "M4 仅验证网络权限门，发布网络代理在 M6 实现"
                  }
                })
            }
            "database.query" | "database.open" | "sqlite.open" => denied(
                "FORBIDDEN",
                "插件不能访问 Core SQLite；所有业务数据必须通过公开的 Core 服务",
            ),
            "keychain.read" | "credentials.readRaw" => denied(
                "FORBIDDEN_RAW_CREDENTIAL",
                "插件不能读取 Keychain 或原始 Cookie/Token",
            ),
            _ => denied("METHOD_NOT_FOUND", "Core 主机 API 不存在该方法"),
        }
    }
}

fn path_is_within_workspace(root: &Path, requested: &Path) -> bool {
    let normalized_requested = normalize_lexically(requested);
    let normalized_root = normalize_lexically(root);
    normalized_requested.starts_with(&normalized_root)
}

fn normalize_lexically(path: &Path) -> PathBuf {
    let mut output = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                output.pop();
            }
            other => output.push(other.as_os_str()),
        }
    }
    output
}
