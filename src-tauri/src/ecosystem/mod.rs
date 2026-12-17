use crate::plugins::{CapabilityLevel, ContentKind};
use serde::{Deserialize, Serialize};

const ADMISSION_REGISTRY_JSON: &str =
    include_str!("../../resources/ecosystem/platform-admissions.json");
const MARKETPLACE_POLICY_JSON: &str =
    include_str!("../../resources/ecosystem/marketplace-policy.json");
const EXPECTED_GATE_IDS: [&str; 6] = [
    "threat_assessment",
    "source_signature",
    "strong_isolation",
    "update_rollback",
    "permission_revocation",
    "emergency_takedown",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AdmissionRegistry {
    pub schema_version: u32,
    pub policy_version: String,
    pub reviewed_at: String,
    pub status_semantics: StatusSemantics,
    pub platforms: Vec<PlatformAdmission>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StatusSemantics {
    pub supported: String,
    pub restricted: String,
    pub experimental: String,
    pub unsupported: String,
    pub unavailable: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlatformAdmission {
    pub platform_id: String,
    pub platform_name: String,
    pub adapter_contract_version: u32,
    pub admission_status: String,
    pub auto_publish_allowed: bool,
    pub publish_dispatch: String,
    pub account_types: Vec<String>,
    pub reviewed_at: String,
    pub official_sources: Vec<OfficialSource>,
    pub content_kinds: Vec<ContentKindCapability>,
    pub unsupported: Vec<String>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OfficialSource {
    pub title: String,
    pub url: String,
    pub http_status: Option<u16>,
    pub checked_at: String,
    pub result: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ContentKindCapability {
    pub kind: ContentKind,
    pub label: String,
    pub read: CapabilityAssessment,
    pub publish: CapabilityAssessment,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CapabilityAssessment {
    pub level: CapabilityLevel,
    pub evidence: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectiveCapability {
    pub kind: ContentKind,
    pub label: String,
    pub read: CapabilityLevel,
    pub publish: CapabilityLevel,
    pub read_evidence: String,
    pub publish_evidence: String,
    pub auto_publish_allowed: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountCapabilitySnapshot {
    pub account_id: String,
    pub account_alias: String,
    pub platform_id: String,
    pub platform_name: String,
    pub account_status: String,
    pub admission_status: String,
    pub auto_publish_allowed: bool,
    pub publish_dispatch: String,
    pub degraded: bool,
    pub degradation_reason: Option<String>,
    pub capabilities: Vec<EffectiveCapability>,
    pub official_sources: Vec<OfficialSource>,
    pub computed_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublishPolicy {
    pub platform_id: String,
    pub account_id: String,
    pub content_kind: ContentKind,
    pub admission_status: String,
    pub capability: CapabilityLevel,
    pub auto_publish_allowed: bool,
    pub manual_publish_allowed: bool,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MarketplacePolicy {
    pub schema_version: u32,
    pub decision: String,
    pub reviewed_at: String,
    pub rationale: String,
    pub gates: Vec<MarketplaceGate>,
    pub allowed_distribution: String,
    pub third_party_install_allowed: bool,
    pub controlled_pilot_allowed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MarketplaceGate {
    pub id: String,
    pub label: String,
    pub required: bool,
    pub passed: bool,
    pub evidence: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompatibilityCheck {
    pub id: String,
    pub label: String,
    pub passed: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompatibilityReport {
    pub contract_version: u32,
    pub checked_at: String,
    pub adapter_count: usize,
    pub passed: bool,
    pub checks: Vec<CompatibilityCheck>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EcosystemOverview {
    pub admissions: AdmissionRegistry,
    pub accounts: Vec<AccountCapabilitySnapshot>,
    pub marketplace: MarketplacePolicy,
    pub compatibility: CompatibilityReport,
}

#[cfg(test)]
mod tests;

mod registry;
pub use registry::{
    ecosystem_overview, marketplace_policy, platform_admission, platform_admissions,
};

mod capabilities;
pub use capabilities::list_account_capability_snapshots;

mod policy;
pub use policy::{publish_policy, require_auto_publish_allowed};

mod validation;
pub use validation::{validate_admission_registry, validate_marketplace_policy};

mod compatibility;
pub use compatibility::compatibility_report;
