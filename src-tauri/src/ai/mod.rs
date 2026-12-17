use crate::content::ContentKind;
use serde::{Deserialize, Serialize};

const API_STYLE_OPENAI_COMPATIBLE: &str = "openai-compatible";
const MAX_API_KEY_LENGTH: usize = 16 * 1024;
const MAX_CONTEXT_CHARS: usize = 40_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProviderSummary {
    pub id: String,
    pub name: String,
    pub base_url: String,
    pub model: String,
    pub api_style: String,
    pub is_default: bool,
    pub configured: bool,
    pub last_test_status: Option<String>,
    pub last_test_error: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProviderInput {
    pub id: Option<String>,
    pub name: String,
    pub base_url: String,
    pub model: String,
    #[serde(default)]
    pub api_style: Option<String>,
    #[serde(default)]
    pub api_key: Option<String>,
    #[serde(default)]
    pub is_default: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiTestResult {
    pub provider_id: String,
    pub ok: bool,
    pub message: String,
    pub latency_ms: u128,
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiMediaMetadata {
    pub kind: String,
    #[serde(default)]
    pub file_name: String,
    #[serde(default)]
    pub mime_type: String,
    #[serde(default)]
    pub byte_size: u64,
    #[serde(default)]
    pub caption: String,
    #[serde(default)]
    pub order: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiGenerateRequest {
    pub provider_id: String,
    pub operation: String,
    pub content_kind: ContentKind,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub context: String,
    #[serde(default)]
    pub media_metadata: Vec<AiMediaMetadata>,
    #[serde(default)]
    pub instruction: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiGenerateResult {
    pub request_id: String,
    pub provider_id: String,
    pub provider_name: String,
    pub model: String,
    pub operation: String,
    pub content: String,
}

#[derive(Debug, Clone)]
struct ProviderRecord {
    id: String,
    name: String,
    base_url: String,
    model: String,
    api_style: String,
    is_default: bool,
    has_secret: bool,
    last_test_status: Option<String>,
    last_test_error: Option<String>,
    created_at: String,
    updated_at: String,
}

impl ProviderRecord {
    fn summary(&self) -> AiProviderSummary {
        AiProviderSummary {
            id: self.id.clone(),
            name: self.name.clone(),
            base_url: self.base_url.clone(),
            model: self.model.clone(),
            api_style: self.api_style.clone(),
            is_default: self.is_default,
            configured: self.has_secret,
            last_test_status: self.last_test_status.clone(),
            last_test_error: self.last_test_error.clone(),
            created_at: self.created_at.clone(),
            updated_at: self.updated_at.clone(),
        }
    }
}

#[cfg(test)]
mod tests;

mod provider;
pub use provider::{
    delete_provider_with_vault, keyring_vault, list_providers, save_provider_with_vault,
    set_default_provider,
};

mod prompt;
pub use prompt::build_prompt;

mod client;
pub use client::chat_completion;

mod service;
pub use service::{generate_with_vault, test_provider_with_vault};

mod audit;
pub use audit::{assert_secret_absent_from_path, audit_database_for_secret};
