use super::{
    API_STYLE_OPENAI_COMPATIBLE, AiProviderInput, AiProviderSummary, MAX_API_KEY_LENGTH,
    ProviderRecord,
};
use crate::platforms::{CredentialVault, KeyringVault};
use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, params};
use uuid::Uuid;

pub(super) fn secret_reference(provider_id: &str) -> String {
    format!("ai:{provider_id}:api-key")
}

pub(super) fn normalize_base_url(value: &str) -> Result<String, String> {
    let mut value = value.trim().trim_end_matches('/').to_string();
    if value.is_empty() {
        return Err("模型端点不能为空".to_string());
    }
    if value.len() > 500 || value.chars().any(char::is_control) {
        return Err("模型端点格式无效".to_string());
    }
    let parsed = url::Url::parse(&value).map_err(|_| "模型端点不是有效 URL".to_string())?;
    if !matches!(parsed.scheme(), "https" | "http") {
        return Err("模型端点必须使用 http 或 https".to_string());
    }
    if parsed.host_str().is_none() || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("模型端点不能包含用户信息".to_string());
    }
    if parsed.scheme() == "http"
        && !matches!(parsed.host_str(), Some("127.0.0.1" | "localhost" | "::1"))
    {
        return Err("非本地模型端点必须使用 HTTPS".to_string());
    }
    while value.ends_with("/chat/completions") {
        value.truncate(value.len() - "/chat/completions".len());
    }
    Ok(value.trim_end_matches('/').to_string())
}

fn validate_provider_input(
    input: &AiProviderInput,
) -> Result<(String, String, String, String), String> {
    let name = input.name.trim();
    if name.is_empty() || name.chars().count() > 80 {
        return Err("供应商名称需为 1 至 80 个字符".to_string());
    }
    let model = input.model.trim();
    if model.is_empty() || model.chars().count() > 200 {
        return Err("模型名称需为 1 至 200 个字符".to_string());
    }
    let base_url = normalize_base_url(&input.base_url)?;
    let api_style = input
        .api_style
        .as_deref()
        .unwrap_or(API_STYLE_OPENAI_COMPATIBLE)
        .trim();
    if api_style != API_STYLE_OPENAI_COMPATIBLE {
        return Err("当前仅支持 OpenAI Compatible 对话端点".to_string());
    }
    Ok((
        name.to_string(),
        base_url,
        model.to_string(),
        api_style.to_string(),
    ))
}

