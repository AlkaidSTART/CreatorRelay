use super::capabilities::effective_level;
use super::{PublishPolicy, platform_admission};
use crate::plugins::{CapabilityLevel, ContentKind};
use rusqlite::{Connection, OptionalExtension, params};

pub fn publish_policy(
    conn: &Connection,
    account_id: &str,
    platform_id: &str,
    content_kind: ContentKind,
) -> Result<PublishPolicy, String> {
    let row = conn
        .query_row(
            "SELECT platform_id, status, enabled FROM platform_accounts WHERE id=?1",
            params![account_id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, i64>(2)? != 0,
                ))
            },
        )
        .optional()
        .map_err(|error| format!("发布账号策略读取失败：{error}"))?;
    let Some((account_platform, account_status, enabled)) = row else {
        return Ok(PublishPolicy {
            platform_id: platform_id.to_string(),
            account_id: account_id.to_string(),
            content_kind,
            admission_status: "account_not_found".to_string(),
            capability: CapabilityLevel::Unavailable,
            auto_publish_allowed: false,
            manual_publish_allowed: true,
            reason: "未找到受管账号；自动发布关闭，只能人工发布".to_string(),
        });
    };
    if account_platform != platform_id {
        return Ok(PublishPolicy {
            platform_id: platform_id.to_string(),
            account_id: account_id.to_string(),
            content_kind,
            admission_status: "platform_mismatch".to_string(),
            capability: CapabilityLevel::Unavailable,
            auto_publish_allowed: false,
            manual_publish_allowed: true,
            reason: "发布任务的平台与账号所属平台不一致，自动发布已关闭".to_string(),
        });
    }
    let Some(admission) = platform_admission(platform_id)? else {
        return Ok(PublishPolicy {
            platform_id: platform_id.to_string(),
            account_id: account_id.to_string(),
            content_kind,
            admission_status: "not_admitted".to_string(),
            capability: CapabilityLevel::Unavailable,
            auto_publish_allowed: false,
            manual_publish_allowed: true,
            reason: "平台没有可追溯的准入记录，自动发布关闭，只能人工发布".to_string(),
        });
    };
    let Some(capability) = admission
        .content_kinds
        .iter()
        .find(|capability| capability.kind == content_kind)
    else {
        return Ok(PublishPolicy {
            platform_id: platform_id.to_string(),
            account_id: account_id.to_string(),
            content_kind,
            admission_status: admission.admission_status,
            capability: CapabilityLevel::Unavailable,
            auto_publish_allowed: false,
            manual_publish_allowed: true,
            reason: "平台缺少该内容形态的准入记录，自动发布关闭，只能人工发布".to_string(),
        });
    };
    let account_usable = enabled && account_status == "ACTIVE";
    let effective = effective_level(
        capability.publish.level,
        &capability.publish.evidence,
        account_usable,
    );
    let auto_allowed = account_usable
        && admission.auto_publish_allowed
        && admission.publish_dispatch == "verified_auto"
        && capability.publish.level == CapabilityLevel::Supported
        && capability.publish.evidence == "runtime_verified";
    let reason = if !account_usable {
        format!("账号当前为 {account_status}，自动发布关闭")
    } else if !auto_allowed {
        format!(
            "{}；{}",
            capability.publish.reason, "平台准入未允许自动发布，保留人工发布路径"
        )
    } else {
        capability.publish.reason.clone()
    };
    Ok(PublishPolicy {
        platform_id: platform_id.to_string(),
        account_id: account_id.to_string(),
        content_kind,
        admission_status: admission.admission_status,
        capability: effective,
        auto_publish_allowed: auto_allowed,
        manual_publish_allowed: true,
        reason,
    })
}

pub fn require_auto_publish_allowed(
    conn: &Connection,
    account_id: &str,
    platform_id: &str,
    content_kind: ContentKind,
) -> Result<PublishPolicy, String> {
    let policy = publish_policy(conn, account_id, platform_id, content_kind)?;
    if policy.auto_publish_allowed {
        Ok(policy)
    } else {
        Err(policy.reason)
    }
}
