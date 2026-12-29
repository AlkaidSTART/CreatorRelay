mod permissions;
mod types;
mod validation;

pub use permissions::*;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
pub use types::*;
pub use validation::validate_manifest_json;

pub const SUPPORTED_ADAPTER_CONTRACT_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AdapterManifest {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    pub version: String,
    pub plugin_type: PluginType,
    pub adapter_contract_version: u32,
    pub runtime: AdapterRuntimeManifest,
    pub entry: String,
    #[serde(default)]
    pub permissions: Vec<PermissionRequest>,
    pub capabilities: Vec<CapabilityDeclaration>,
    #[serde(default)]
    pub mcp: Option<McpManifest>,
}

impl AdapterManifest {
    pub fn permission(&self, permission_id: &str) -> Option<&PermissionRequest> {
        self.permissions
            .iter()
            .find(|item| item.id == permission_id)
    }

    pub fn capability(&self, kind: ContentKind) -> Option<&CapabilityDeclaration> {
        self.capabilities.iter().find(|item| item.kind == kind)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestIssue {
    pub field: String,
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestValidation {
    pub valid: bool,
    pub issues: Vec<ManifestIssue>,
    pub manifest: Option<AdapterManifest>,
    pub manifest_hash: Option<String>,
    pub supported_contract_version: u32,
}

pub fn manifest_hash(raw: &str) -> String {
    format!("{:x}", Sha256::digest(raw.as_bytes()))
}

pub fn semver_parts(version: &str) -> Option<(u64, u64, u64)> {
    let core = version.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

#[cfg(test)]
mod tests;
