use super::McpCallError;
use crate::mcp::McpFieldError;
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct WorkPageCursor {
    pub(super) version: u8,
    pub(super) platform_id: String,
    pub(super) offset: usize,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct WorkChangeCursor {
    pub(super) version: u8,
    pub(super) platform_id: String,
    pub(super) updated_at: String,
    pub(super) work_id: String,
}

pub(super) fn encode_cursor<T: Serialize>(cursor: &T) -> Result<String, McpCallError> {
    let bytes = serde_json::to_vec(cursor).map_err(|error| McpCallError {
        code: "CURSOR_SERIALIZE_ERROR".to_string(),
        message: error.to_string(),
        field_errors: Vec::new(),
    })?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

pub(super) fn decode_cursor<T: for<'de> Deserialize<'de>>(
    raw: &str,
    field: &str,
) -> Result<T, McpCallError> {
    let bytes = URL_SAFE_NO_PAD.decode(raw).map_err(|_| McpCallError {
        code: "INVALID_CURSOR".to_string(),
        message: "分页游标无效".to_string(),
        field_errors: vec![McpFieldError {
            path: field.to_string(),
            message: "游标无法解码，请从第一页重新调用".to_string(),
        }],
    })?;
    serde_json::from_slice(&bytes).map_err(|_| McpCallError {
        code: "INVALID_CURSOR".to_string(),
        message: "分页游标结构无效".to_string(),
        field_errors: vec![McpFieldError {
            path: field.to_string(),
            message: "游标版本或内容不匹配，请从第一页重新调用".to_string(),
        }],
    })
}
