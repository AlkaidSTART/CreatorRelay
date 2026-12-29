use super::*;
use crate::operations::ExternalWorkFilter;
use crate::operations::{AnalyticsGranularity, AnalyticsQuery};

pub(super) fn execute_analytics(
    profile: &PlatformMcpProfile,
    conn: &Connection,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let range = arguments
        .get("range")
        .and_then(Value::as_str)
        .unwrap_or("7d");
    let granularity = match arguments
        .get("granularity")
        .and_then(Value::as_str)
        .unwrap_or("day")
    {
        "day" => AnalyticsGranularity::Day,
        "week" => AnalyticsGranularity::Week,
        "month" => AnalyticsGranularity::Month,
        other => {
            return Err(McpCallError {
                code: "INVALID_ARGUMENT".to_string(),
                message: "granularity 无效".to_string(),
                field_errors: vec![McpFieldError {
                    path: "granularity".to_string(),
                    message: format!("未知粒度：{other}"),
                }],
            });
        }
    };
    let native_id = arguments
        .get(&profile.native_work_id_field)
        .and_then(Value::as_str);
    let work_filter = ExternalWorkFilter {
        platform_id: Some(profile.platform_id.clone()),
        account_id: arguments
            .get("accountId")
            .and_then(Value::as_str)
            .map(str::to_string),
        content_kind: arguments
            .get("contentKind")
            .and_then(Value::as_str)
            .map(str::to_string),
        ..ExternalWorkFilter::default()
    };
    let works =
        operations::list_external_works(conn, &work_filter).map_err(|error| McpCallError {
            code: "ANALYTICS_SERVICE_ERROR".to_string(),
            message: error,
            field_errors: Vec::new(),
        })?;
    let work_id = native_id.and_then(|native_id| {
        works
            .iter()
            .find(|work| work.external_id == native_id)
            .map(|work| work.id.clone())
    });
    if native_id.is_some() && work_id.is_none() {
        return Err(McpCallError {
            code: "WORK_NOT_FOUND".to_string(),
            message: format!(
                "未找到 {}={} 的本地作品；请先同步作品数据",
                profile.native_work_id_field,
                native_id.unwrap_or_default()
            ),
            field_errors: vec![McpFieldError {
                path: profile.native_work_id_field.clone(),
                message: "本地没有匹配作品".to_string(),
            }],
        });
    }
    let mut analytics = operations::analytics_trend(
        conn,
        &AnalyticsQuery {
            range: range.to_string(),
            granularity,
            platform_id: Some(profile.platform_id.clone()),
            account_id: arguments
                .get("accountId")
                .and_then(Value::as_str)
                .map(str::to_string),
            content_kind: arguments
                .get("contentKind")
                .and_then(Value::as_str)
                .map(str::to_string),
            work_id,
        },
    )
    .map_err(|error| McpCallError {
        code: "ANALYTICS_SERVICE_ERROR".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    if let Some(metrics) = arguments.get("metrics").and_then(Value::as_array) {
        let names = metrics
            .iter()
            .filter_map(Value::as_str)
            .collect::<std::collections::HashSet<_>>();
        if !names.is_empty() {
            analytics
                .series
                .retain(|series| names.contains(series.metric_name.as_str()));
        }
    }
    let mut result = profile_summary(profile);
    result["analytics"] = serde_json::to_value(analytics).map_err(|error| McpCallError {
        code: "ANALYTICS_SERIALIZE_ERROR".to_string(),
        message: error.to_string(),
        field_errors: Vec::new(),
    })?;
    result["metricMappings"] = json!(
        profile
            .field_mappings
            .iter()
            .filter(|mapping| mapping.direction == "read")
            .map(|mapping| json!({
                "unifiedField": mapping.unified_field,
                "platformField": mapping.platform_field,
                "notes": mapping.notes,
            }))
            .collect::<Vec<_>>()
    );
    Ok(success_result(result))
}
