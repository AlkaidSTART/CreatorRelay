use super::capabilities::list_account_capability_snapshots_with;
use super::{
    ADMISSION_REGISTRY_JSON, AdmissionRegistry, EcosystemOverview, MARKETPLACE_POLICY_JSON,
    MarketplacePolicy, PlatformAdmission, compatibility_report, validate_admission_registry,
    validate_marketplace_policy,
};
use rusqlite::Connection;

pub(super) fn parse_registry() -> Result<AdmissionRegistry, String> {
    serde_json::from_str(ADMISSION_REGISTRY_JSON)
        .map_err(|error| format!("平台准入登记表解析失败：{error}"))
}

pub(super) fn parse_marketplace_policy() -> Result<MarketplacePolicy, String> {
    serde_json::from_str(MARKETPLACE_POLICY_JSON)
        .map_err(|error| format!("插件市场策略解析失败：{error}"))
}

pub fn platform_admissions() -> Result<Vec<PlatformAdmission>, String> {
    let registry = parse_registry()?;
    validate_admission_registry(&registry)?;
    Ok(registry.platforms)
}

pub fn platform_admission(platform_id: &str) -> Result<Option<PlatformAdmission>, String> {
    Ok(platform_admissions()?
        .into_iter()
        .find(|admission| admission.platform_id == platform_id))
}

pub fn marketplace_policy() -> Result<MarketplacePolicy, String> {
    let policy = parse_marketplace_policy()?;
    validate_marketplace_policy(&policy)?;
    Ok(policy)
}

pub fn ecosystem_overview(conn: &Connection) -> Result<EcosystemOverview, String> {
    let registry = parse_registry()?;
    validate_admission_registry(&registry)?;
    let marketplace = parse_marketplace_policy()?;
    validate_marketplace_policy(&marketplace)?;
    Ok(EcosystemOverview {
        admissions: registry,
        accounts: list_account_capability_snapshots_with(conn, &platform_admissions()?)?,
        marketplace,
        compatibility: compatibility_report(),
    })
}
