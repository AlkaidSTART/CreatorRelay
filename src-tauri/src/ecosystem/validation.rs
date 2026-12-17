use super::{AdmissionRegistry, CapabilityAssessment, EXPECTED_GATE_IDS, MarketplacePolicy};
use crate::plugins;
use crate::plugins::{CapabilityLevel, ContentKind, SUPPORTED_ADAPTER_CONTRACT_VERSION};
use std::collections::HashSet;
use url::Url;

pub fn validate_admission_registry(registry: &AdmissionRegistry) -> Result<(), String> {
    let mut issues = Vec::new();
    if registry.schema_version != 1 {
        issues.push(format!(
            "schemaVersion {} 不受支持",
            registry.schema_version
        ));
    }
    let mut platform_ids = HashSet::new();
    for admission in &registry.platforms {
        if !platform_ids.insert(admission.platform_id.clone()) {
            issues.push(format!("平台 `{}` 重复登记", admission.platform_id));
        }
        if admission.adapter_contract_version != SUPPORTED_ADAPTER_CONTRACT_VERSION {
            issues.push(format!(
                "平台 `{}` 的 adapterContractVersion 与当前合约不一致",
                admission.platform_id
            ));
        }
        if !matches!(
            admission.admission_status.as_str(),
            "evaluation_only" | "restricted" | "experimental" | "verified"
        ) {
            issues.push(format!(
                "平台 `{}` 的 admissionStatus 非法",
                admission.platform_id
            ));
        }
        if !matches!(
            admission.publish_dispatch.as_str(),
            "manual_only" | "verified_auto"
        ) {
            issues.push(format!(
                "平台 `{}` 的 publishDispatch 非法",
                admission.platform_id
            ));
        }
        if admission.official_sources.is_empty() {
            issues.push(format!("平台 `{}` 缺少官方来源", admission.platform_id));
        }
        for source in &admission.official_sources {
            match Url::parse(&source.url) {
                Ok(url) if url.scheme() == "https" => {}
                _ => issues.push(format!(
                    "平台 `{}` 的来源 `{}` 不是合法 HTTPS URL",
                    admission.platform_id, source.title
                )),
            }
            if source.checked_at.trim().is_empty() {
                issues.push(format!(
                    "平台 `{}` 的来源 `{}` 缺少验证日期",
                    admission.platform_id, source.title
                ));
            }
        }
        let mut kinds = HashSet::new();
        for capability in &admission.content_kinds {
            if !kinds.insert(capability.kind) {
                issues.push(format!(
                    "平台 `{}` 的内容形态 `{}` 重复",
                    admission.platform_id,
                    capability.kind.as_str()
                ));
            }
            validate_assessment(
                &mut issues,
                &admission.platform_id,
                "read",
                capability.kind,
                &capability.read,
            );
            validate_assessment(
                &mut issues,
                &admission.platform_id,
                "publish",
                capability.kind,
                &capability.publish,
            );
        }
        for kind in plugins::CONTENT_KINDS {
            if !kinds.contains(&kind) {
                issues.push(format!(
                    "平台 `{}` 缺少 `{}` 的逐形态评估",
                    admission.platform_id,
                    kind.as_str()
                ));
            }
        }
        if admission.auto_publish_allowed {
            if admission.admission_status != "verified"
                || admission.publish_dispatch != "verified_auto"
            {
                issues.push(format!(
                    "平台 `{}` 在未完成准入验证时声明自动发布",
                    admission.platform_id
                ));
            }
            for capability in &admission.content_kinds {
                if capability.publish.level != CapabilityLevel::Supported
                    || capability.publish.evidence != "runtime_verified"
                {
                    issues.push(format!(
                        "平台 `{}` 的 `{}` 自动发布缺少运行时证据",
                        admission.platform_id,
                        capability.kind.as_str()
                    ));
                }
            }
        }
    }
    if issues.is_empty() {
        Ok(())
    } else {
        Err(issues.join("；"))
    }
}

fn validate_assessment(
    issues: &mut Vec<String>,
    platform_id: &str,
    direction: &str,
    kind: ContentKind,
    assessment: &CapabilityAssessment,
) {
    if !matches!(
        assessment.evidence.as_str(),
        "runtime_verified" | "official_docs_only" | "official_scope" | "not_verified"
    ) {
        issues.push(format!(
            "平台 `{platform_id}` 的 `{}` {direction} evidence 非法",
            kind.as_str()
        ));
    }
    if assessment.reason.trim().is_empty() {
        issues.push(format!(
            "平台 `{platform_id}` 的 `{}` {direction} 缺少原因",
            kind.as_str()
        ));
    }
    if assessment.level == CapabilityLevel::Supported && assessment.evidence != "runtime_verified" {
        issues.push(format!(
            "平台 `{platform_id}` 的 `{}` {direction} 在无运行时证据时声明 supported",
            kind.as_str()
        ));
    }
}

pub fn validate_marketplace_policy(policy: &MarketplacePolicy) -> Result<(), String> {
    let mut issues = Vec::new();
    if policy.schema_version != 1 {
        issues.push(format!("schemaVersion {} 不受支持", policy.schema_version));
    }
    let ids = policy
        .gates
        .iter()
        .map(|gate| gate.id.as_str())
        .collect::<HashSet<_>>();
    for expected in EXPECTED_GATE_IDS {
        if !ids.contains(expected) {
            issues.push(format!("缺少市场门禁 `{expected}`"));
        }
    }
    let all_required_gates_pass = policy
        .gates
        .iter()
        .filter(|gate| gate.required)
        .all(|gate| gate.passed);
    match policy.decision.as_str() {
        "open" => {
            if !all_required_gates_pass {
                issues.push("市场决定开放但必需门禁未全部通过".to_string());
            }
            if !policy.third_party_install_allowed {
                issues.push("市场决定开放但第三方安装仍被禁用".to_string());
            }
        }
        "controlled_pilot" => {
            if !all_required_gates_pass {
                issues.push("受控试点决定缺少全部必需门禁证据".to_string());
            }
            if policy.third_party_install_allowed {
                issues.push("受控试点不能等同于开放第三方安装".to_string());
            }
        }
        "closed" => {
            if policy.third_party_install_allowed || policy.controlled_pilot_allowed {
                issues.push("市场关闭状态不能允许第三方安装或受控试点".to_string());
            }
        }
        _ => issues.push(format!("未知市场决定 `{}`", policy.decision)),
    }
    if issues.is_empty() {
        Ok(())
    } else {
        Err(issues.join("；"))
    }
}
