use serde::{Deserialize, Serialize};

pub const KNOWN_PERMISSIONS: [&str; 5] = [
    "network",
    "account.credentials",
    "workspace.read",
    "workspace.write",
    "platform.publish",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PermissionRequest {
    pub id: String,
    pub required: bool,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PermissionDefinition {
    pub id: &'static str,
    pub label: &'static str,
    pub risk: &'static str,
    pub description: &'static str,
}

pub fn permission_definition(permission_id: &str) -> Option<PermissionDefinition> {
    match permission_id {
        "network" => Some(PermissionDefinition {
            id: "network",
            label: "网络访问",
            risk: "medium",
            description: "仅通过 Core 网络代理发起已批准请求；插件进程默认不能直接联网。",
        }),
        "account.credentials" => Some(PermissionDefinition {
            id: "account.credentials",
            label: "账号会话代理",
            risk: "high",
            description: "仅可获得 Core 签发的账号作用域引用，不能读取 Cookie、Token 或 Keychain 原文。",
        }),
        "workspace.read" => Some(PermissionDefinition {
            id: "workspace.read",
            label: "读取工作区素材",
            risk: "high",
            description: "通过受控资产服务读取用户选择的文档/素材，不会获得任意工作区路径。",
        }),
        "workspace.write" => Some(PermissionDefinition {
            id: "workspace.write",
            label: "写入工作区素材",
            risk: "high",
            description: "通过 Core 写入受控导出目录；插件进程不能直接修改工作区。",
        }),
        "platform.publish" => Some(PermissionDefinition {
            id: "platform.publish",
            label: "平台发布",
            risk: "high",
            description: "调用已授权账号对应的发布能力；每次载荷仍需经过 Core 的形态与完整性校验。",
        }),
        _ => None,
    }
}
