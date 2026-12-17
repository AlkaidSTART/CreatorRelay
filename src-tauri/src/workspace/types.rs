use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Document {
    pub(crate) id: String,
    pub(crate) title: String,
    pub(crate) path: String,
    pub(crate) updated_at: String,
    pub(crate) preview: String,
    pub(crate) word_count: usize,
    pub(crate) char_count: usize,
    pub(crate) tags: Vec<String>,
    pub(crate) content_hash: String,
    pub(crate) assets: Vec<WorkspaceAsset>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DocumentContent {
    pub(crate) content: String,
    pub(crate) content_hash: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkspaceAsset {
    pub(crate) path: String,
    pub(crate) markdown: String,
    pub(crate) mime_type: String,
    pub(crate) size: u64,
    pub(crate) available: bool,
    pub(crate) warning: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkspaceAssetContent {
    pub(crate) bytes: Vec<u8>,
    pub(crate) mime_type: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Revision {
    pub(crate) id: String,
    pub(crate) created_at: String,
    pub(crate) label: String,
    pub(crate) preview: String,
    pub(crate) diff: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkspaceInfo {
    pub(crate) path: String,
    pub(crate) name: String,
}
