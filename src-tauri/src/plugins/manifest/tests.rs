use super::*;
use serde_json::Value;

pub fn valid_manifest() -> String {
    r#"{
          "id": "creatorrelay.test-adapter",
          "name": "测试适配器",
          "description": "M4 测试",
          "version": "1.0.0",
          "pluginType": "adapter",
          "adapterContractVersion": 1,
          "runtime": { "kind": "coreTestRunner", "profile": "healthy", "timeoutMs": 1000 },
          "entry": "builtin://creatorrelay.test-adapter",
          "permissions": [
            { "id": "account.credentials", "required": true, "reason": "验证账号代理" },
            { "id": "network", "required": false, "reason": "验证网络授权" }
          ],
          "capabilities": [
            { "kind": "video", "read": "unsupported", "publish": "unsupported" },
            { "kind": "imageText", "read": "supported", "publish": "supported" },
            { "kind": "imageArticle", "read": "supported", "publish": "restricted" },
            { "kind": "article", "read": "supported", "publish": "supported" }
          ],
          "mcp": { "transport": "stdio", "command": "test-adapter", "args": [] }
        }"#
    .to_string()
}

#[test]
fn m4_ac_01_accepts_valid_manifest() {
    let result = validate_manifest_json(&valid_manifest());
    assert!(result.valid, "{:?}", result.issues);
    let manifest = result.manifest.unwrap();
    assert_eq!(manifest.id, "creatorrelay.test-adapter");
    assert_eq!(manifest.adapter_contract_version, 1);
    assert!(result.manifest_hash.is_some());
}

#[test]
fn m4_ac_01_rejects_missing_unknown_and_illegal_fields_with_field_paths() {
    let missing: Value = serde_json::from_str(&valid_manifest()).unwrap();
    let mut missing = missing;
    missing.as_object_mut().unwrap().remove("name");
    let result = validate_manifest_json(&missing.to_string());
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.field == "name" && issue.code == "missing_field")
    );

    let unknown: Value = serde_json::from_str(&valid_manifest()).unwrap();
    let mut unknown = unknown;
    unknown
        .as_object_mut()
        .unwrap()
        .insert("surprise".to_string(), Value::Bool(true));
    let result = validate_manifest_json(&unknown.to_string());
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.field == "surprise" && issue.code == "unknown_field")
    );

    let mut illegal: Value = serde_json::from_str(&valid_manifest()).unwrap();
    illegal.as_object_mut().unwrap().insert(
        "adapterContractVersion".to_string(),
        Value::Number(99.into()),
    );
    illegal["capabilities"][0]["publish"] = Value::String("superpower".to_string());
    let result = validate_manifest_json(&illegal.to_string());
    assert!(!result.valid);
    assert!(result.issues.iter().any(|issue| {
        issue.field == "adapterContractVersion" && issue.code == "unsupported_contract_version"
    }));
    assert!(result.issues.iter().any(|issue| {
        issue.field == "capabilities[0].publish" && issue.code == "unsupported_capability"
    }));
}

#[test]
fn m4_ac_07_rejects_unsupported_contract_and_invalid_semver() {
    let mut value: Value = serde_json::from_str(&valid_manifest()).unwrap();
    value["adapterContractVersion"] = Value::Number(2.into());
    let result = validate_manifest_json(&value.to_string());
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "unsupported_contract_version")
    );

    let mut value: Value = serde_json::from_str(&valid_manifest()).unwrap();
    value["version"] = Value::String("one".to_string());
    let result = validate_manifest_json(&value.to_string());
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.field == "version" && issue.code == "invalid_semver")
    );
}

#[test]
fn m4_ac_10_requires_every_content_kind() {
    let mut value: Value = serde_json::from_str(&valid_manifest()).unwrap();
    value["capabilities"].as_array_mut().unwrap().pop();
    let result = validate_manifest_json(&value.to_string());
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "missing_content_kind")
    );
}
