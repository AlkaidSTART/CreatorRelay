use super::provider::{provider_record, secret_reference};
use super::{AiGenerateRequest, AiGenerateResult, AiTestResult, build_prompt, chat_completion};
use crate::platforms::CredentialVault;
use chrono::Utc;
use rusqlite::{Connection, params};
use std::time::Duration;
use uuid::Uuid;

fn record_call(
    conn: &Connection,
    request_id: &str,
    provider_id: &str,
    request: &AiGenerateRequest,
    status: &str,
    error_code: Option<&str>,
) {
    let _ = conn.execute(
        "INSERT INTO ai_call_audit(id, provider_id, operation, content_kind, status, error_code, created_at)
         VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            request_id,
            provider_id,
            request.operation,
            request.content_kind.as_str(),
            status,
            error_code,
            Utc::now().to_rfc3339()
        ],
    );
}

fn update_test_state(
    conn: &Connection,
    provider_id: &str,
    status: &str,
    error: Option<&str>,
) -> Result<(), String> {
    conn.execute(
        "UPDATE ai_providers SET last_test_status=?1, last_test_error=?2, updated_at=?3 WHERE id=?4",
        params![status, error, Utc::now().to_rfc3339(), provider_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn test_provider_with_vault(
    conn: &Connection,
    provider_id: &str,
    vault: &dyn CredentialVault,
) -> Result<AiTestResult, String> {
    let record = provider_record(conn, provider_id)?;
    let key = vault
        .get(&secret_reference(provider_id))?
        .ok_or("该供应商尚未保存 API Key")?;
    let started = std::time::Instant::now();
    let result = chat_completion(
        &record.base_url,
        &key,
        &record.model,
        "Reply with the single word OK.",
        Duration::from_secs(15),
    );
    let latency_ms = started.elapsed().as_millis();
    match result {
        Ok(_) => {
            update_test_state(conn, provider_id, "ok", None)?;
            Ok(AiTestResult {
                provider_id: provider_id.to_string(),
                ok: true,
                message: "连接成功，模型已返回响应".to_string(),
                latency_ms,
                status: Some("ok".to_string()),
            })
        }
        Err(error) => {
            update_test_state(conn, provider_id, "failed", Some(&error))?;
            Ok(AiTestResult {
                provider_id: provider_id.to_string(),
                ok: false,
                message: error,
                latency_ms,
                status: Some("failed".to_string()),
            })
        }
    }
}

pub fn generate_with_vault(
    conn: &Connection,
    request: &AiGenerateRequest,
    vault: &dyn CredentialVault,
) -> Result<AiGenerateResult, String> {
    let record = provider_record(conn, &request.provider_id)?;
    let key = vault
        .get(&secret_reference(&record.id))?
        .ok_or("该供应商尚未保存 API Key")?;
    let prompt = build_prompt(request)?;
    let request_id = Uuid::new_v4().to_string();
    match chat_completion(
        &record.base_url,
        &key,
        &record.model,
        &prompt,
        Duration::from_secs(60),
    ) {
        Ok(content) => {
            record_call(conn, &request_id, &record.id, request, "success", None);
            Ok(AiGenerateResult {
                request_id,
                provider_id: record.id,
                provider_name: record.name,
                model: record.model,
                operation: request.operation.clone(),
                content,
            })
        }
        Err(error) => {
            record_call(
                conn,
                &request_id,
                &record.id,
                request,
                "failed",
                Some("PROVIDER_ERROR"),
            );
            Err(error)
        }
    }
}
