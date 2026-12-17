use super::manifest::{AdapterManifest, CapabilityLevel, ContentKind, PermissionRequest};
use super::publish::PublishValidationResult;
use super::runtime::{HostAccessObservation, IsolationSummary};
use serde::Serialize;
use serde_json::Value;

pub const EMBEDDED_MANIFEST_SOURCES: [&str; 6] = [
    include_str!("../../../resources/plugins/test-adapter/manifest.json"),
    include_str!("../../../resources/plugins/video-adapter/manifest.json"),
    include_str!("../../../resources/plugins/sync-adapter/manifest.json"),
    include_str!("../../../resources/plugins/timeout-adapter/manifest.json"),
    include_str!("../../../resources/plugins/fault-adapter/manifest.json"),
    include_str!("../../../resources/plugins/probe-failure-adapter/manifest.json"),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PluginStatus {
    ReviewRequired,
    Ready,
    Enabled,
    Disabled,
    Error,
}

impl PluginStatus {
    fn as_str(self) -> &'static str {
        match self {
            Self::ReviewRequired => "REVIEW_REQUIRED",
            Self::Ready => "READY",
            Self::Enabled => "ENABLED",
            Self::Disabled => "DISABLED",
            Self::Error => "ERROR",
        }
    }

    fn parse(value: &str) -> Result<Self, String> {
        match value {
            "REVIEW_REQUIRED" => Ok(Self::ReviewRequired),
            "READY" => Ok(Self::Ready),
            "ENABLED" => Ok(Self::Enabled),
            "DISABLED" => Ok(Self::Disabled),
            "ERROR" => Ok(Self::Error),
            _ => Err(format!("未知插件状态：{value}")),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PluginSourceKind {
    Bundled,
    Local,
}

impl PluginSourceKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Bundled => "BUNDLED",
            Self::Local => "LOCAL",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrustLevel {
    Official,
    LocalUntrusted,
}

impl TrustLevel {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Official => "OFFICIAL",
            Self::LocalUntrusted => "LOCAL_UNTRUSTED",
        }
    }

    fn parse(value: &str) -> Result<Self, String> {
        match value {
            "OFFICIAL" => Ok(Self::Official),
            "LOCAL_UNTRUSTED" => Ok(Self::LocalUntrusted),
            _ => Err(format!("未知插件信任级别：{value}")),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginPermissionView {
    pub id: String,
    pub label: String,
    pub risk: String,
    pub description: String,
    pub reason: String,
    pub required: bool,
    pub granted: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityStateView {
    pub kind: ContentKind,
    pub label: String,
    pub declared_read: CapabilityLevel,
    pub declared_publish: CapabilityLevel,
    pub effective_read: CapabilityLevel,
    pub effective_publish: CapabilityLevel,
    pub source: String,
    pub reason: Option<String>,
    pub checked_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterCatalogEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub version: String,
    pub adapter_contract_version: u32,
    pub plugin_type: String,
    pub source: String,
    pub trust_level: String,
    pub permissions: Vec<PluginPermissionView>,
    pub capabilities: Vec<CapabilityStateView>,
    pub installed: bool,
    pub installable: bool,
    pub blocked_reason: Option<String>,
    pub isolation: IsolationSummary,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginSummary {
    pub id: String,
    pub name: String,
    pub description: String,
    pub version: String,
    pub adapter_contract_version: u32,
    pub plugin_type: String,
    pub runtime_kind: String,
    pub runtime_profile: Option<String>,
    pub entry: String,
    pub source: String,
    pub trust_level: String,
    pub status: PluginStatus,
    pub enabled: bool,
    pub runtime_state: String,
    pub sandboxed: bool,
    pub isolation: IsolationSummary,
    pub manifest_hash: String,
    pub install_path: String,
    pub installed_at: String,
    pub updated_at: String,
    pub last_error: Option<String>,
    pub previous_version: Option<String>,
    pub last_probe_at: Option<String>,
    pub permissions: Vec<PluginPermissionView>,
    pub capabilities: Vec<CapabilityStateView>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginProbeResult {
    pub plugin_id: String,
    pub account_ref: String,
    pub ok: bool,
    pub error: Option<String>,
    pub checked_at: String,
    pub sandboxed: bool,
    pub host_access: Vec<HostAccessObservation>,
    pub capabilities: Vec<CapabilityStateView>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginFaultResult {
    pub plugin_id: String,
    pub fault: String,
    pub error: String,
    pub status: PluginStatus,
    pub runtime_state: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginUninstallResult {
    pub plugin_id: String,
    pub deleted_plugin_files: bool,
    pub deleted_plugin_data: bool,
    pub retained_events: u64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginEvent {
    pub id: i64,
    pub plugin_id: String,
    pub plugin_version: String,
    pub action: String,
    pub detail: String,
    pub created_at: String,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PluginPermissionDecision {
    pub id: String,
    pub granted: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginPublishValidationResult {
    pub ok: bool,
    pub payload: PublishValidationResult,
    pub capability: Option<CapabilityLevel>,
    pub adapter_checked: bool,
    pub adapter_message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginCapabilityStatus {
    pub level: CapabilityLevel,
    pub reason: Option<String>,
    pub checked_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterPublishOutput {
    pub external_id: String,
    pub external_url: Option<String>,
    pub content_kind: ContentKind,
    pub media_order: Vec<u32>,
    pub cover_asset_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterSyncMetric {
    pub name: String,
    pub value: f64,
    pub unit: String,
    pub definition: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterSyncWork {
    pub external_id: String,
    pub title: String,
    pub content_type: String,
    pub content_kind: Option<ContentKind>,
    pub raw_fields: Value,
    pub url: Option<String>,
    pub published_at: String,
    pub captured_at: Option<String>,
    pub metrics: Vec<AdapterSyncMetric>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterSyncOutput {
    pub works: Vec<AdapterSyncWork>,
    pub errors: Vec<String>,
    pub next_cursor: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AdapterOperationError {
    pub code: String,
    pub message: String,
    pub uncertain: bool,
}

impl std::fmt::Display for AdapterOperationError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{}: {}", self.code, self.message)
    }
}

#[derive(Debug, Clone)]
struct PluginRow {
    id: String,
    name: String,
    version: String,
    adapter_contract_version: u32,
    runtime_kind: String,
    runtime_profile: Option<String>,
    entry: String,
    source: String,
    trust_level: TrustLevel,
    status: PluginStatus,
    enabled: bool,
    manifest_json: String,
    manifest_hash: String,
    previous_manifest_json: Option<String>,
    installed_at: String,
    updated_at: String,
    last_error: Option<String>,
    install_path: String,
    manifest: AdapterManifest,
    previous_manifest: Option<AdapterManifest>,
}

#[derive(Debug, Clone)]
struct CapabilityCheck {
    read: CapabilityLevel,
    publish: CapabilityLevel,
    reason: Option<String>,
    checked_at: String,
}

#[allow(dead_code)]
fn _assert_permission_request_type(_: &PermissionRequest) {}

mod catalog;
pub use catalog::{embedded_manifests, list_catalog, list_plugins, validate_manifest};

mod lifecycle;
pub use lifecycle::{
    disable_plugin, enable_plugin, install_manifest, install_official_plugin, restart_plugin,
    rollback_plugin, uninstall_plugin, update_plugin_manifest,
};

mod permissions;
pub use permissions::set_plugin_permissions;

mod capabilities;
pub use capabilities::probe_plugin_capabilities;

mod diagnostics;
pub use diagnostics::{security_self_test, simulate_plugin_fault};

mod events;
pub use events::list_plugin_events;

mod publishing;
pub use publishing::{
    execute_plugin_publish, payload_self_check, plugin_publish_capability,
    validate_plugin_publish_input,
};

mod sync;
pub use sync::execute_plugin_sync;

mod repository;
