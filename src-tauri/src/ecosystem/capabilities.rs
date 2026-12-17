use super::{
    AccountCapabilitySnapshot, EffectiveCapability, PlatformAdmission, platform_admissions,
};
use crate::plugins;
use crate::plugins::CapabilityLevel;
use chrono::Utc;
use rusqlite::Connection;

pub fn list_account_capability_snapshots(
    conn: &Connection,
) -> Result<Vec<AccountCapabilitySnapshot>, String> {
    let admissions = platform_admissions()?;
    list_account_capability_snapshots_with(conn, &admissions)
}

pub(super) fn list_account_capability_snapshots_with(
    conn: &Connection,
    admissions: &[PlatformAdmission],
) -> Result<Vec<AccountCapabilitySnapshot>, String> {
    let mut statement = conn
        .prepare(
            "SELECT id, platform_id, alias, status, enabled
             FROM platform_accounts
             ORDER BY platform_id ASC, created_at ASC",
        )
        .map_err(|error| format!("账号能力矩阵准备失败：{error}"))?;
    let rows = statement
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, i64>(4)? != 0,
            ))
        })
        .map_err(|error| format!("账号能力矩阵读取失败：{error}"))?;
    let mut snapshots = Vec::new();
    for row in rows {
        let (account_id, platform_id, account_alias, account_status, enabled) =
            row.map_err(|error| format!("账号能力矩阵记录解析失败：{error}"))?;
        let Some(admission) = admissions
            .iter()
            .find(|admission| admission.platform_id == platform_id)
        else {
            snapshots.push(missing_admission_snapshot(
                &account_id,
                &account_alias,
                &platform_id,
                &account_status,
                enabled,
            ));
            continue;
        };
        snapshots.push(account_snapshot(
            admission,
            &account_id,
            &account_alias,
            &account_status,
            enabled,
        ));
    }
    Ok(snapshots)
}

fn missing_admission_snapshot(
    account_id: &str,
    account_alias: &str,
    platform_id: &str,
    account_status: &str,
    enabled: bool,
) -> AccountCapabilitySnapshot {
    AccountCapabilitySnapshot {
        account_id: account_id.to_string(),
        account_alias: account_alias.to_string(),
        platform_id: platform_id.to_string(),
        platform_name: platform_id.to_string(),
        account_status: account_status.to_string(),
        admission_status: "not_admitted".to_string(),
        auto_publish_allowed: false,
        publish_dispatch: "manual_only".to_string(),
        degraded: true,
        degradation_reason: Some(
            "该平台没有可追溯的准入记录；能力和自动发布均保持不可用".to_string(),
        ),
        capabilities: plugins::CONTENT_KINDS
            .into_iter()
            .map(|kind| EffectiveCapability {
                kind,
                label: kind.label().to_string(),
                read: CapabilityLevel::Unavailable,
                publish: CapabilityLevel::Unavailable,
                read_evidence: "not_verified".to_string(),
                publish_evidence: "not_verified".to_string(),
                auto_publish_allowed: false,
                reason: Some(if enabled {
                    "缺少平台准入记录".to_string()
                } else {
                    "账号已禁用且缺少平台准入记录".to_string()
                }),
            })
            .collect(),
        official_sources: Vec::new(),
        computed_at: Utc::now().to_rfc3339(),
    }
}

fn account_snapshot(
    admission: &PlatformAdmission,
    account_id: &str,
    account_alias: &str,
    account_status: &str,
    enabled: bool,
) -> AccountCapabilitySnapshot {
    let account_usable = enabled && account_status == "ACTIVE";
    let degradation_reason = if !enabled {
        Some("账号已禁用，所有平台能力降级为不可用".to_string())
    } else if account_status != "ACTIVE" {
        Some(format!(
            "账号当前为 {account_status}，需要重新授权或完成状态检测后能力才可恢复"
        ))
    } else if admission.admission_status != "verified" {
        Some(format!(
            "平台准入状态为 {}，未完成真实账号运行验证的能力不会显示为支持",
            admission.admission_status
        ))
    } else {
        None
    };
    let capabilities = admission
        .content_kinds
        .iter()
        .map(|capability| {
            let read = effective_level(
                capability.read.level,
                &capability.read.evidence,
                account_usable,
            );
            let publish = effective_level(
                capability.publish.level,
                &capability.publish.evidence,
                account_usable,
            );
            let auto_publish_allowed = account_usable
                && admission.auto_publish_allowed
                && admission.publish_dispatch == "verified_auto"
                && capability.publish.level == CapabilityLevel::Supported
                && capability.publish.evidence == "runtime_verified";
            let mut reasons = Vec::new();
            if !account_usable {
                reasons.push("账号非 ACTIVE 或已禁用".to_string());
            }
            if capability.publish.evidence != "runtime_verified" {
                reasons.push(capability.publish.reason.clone());
            }
            if !auto_publish_allowed {
                reasons.push("自动发布未通过平台准入，仅保留人工流程".to_string());
            }
            EffectiveCapability {
                kind: capability.kind,
                label: capability.label.clone(),
                read,
                publish,
                read_evidence: capability.read.evidence.clone(),
                publish_evidence: capability.publish.evidence.clone(),
                auto_publish_allowed,
                reason: (!reasons.is_empty()).then(|| reasons.join("；")),
            }
        })
        .collect();
    AccountCapabilitySnapshot {
        account_id: account_id.to_string(),
        account_alias: account_alias.to_string(),
        platform_id: admission.platform_id.clone(),
        platform_name: admission.platform_name.clone(),
        account_status: account_status.to_string(),
        admission_status: admission.admission_status.clone(),
        auto_publish_allowed: admission.auto_publish_allowed,
        publish_dispatch: admission.publish_dispatch.clone(),
        degraded: !account_usable || admission.admission_status != "verified",
        degradation_reason,
        capabilities,
        official_sources: admission.official_sources.clone(),
        computed_at: Utc::now().to_rfc3339(),
    }
}

pub(super) fn effective_level(
    declared: CapabilityLevel,
    evidence: &str,
    account_usable: bool,
) -> CapabilityLevel {
    if !account_usable {
        return CapabilityLevel::Unavailable;
    }
    if declared == CapabilityLevel::Supported && evidence != "runtime_verified" {
        return CapabilityLevel::Experimental;
    }
    declared
}
