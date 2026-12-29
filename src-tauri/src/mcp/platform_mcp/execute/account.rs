use super::*;

pub(super) fn execute_account(
    profile: &PlatformMcpProfile,
    conn: &Connection,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let accounts = platforms::list_accounts(conn).map_err(|error| McpCallError {
        code: "ACCOUNT_SERVICE_ERROR".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    let account_id = arguments.get("accountId").and_then(Value::as_str);
    let accounts = accounts
        .into_iter()
        .filter(|account| account.platform_id == profile.platform_id)
        .filter(|account| account_id.is_none_or(|value| account.id == value))
        .map(|account| {
            json!({
                "id": account.id,
                "platformId": account.platform_id,
                "platformName": account.platform_name,
                "alias": account.alias,
                "nickname": account.nickname,
                "uid": account.uid,
                "status": account.status,
                "enabled": account.enabled,
                "isDefault": account.is_default,
                "lastCheckedAt": account.last_checked_at,
                "lastError": account.last_error,
                "capabilities": account.capabilities,
                "authMode": profile.auth_mode,
            })
        })
        .collect::<Vec<_>>();
    let mut result = profile_summary(profile);
    result["accounts"] = Value::Array(accounts.clone());
    result["count"] = json!(accounts.len());
    result["warnings"] = json!([]);
    if accounts.is_empty() && account_id.is_some() {
        result["warnings"] = json!(["未找到匹配账号；请先在账号页创建并完成对应平台授权。"]);
    }
    Ok(success_result(result))
}
