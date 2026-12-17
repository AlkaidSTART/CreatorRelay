use super::registry::{parse_marketplace_policy, parse_registry};
use super::{
    AdmissionRegistry, MarketplacePolicy, compatibility_report, list_account_capability_snapshots,
    publish_policy, validate_admission_registry, validate_marketplace_policy,
};
use crate::database;
use crate::plugins;
use crate::plugins::{CapabilityLevel, ContentKind, SUPPORTED_ADAPTER_CONTRACT_VERSION};
use rusqlite::{Connection, params};

fn registry() -> AdmissionRegistry {
    parse_registry().unwrap()
}

fn policy() -> MarketplacePolicy {
    parse_marketplace_policy().unwrap()
}

fn test_conn() -> Connection {
    let mut conn = Connection::open_in_memory().unwrap();
    database::migrate(&mut conn).unwrap();
    conn
}

fn insert_account(conn: &Connection, id: &str, platform_id: &str, status: &str) {
    let now = "2026-11-25T00:00:00Z";
    conn.execute(
        "INSERT INTO platform_accounts(
                id, platform_id, alias, nickname, uid, status, enabled, is_default,
                profile_id, credential_ref, created_at, updated_at
             ) VALUES(?1, ?2, ?2, '', '', ?3, 1, 0, ?4, ?5, ?6, ?6)",
        params![
            id,
            platform_id,
            status,
            format!("profile-{id}"),
            format!("credential-{id}"),
            now
        ],
    )
    .unwrap();
}

#[test]
fn m8_admission_registry_is_traceable_and_covers_every_content_kind() {
    let registry = registry();
    validate_admission_registry(&registry).unwrap();
    assert_eq!(registry.platforms.len(), 10);
    for admission in &registry.platforms {
        assert!(!admission.official_sources.is_empty());
        assert_eq!(admission.content_kinds.len(), 4);
        assert!(!admission.auto_publish_allowed);
        assert_eq!(admission.publish_dispatch, "manual_only");
        assert!(
            admission
                .content_kinds
                .iter()
                .all(|item| item.read.level != CapabilityLevel::Supported
                    && item.publish.level != CapabilityLevel::Supported)
        );
    }
}

#[test]
fn m8_unverified_adapter_contract_cannot_claim_auto_publish_support() {
    let mut registry = registry();
    let admission = registry.platforms.first_mut().unwrap();
    admission.auto_publish_allowed = true;
    admission.publish_dispatch = "verified_auto".to_string();
    let error = validate_admission_registry(&registry).unwrap_err();
    assert!(error.contains("运行时证据"));
}

#[test]
fn m8_expired_account_degrades_platform_and_account_capabilities() {
    let conn = test_conn();
    insert_account(&conn, "account-expired", "bilibili", "NEEDS_REAUTH");
    let snapshots = list_account_capability_snapshots(&conn).unwrap();
    let snapshot = snapshots
        .iter()
        .find(|snapshot| snapshot.account_id == "account-expired")
        .unwrap();
    assert!(snapshot.degraded);
    assert!(
        snapshot
            .degradation_reason
            .as_deref()
            .unwrap()
            .contains("NEEDS_REAUTH")
    );
    assert!(
        snapshot
            .capabilities
            .iter()
            .all(|capability| capability.read == CapabilityLevel::Unavailable
                && capability.publish == CapabilityLevel::Unavailable
                && !capability.auto_publish_allowed)
    );
    let policy = publish_policy(&conn, "account-expired", "bilibili", ContentKind::Video).unwrap();
    assert!(!policy.auto_publish_allowed);
    assert!(policy.manual_publish_allowed);
}

#[test]
fn m8_unverified_platform_keeps_manual_publish_and_blocks_auto_publish() {
    let conn = test_conn();
    insert_account(&conn, "account-active", "juejin", "ACTIVE");
    let policy = publish_policy(&conn, "account-active", "juejin", ContentKind::Article).unwrap();
    assert!(!policy.auto_publish_allowed);
    assert!(policy.manual_publish_allowed);
    assert_ne!(policy.capability, CapabilityLevel::Supported);
    assert!(policy.reason.contains("人工发布"));
}

#[test]
fn m8_marketplace_policy_stays_closed_until_all_gates_pass() {
    let mut policy = policy();
    validate_marketplace_policy(&policy).unwrap();
    assert_eq!(policy.decision, "closed");
    assert!(!policy.third_party_install_allowed);
    assert!(!policy.controlled_pilot_allowed);
    assert!(policy.gates.iter().any(|gate| !gate.passed));
    let mut invalid = policy.clone();
    invalid.decision = "open".to_string();
    invalid.third_party_install_allowed = true;
    assert!(validate_marketplace_policy(&invalid).is_err());
    policy.decision = "controlled_pilot".to_string();
    policy.controlled_pilot_allowed = true;
    assert!(validate_marketplace_policy(&policy).is_err());
}

#[test]
fn m8_compatibility_report_covers_all_embedded_adapters() {
    let report = compatibility_report();
    assert!(report.passed, "{:?}", report.checks);
    assert_eq!(
        report.adapter_count,
        plugins::EMBEDDED_MANIFEST_SOURCES.len()
    );
    assert_eq!(report.contract_version, SUPPORTED_ADAPTER_CONTRACT_VERSION);
}

#[test]
fn m8_unknown_platform_is_never_admitted() {
    let conn = test_conn();
    let snapshots = list_account_capability_snapshots(&conn).unwrap();
    assert!(snapshots.is_empty());
    insert_account(&conn, "account-orphan", "not-a-platform", "ACTIVE");
    let snapshots = list_account_capability_snapshots(&conn).unwrap();
    let snapshot = &snapshots[0];
    assert_eq!(snapshot.admission_status, "not_admitted");
    assert!(snapshot.degraded);
    assert!(
        snapshot
            .capabilities
            .iter()
            .all(|capability| capability.read == CapabilityLevel::Unavailable)
    );
}