fn provider_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ProviderRecord> {
    Ok(ProviderRecord {
        id: row.get(0)?,
        name: row.get(1)?,
        base_url: row.get(2)?,
        model: row.get(3)?,
        api_style: row.get(4)?,
        is_default: row.get::<_, i64>(5)? != 0,
        has_secret: row.get::<_, i64>(6)? != 0,
        last_test_status: row.get(7)?,
        last_test_error: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

const PROVIDER_SELECT: &str = "SELECT id, name, base_url, model, api_style, is_default, has_secret,
       last_test_status, last_test_error, created_at, updated_at FROM ai_providers";

pub(super) fn provider_record(
    conn: &Connection,
    provider_id: &str,
) -> Result<ProviderRecord, String> {
    conn.query_row(
        &format!("{PROVIDER_SELECT} WHERE id=?1"),
        [provider_id],
        provider_from_row,
    )
    .optional()
    .map_err(|_| "AI 供应商读取失败".to_string())?
    .ok_or_else(|| "未找到 AI 供应商".to_string())
}

pub fn list_providers(conn: &Connection) -> Result<Vec<AiProviderSummary>, String> {
    let mut statement = conn
        .prepare(&format!(
            "{PROVIDER_SELECT} ORDER BY is_default DESC, updated_at DESC"
        ))
        .map_err(|_| "AI 供应商列表准备失败".to_string())?;
    let records = statement
        .query_map([], provider_from_row)
        .map_err(|_| "AI 供应商列表读取失败".to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|_| "AI 供应商记录解析失败".to_string())?;
    Ok(records.into_iter().map(|record| record.summary()).collect())
}

fn apply_default(conn: &Connection, provider_id: &str) -> Result<(), String> {
    conn.execute("UPDATE ai_providers SET is_default=0", [])
        .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE ai_providers SET is_default=1, updated_at=?1 WHERE id=?2",
        params![Utc::now().to_rfc3339(), provider_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn save_provider_with_vault(
    conn: &Connection,
    input: &AiProviderInput,
    vault: &dyn CredentialVault,
) -> Result<AiProviderSummary, String> {
    let (name, base_url, model, api_style) = validate_provider_input(input)?;
    let now = Utc::now().to_rfc3339();
    let id = input
        .id
        .clone()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    if id.len() > 128
        || !id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
    {
        return Err("供应商 ID 格式无效".to_string());
    }
    let existing = conn
        .query_row(
            &format!("{PROVIDER_SELECT} WHERE id=?1"),
            [&id],
            provider_from_row,
        )
        .optional()
        .map_err(|_| "AI 供应商读取失败".to_string())?;
    let api_key = input
        .api_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    if let Some(key) = api_key {
        validate_key(key)?;
        vault.set(&secret_reference(&id), key)?;
    } else if existing.as_ref().is_none_or(|record| !record.has_secret) {
        return Err("请提供 API Key".to_string());
    }
    if api_key.is_none() && existing.as_ref().is_some_and(|r| r.base_url != base_url) {
        return Err("更改 Base URL 后请重新输入 API Key".into());
    }
    let has_secret = if api_key.is_some() {
        1
    } else {
        existing
            .as_ref()
            .map(|record| record.has_secret as i64)
            .unwrap_or(0)
    };
    let is_default = input
        .is_default
        .or_else(|| existing.as_ref().map(|record| record.is_default))
        .unwrap_or(false);
    if let Some(record) = existing {
        conn.execute(
            "UPDATE ai_providers SET name=?1, base_url=?2, model=?3, api_style=?4,
                last_test_status=NULL, last_test_error=NULL, has_secret=?5, updated_at=?6 WHERE id=?7",
            params![name, base_url, model, api_style, has_secret, now, record.id],
        )
        .map_err(|e| e.to_string())?;
    } else {
        conn.execute(
            "INSERT INTO ai_providers(id, name, base_url, model, api_style, is_default, has_secret,
                last_test_status, last_test_error, created_at, updated_at)
             VALUES(?1, ?2, ?3, ?4, ?5, 0, ?6, NULL, NULL, ?7, ?7)",
            params![id, name, base_url, model, api_style, has_secret, now],
        )
        .map_err(|e| e.to_string())?;
    }
    if is_default {
        apply_default(conn, &id)?;
    }
    Ok(provider_record(conn, &id)?.summary())
}

pub fn set_default_provider(
    conn: &Connection,
    provider_id: &str,
) -> Result<AiProviderSummary, String> {
    let record = provider_record(conn, provider_id)?;
    if !record.has_secret {
        return Err("请先为该供应商保存 API Key".to_string());
    }
    apply_default(conn, provider_id)?;
    Ok(provider_record(conn, provider_id)?.summary())
}

pub fn delete_provider_with_vault(
    conn: &Connection,
    provider_id: &str,
    vault: &dyn CredentialVault,
) -> Result<(), String> {
    provider_record(conn, provider_id)?;
    vault.delete(&secret_reference(provider_id))?;
    conn.execute("DELETE FROM ai_providers WHERE id=?1", [provider_id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn keyring_vault() -> KeyringVault {
    KeyringVault
}

pub(super) fn validate_key(key: &str) -> Result<(), String> {
    if key.len() > MAX_API_KEY_LENGTH || key.chars().any(char::is_control) {
        return Err("API Key 格式无效".to_string());
    }
    Ok(())
}
