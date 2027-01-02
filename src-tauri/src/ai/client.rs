use super::provider::normalize_base_url;
use crate::logging;
use serde_json::{Value, json};
use std::time::Duration;

fn sanitized_provider_error(error: &str) -> String {
    logging::redact_sensitive(error)
        .replace(['\r', '\n'], " ")
        .chars()
        .take(600)
        .collect()
}

pub fn chat_completion(
    base_url: &str,
    api_key: &str,
    model: &str,
    prompt: &str,
    timeout: Duration,
) -> Result<String, String> {
    let base_url = normalize_base_url(base_url)?;
    let agent = ureq::Agent::config_builder()
        .timeout_global(Some(timeout))
        .build()
        .new_agent();
    let response = agent
        .post(&format!("{base_url}/chat/completions"))
        .header("Authorization", &format!("Bearer {api_key}"))
        .header("Content-Type", "application/json")
        .header("Accept", "application/json")
        .send_json(json!({
            "model": model,
            "messages": [
                {
                    "role": "system",
                    "content": "You are a concise writing assistant. Return only the requested result."
                },
                { "role": "user", "content": prompt }
            ],
            "temperature": 0.4
        }))
        .map_err(request_error)?;
    let body = response
        .into_body()
        .read_to_string()
        .map_err(|_| "模型响应无法读取".to_string())?;
    let value: Value =
        serde_json::from_str(&body).map_err(|_| "模型响应不是有效 JSON".to_string())?;
    let content = value
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or("模型响应缺少 choices[0].message.content")?;
    Ok(content.to_string())
}

fn request_error(error: ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(status) => match status {
            401 | 403 => "模型服务拒绝认证，请检查 API Key 是否正确或已过期".to_string(),
            404 => "模型端点不存在，请检查 Base URL 与模型名称".to_string(),
            429 => "模型服务限流，请稍后重试".to_string(),
            _ => format!("模型服务返回 HTTP {status}"),
        },
        _ => sanitized_provider_error(&format!("模型连接失败：{error}")),
    }
}

pub(crate) fn discover_models(base_url: &str, key: &str) -> Result<Vec<String>, String> {
    let url = normalize_base_url(base_url)?;
    let mut response = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .build()
        .new_agent()
        .get(format!("{url}/models"))
        .header("Authorization", format!("Bearer {key}"))
        .call()
        .map_err(|e| match e {
            ureq::Error::StatusCode(404 | 405) => "该地址不支持 /models，请手动填写模型 ID".into(),
            other => request_error(other),
        })?;
    let body: Value = response
        .body_mut()
        .read_json()
        .map_err(|_| "无法解析模型列表，请手动填写模型 ID")?;
    let mut models: Vec<_> = body["data"]
        .as_array()
        .ok_or("响应缺少 data 模型列表")?
        .iter()
        .filter_map(|item| item["id"].as_str())
        .map(str::trim)
        .filter(|id| {
            !id.is_empty()
                && id.chars().count() <= 200
                && *id != key
                && (key.len() < 8 || !id.contains(key))
        })
        .map(String::from)
        .collect();
    models.sort();
    models.dedup();
    if models.is_empty() {
        return Err("未发现可用模型，请手动填写模型 ID".into());
    }
    Ok(models)
}
