use super::capabilities::capability_views;
use super::permissions::permission_views;
use super::repository::{plugin_row, plugin_rows, plugin_summary};
use super::{
    AdapterCatalogEntry, EMBEDDED_MANIFEST_SOURCES, PluginSourceKind, PluginSummary, TrustLevel,
};
use crate::plugins::manifest::{
    AdapterManifest, ManifestValidation, SUPPORTED_ADAPTER_CONTRACT_VERSION, validate_manifest_json,
};
use crate::plugins::runtime::PluginRuntime;
use rusqlite::Connection;
use std::collections::HashMap;

pub fn embedded_manifests() -> Vec<AdapterManifest> {
    EMBEDDED_MANIFEST_SOURCES
        .iter()
        .map(|raw| {
            let validation = validate_manifest_json(raw);
            validation
                .manifest
                .unwrap_or_else(|| panic!("内置 Manifest 不合法：{:?}", validation.issues))
        })
        .collect()
}

pub fn validate_manifest(raw: &str) -> ManifestValidation {
    validate_manifest_json(raw)
}

pub fn list_catalog(
    conn: &Connection,
    runtime: &PluginRuntime,
) -> Result<Vec<AdapterCatalogEntry>, String> {
    embedded_manifests()
        .into_iter()
        .map(|manifest| {
            let installed = plugin_row(conn, &manifest.id)?.is_some();
            let isolation = runtime.isolation_summary(&manifest);
            Ok(AdapterCatalogEntry {
                id: manifest.id.clone(),
                name: manifest.name.clone(),
                description: manifest.description.clone().unwrap_or_default(),
                version: manifest.version.clone(),
                adapter_contract_version: manifest.adapter_contract_version,
                plugin_type: manifest.plugin_type.as_str().to_string(),
                source: PluginSourceKind::Bundled.as_str().to_string(),
                trust_level: TrustLevel::Official.as_str().to_string(),
                permissions: permission_views(&manifest, &HashMap::new()),
                capabilities: capability_views(&manifest, &HashMap::new()),
                installed,
                installable: !installed
                    && manifest.adapter_contract_version == SUPPORTED_ADAPTER_CONTRACT_VERSION,
                blocked_reason: if installed {
                    Some("该官方适配器已安装".to_string())
                } else {
                    None
                },
                isolation,
            })
        })
        .collect()
}

pub fn list_plugins(
    conn: &Connection,
    runtime: &PluginRuntime,
) -> Result<Vec<PluginSummary>, String> {
    let rows = plugin_rows(conn)?;
    rows.into_iter()
        .map(|row| plugin_summary(conn, runtime, &row))
        .collect()
}

pub(super) fn format_manifest_issues(validation: &ManifestValidation) -> String {
    validation
        .issues
        .iter()
        .map(|issue| format!("{} [{}] {}", issue.field, issue.code, issue.message))
        .collect::<Vec<_>>()
        .join("；")
}
