use super::*;

pub(super) fn profile_summary(profile: &PlatformMcpProfile) -> Value {
    json!({
        "serverName": profile.server_name,
        "platformId": profile.platform_id,
        "platformName": profile.platform_name,
        "transport": profile.transport,
        "authMode": profile.auth_mode,
        "admissionStatus": profile.admission_status,
        "autoPublishAllowed": profile.auto_publish_allowed,
        "publishDispatch": profile.publish_dispatch,
        "nativeWorkIdField": profile.native_work_id_field,
        "fieldModel": platform_field_model(profile),
    })
}

fn field_value_type(unified_field: &str) -> &'static str {
    if unified_field.starts_with("metrics.") {
        "number"
    } else if matches!(unified_field, "media" | "cover") || unified_field.starts_with("media.") {
        "object"
    } else if unified_field == "tags" {
        "array<string>"
    } else if matches!(
        unified_field,
        "publishedAt" | "syncedAt" | "updatedAt" | "createdAt"
    ) {
        "date-time"
    } else if unified_field == "contentKind" {
        "enum<video|imageText|imageArticle|article|unknown>"
    } else if unified_field == "rawFields" {
        "object"
    } else {
        "string"
    }
}

fn platform_field_model(profile: &PlatformMcpProfile) -> Vec<PlatformFieldDefinition> {
    let mut fields = profile
        .field_mappings
        .iter()
        .map(|mapping| PlatformFieldDefinition {
            unified_field: mapping.unified_field.clone(),
            platform_field: mapping.platform_field.clone(),
            direction: mapping.direction.clone(),
            value_type: field_value_type(&mapping.unified_field).to_string(),
            required: mapping.required,
            notes: mapping.notes.clone(),
        })
        .collect::<Vec<_>>();
    for (unified_field, platform_field, value_type, notes) in [
        (
            "workId",
            "creatorrelay.work_id",
            "string",
            "CreatorRelay 本地稳定作品 ID。",
        ),
        (
            "sourceKey",
            "creatorrelay.source_key",
            "string",
            "同步来源去重键。",
        ),
        (
            "accountId",
            "creatorrelay.account_id",
            "string",
            "CreatorRelay 本地账号 ID。",
        ),
        (
            "source",
            "creatorrelay.source",
            "string",
            "作品来源：publish、sync 或 manual_check。",
        ),
        (
            "syncedAt",
            "creatorrelay.synced_at",
            "date-time",
            "最后一次从平台同步的时间。",
        ),
        (
            "rawFields",
            "rawFields",
            "object",
            "平台原生字段，未知字段原样保留。",
        ),
    ] {
        fields.push(PlatformFieldDefinition {
            unified_field: unified_field.to_string(),
            platform_field: platform_field.to_string(),
            direction: "read".to_string(),
            value_type: value_type.to_string(),
            required: true,
            notes: notes.to_string(),
        });
    }
    fields
}
