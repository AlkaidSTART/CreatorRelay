use super::{CompatibilityCheck, CompatibilityReport};
use crate::plugins;
use crate::plugins::{
    ManifestValidation, SUPPORTED_ADAPTER_CONTRACT_VERSION, validate_manifest_json,
};
use chrono::Utc;
use std::collections::HashSet;

pub fn compatibility_report() -> CompatibilityReport {
    let checked_at = Utc::now().to_rfc3339();
    let mut checks = Vec::new();
    let validations = plugins::EMBEDDED_MANIFEST_SOURCES
        .iter()
        .enumerate()
        .map(|(index, raw)| (index, validate_manifest_json(raw)))
        .collect::<Vec<_>>();
    let invalid = validations
        .iter()
        .filter(|(_, validation)| !validation.valid)
        .map(|(index, validation)| manifest_issue_summary(*index, validation))
        .collect::<Vec<_>>();
    checks.push(CompatibilityCheck {
        id: "manifest_contract".to_string(),
        label: "全部内嵌 Manifest 通过合约校验".to_string(),
        passed: invalid.is_empty(),
        detail: if invalid.is_empty() {
            format!("{} 个 Manifest 全部通过字段和语义校验", validations.len())
        } else {
            invalid.join("；")
        },
    });

    let manifests = validations
        .iter()
        .filter_map(|(_, validation)| validation.manifest.clone())
        .collect::<Vec<_>>();
    let unique_ids = manifests
        .iter()
        .map(|manifest| manifest.id.as_str())
        .collect::<HashSet<_>>();
    checks.push(CompatibilityCheck {
        id: "unique_adapter_ids".to_string(),
        label: "适配器身份唯一".to_string(),
        passed: unique_ids.len() == manifests.len(),
        detail: format!(
            "{} 个有效 Manifest，{} 个唯一 adapter id",
            manifests.len(),
            unique_ids.len()
        ),
    });

    let contract_ok = manifests
        .iter()
        .all(|manifest| manifest.adapter_contract_version == SUPPORTED_ADAPTER_CONTRACT_VERSION);
    checks.push(CompatibilityCheck {
        id: "contract_version".to_string(),
        label: "Adapter 合约版本兼容".to_string(),
        passed: contract_ok,
        detail: format!(
            "当前支持合约 v{}，内嵌适配器必须使用同一版本",
            SUPPORTED_ADAPTER_CONTRACT_VERSION
        ),
    });

    let content_kinds_ok = manifests.iter().all(|manifest| {
        let declared = manifest
            .capabilities
            .iter()
            .map(|capability| capability.kind)
            .collect::<HashSet<_>>();
        declared.len() == plugins::CONTENT_KINDS.len()
            && plugins::CONTENT_KINDS
                .iter()
                .all(|kind| declared.contains(kind))
    });
    checks.push(CompatibilityCheck {
        id: "content_kind_matrix".to_string(),
        label: "四类内容形态能力声明完整".to_string(),
        passed: content_kinds_ok,
        detail: format!(
            "{} 个适配器均需声明 video/imageText/imageArticle/article",
            manifests.len()
        ),
    });

    let payload_checks = plugins::payload_self_check();
    let payload_ok = payload_checks.iter().all(|check| check.passed);
    checks.push(CompatibilityCheck {
        id: "shared_payload_contract".to_string(),
        label: "共享发布载荷合约回归通过".to_string(),
        passed: payload_ok,
        detail: format!(
            "{}/{} 个载荷检查通过",
            payload_checks.iter().filter(|check| check.passed).count(),
            payload_checks.len()
        ),
    });

    CompatibilityReport {
        contract_version: SUPPORTED_ADAPTER_CONTRACT_VERSION,
        checked_at,
        adapter_count: manifests.len(),
        passed: checks.iter().all(|check| check.passed),
        checks,
    }
}

fn manifest_issue_summary(index: usize, validation: &ManifestValidation) -> String {
    let issues = validation
        .issues
        .iter()
        .map(|issue| format!("{}:{}", issue.field, issue.code))
        .collect::<Vec<_>>()
        .join(",");
    format!("Manifest[{index}] {issues}")
}
