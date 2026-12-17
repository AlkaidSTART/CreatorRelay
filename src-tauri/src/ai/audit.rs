use rusqlite::Connection;
use std::fs;
use std::path::Path;

pub fn audit_database_for_secret(conn: &Connection, secret: &str) -> Result<bool, String> {
    if secret.is_empty() {
        return Ok(false);
    }
    let mut statement = conn
        .prepare("SELECT id, name, base_url, model, api_style, last_test_status, last_test_error, created_at, updated_at FROM ai_providers")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([], |row| {
            let mut parts = Vec::new();
            for index in 0..9 {
                parts.push(row.get::<_, String>(index).unwrap_or_default());
            }
            Ok(parts.join("\n"))
        })
        .map_err(|e| e.to_string())?;
    for row in rows {
        if row.map_err(|e| e.to_string())?.contains(secret) {
            return Ok(true);
        }
    }
    let mut audit = conn
        .prepare("SELECT provider_id, operation, content_kind, status, error_code, created_at FROM ai_call_audit")
        .map_err(|e| e.to_string())?;
    let rows = audit
        .query_map([], |row| {
            let mut parts = Vec::new();
            for index in 0..6 {
                parts.push(row.get::<_, String>(index).unwrap_or_default());
            }
            Ok(parts.join("\n"))
        })
        .map_err(|e| e.to_string())?;
    for row in rows {
        if row.map_err(|e| e.to_string())?.contains(secret) {
            return Ok(true);
        }
    }
    Ok(false)
}

pub fn assert_secret_absent_from_path(path: &Path, secret: &str) -> Result<(), String> {
    if path.exists() && fs::read_to_string(path).is_ok_and(|value| value.contains(secret)) {
        return Err(format!("敏感值出现在文件：{}", path.to_string_lossy()));
    }
    Ok(())
}
