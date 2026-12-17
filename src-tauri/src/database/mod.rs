use serde::Serialize;

pub const CURRENT_SCHEMA_VERSION: i64 = 10;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MigrationReport {
    pub from_version: i64,
    pub to_version: i64,
    pub applied_versions: Vec<i64>,
}

mod migration;
pub use migration::{current_version, migrate};
#[cfg(test)]
mod tests;
