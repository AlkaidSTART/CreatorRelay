use super::cursor::*;
use super::*;
use crate::operations::{ExternalWorkFilter, SyncPlatformWorksInput};

fn structured_work(work: &operations::ExternalWork) -> Value {
    json!({
        "workId": work.id,
        "sourceKey": work.source_key,
        "accountId": work.account_id,
        "platformId": work.platform_id,
        "platformName": work.platform_name,
        "accountAlias": work.account_alias,
        "externalId": work.external_id,
        "title": work.title,
        "contentKind": work.content_kind,
        "originalContentType": work.original_content_type,
        "rawFields": work.raw_fields,
        "url": work.url,
        "publishedAt": work.published_at,
        "source": work.source,
        "syncedAt": work.synced_at,
        "createdAt": work.created_at,
        "updatedAt": work.updated_at,
        "metrics": work.metrics,
    })
}

pub(super) fn execute_work_list(
    profile: &PlatformMcpProfile,
    conn: &Connection,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let page_size = arguments
        .get("pageSize")
        .or_else(|| arguments.get("limit"))
        .and_then(Value::as_u64)
        .unwrap_or(20)
        .clamp(1, 100) as usize;
    let offset = arguments
        .get("cursor")
        .and_then(Value::as_str)
        .map(|raw| decode_cursor::<WorkPageCursor>(raw, "cursor"))
        .transpose()?
        .map(|cursor| {
            if cursor.version != 1 || cursor.platform_id != profile.platform_id {
                Err(McpCallError {
                    code: "INVALID_CURSOR".to_string(),
                    message: "分页游标与当前平台不匹配".to_string(),
                    field_errors: vec![McpFieldError {
                        path: "cursor".to_string(),
                        message: "请使用该平台工具返回的 nextCursor".to_string(),
                    }],
                })
            } else {
                Ok(cursor.offset)
            }
        })
        .transpose()?
        .unwrap_or(0);
    let native_id = arguments
        .get(&profile.native_work_id_field)
        .and_then(Value::as_str);
    let filter = ExternalWorkFilter {
        keyword: arguments
            .get("keyword")
            .and_then(Value::as_str)
            .map(str::to_string),
        platform_id: Some(profile.platform_id.clone()),
        account_id: arguments
            .get("accountId")
            .and_then(Value::as_str)
            .map(str::to_string),
        content_kind: arguments
            .get("contentKind")
            .and_then(Value::as_str)
            .map(str::to_string),
        published_from: arguments
            .get("publishedFrom")
            .and_then(Value::as_str)
            .map(str::to_string),
        published_to: arguments
            .get("publishedTo")
            .and_then(Value::as_str)
            .map(str::to_string),
    };
    let works = operations::list_external_works(conn, &filter).map_err(|error| McpCallError {
        code: "WORK_LIST_FAILED".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    let native_filter_keys = arguments
        .as_object()
        .map(|object| {
            object
                .keys()
                .filter(|key| {
                    !matches!(
                        key.as_str(),
                        "accountId"
                            | "contentKind"
                            | "keyword"
                            | "publishedFrom"
                            | "publishedTo"
                            | "cursor"
                            | "pageSize"
                            | "limit"
                    ) && key.as_str() != profile.native_work_id_field
                })
                .cloned()
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let works = works
        .into_iter()
        .filter(|work| native_id.is_none_or(|value| work.external_id == value))
        .filter(|work| {
            native_filter_keys.iter().all(|key| {
                let Some(expected) = arguments.get(key) else {
                    return true;
                };
                let Some(actual) = work.raw_fields.get(key) else {
                    // Local records may not carry every platform field. Missing
                    // native fields are disclosed rather than treated as a match.
                    return true;
                };
                actual == expected
                    || actual.to_string().trim_matches('"')
                        == expected.to_string().trim_matches('"')
            })
        })
        .collect::<Vec<_>>();
    let total_count = works.len();
    let page = works
        .iter()
        .skip(offset)
        .take(page_size)
        .collect::<Vec<_>>();
    let next_offset = offset.saturating_add(page.len());
    let has_next_page = next_offset < total_count;
    let next_cursor = has_next_page
        .then(|| {
            encode_cursor(&WorkPageCursor {
                version: 1,
                platform_id: profile.platform_id.clone(),
                offset: next_offset,
            })
        })
        .transpose()?;
    let items = page.into_iter().map(structured_work).collect::<Vec<_>>();
    let mut result = profile_summary(profile);
    result["items"] = Value::Array(items.clone());
    result["count"] = json!(items.len());
    result["pageInfo"] = json!({
        "offset": offset,
        "pageSize": page_size,
        "totalCount": total_count,
        "hasNextPage": has_next_page,
        "nextCursor": next_cursor,
        "snapshotAt": chrono::Utc::now().to_rfc3339(),
    });
    result["nativeWorkIdField"] = json!(profile.native_work_id_field);
    result["nativeFilters"] = json!(native_filter_keys);
    result["warnings"] = if native_filter_keys.is_empty() {
        json!([])
    } else {
        json!(["平台原生筛选字段仅在本地 rawFields 已包含该字段时生效；缺失字段不会伪造匹配。"])
    };
    Ok(success_result(result))
}

pub(super) fn execute_work_get(
    profile: &PlatformMcpProfile,
    conn: &Connection,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let work_id = arguments.get("workId").and_then(Value::as_str);
    let native_id = arguments
        .get(&profile.native_work_id_field)
        .and_then(Value::as_str);
    if work_id.is_none() && native_id.is_none() {
        return Err(McpCallError {
            code: "INVALID_ARGUMENT".to_string(),
            message: "必须提供 workId 或平台原生作品 ID".to_string(),
            field_errors: vec![McpFieldError {
                path: "workId".to_string(),
                message: format!("workId 或 {} 至少提供一个", profile.native_work_id_field),
            }],
        });
    }
    let work = if let Some(work_id) = work_id {
        operations::external_work(conn, work_id).map_err(|error| McpCallError {
            code: "WORK_NOT_FOUND".to_string(),
            message: error,
            field_errors: vec![McpFieldError {
                path: "workId".to_string(),
                message: "未找到本地作品".to_string(),
            }],
        })?
    } else {
        let native_id = native_id.unwrap_or_default();
        operations::list_external_works(
            conn,
            &ExternalWorkFilter {
                platform_id: Some(profile.platform_id.clone()),
                account_id: arguments
                    .get("accountId")
                    .and_then(Value::as_str)
                    .map(str::to_string),
                ..ExternalWorkFilter::default()
            },
        )
        .map_err(|error| McpCallError {
            code: "WORK_GET_FAILED".to_string(),
            message: error,
            field_errors: Vec::new(),
        })?
        .into_iter()
        .find(|work| work.external_id == native_id)
        .ok_or_else(|| McpCallError {
            code: "WORK_NOT_FOUND".to_string(),
            message: format!(
                "未找到 {}={} 的本地作品；请先同步作品数据",
                profile.native_work_id_field, native_id
            ),
            field_errors: vec![McpFieldError {
                path: profile.native_work_id_field.clone(),
                message: "本地没有匹配作品".to_string(),
            }],
        })?
    };
    if work.platform_id != profile.platform_id {
        return Err(McpCallError {
            code: "WORK_PLATFORM_MISMATCH".to_string(),
            message: "作品不属于当前平台工具".to_string(),
            field_errors: Vec::new(),
        });
    }
    let mut result = profile_summary(profile);
    result["work"] = structured_work(&work);
    Ok(success_result(result))
}

pub(super) fn execute_work_changes(
    profile: &PlatformMcpProfile,
    conn: &Connection,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let page_size = arguments
        .get("pageSize")
        .and_then(Value::as_u64)
        .unwrap_or(50)
        .clamp(1, 200) as usize;
    let cursor = arguments
        .get("cursor")
        .and_then(Value::as_str)
        .map(|raw| decode_cursor::<WorkChangeCursor>(raw, "cursor"))
        .transpose()?
        .map(|cursor| {
            if cursor.version != 1 || cursor.platform_id != profile.platform_id {
                Err(McpCallError {
                    code: "INVALID_CURSOR".to_string(),
                    message: "增量游标与当前平台不匹配".to_string(),
                    field_errors: vec![McpFieldError {
                        path: "cursor".to_string(),
                        message: "请使用该平台变更工具返回的 nextCursor".to_string(),
                    }],
                })
            } else {
                Ok(cursor)
            }
        })
        .transpose()?;
    let updated_after = arguments.get("updatedAfter").and_then(Value::as_str);
    let mut works = operations::list_external_works(
        conn,
        &ExternalWorkFilter {
            platform_id: Some(profile.platform_id.clone()),
            account_id: arguments
                .get("accountId")
                .and_then(Value::as_str)
                .map(str::to_string),
            ..ExternalWorkFilter::default()
        },
    )
    .map_err(|error| McpCallError {
        code: "WORK_CHANGES_FAILED".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    if let Some(updated_after) = updated_after {
        works.retain(|work| work.updated_at.as_str() > updated_after);
    }
    works.sort_by(|left, right| {
        left.updated_at
            .cmp(&right.updated_at)
            .then_with(|| left.id.cmp(&right.id))
    });
    if let Some(cursor) = &cursor {
        works.retain(|work| {
            work.updated_at.as_str() > cursor.updated_at.as_str()
                || (work.updated_at == cursor.updated_at && work.id > cursor.work_id)
        });
    }
    let has_more = works.len() > page_size;
    let page = works.into_iter().take(page_size).collect::<Vec<_>>();
    let next_cursor = page
        .last()
        .map(|work| {
            encode_cursor(&WorkChangeCursor {
                version: 1,
                platform_id: profile.platform_id.clone(),
                updated_at: work.updated_at.clone(),
                work_id: work.id.clone(),
            })
        })
        .transpose()?;
    let mut result = profile_summary(profile);
    result["changes"] = json!(
        page.iter()
            .map(|work| json!({
                "changeType": "upsert",
                "work": structured_work(work),
            }))
            .collect::<Vec<_>>()
    );
    result["pageInfo"] = json!({
        "pageSize": page_size,
        "hasNextPage": has_more,
        "nextCursor": next_cursor,
        "snapshotAt": chrono::Utc::now().to_rfc3339(),
    });
    result["warnings"] =
        json!(["当前增量源仅包含本地 upsert 记录；平台删除事件尚未同步，不会伪造 tombstone。"]);
    Ok(success_result(result))
}

pub(super) fn execute_work_sync(
    profile: &PlatformMcpProfile,
    conn: &mut Connection,
    runtime: &PluginRuntime,
    arguments: &Value,
) -> Result<CoreToolExecution, McpCallError> {
    let account_id = arguments
        .get("accountId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let adapter_id = arguments
        .get("adapterId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let account = platforms::list_accounts(conn)
        .map_err(|error| McpCallError {
            code: "ACCOUNT_SERVICE_ERROR".to_string(),
            message: error,
            field_errors: Vec::new(),
        })?
        .into_iter()
        .find(|account| account.id == account_id)
        .ok_or_else(|| McpCallError {
            code: "ACCOUNT_NOT_FOUND".to_string(),
            message: "未找到同步目标账号".to_string(),
            field_errors: vec![McpFieldError {
                path: "accountId".to_string(),
                message: "账号不存在".to_string(),
            }],
        })?;
    if account.platform_id != profile.platform_id {
        return Err(McpCallError {
            code: "ACCOUNT_PLATFORM_MISMATCH".to_string(),
            message: "账号与当前平台工具不匹配".to_string(),
            field_errors: vec![McpFieldError {
                path: "accountId".to_string(),
                message: "请选择该平台的账号".to_string(),
            }],
        });
    }
    let sync = operations::sync_platform_works(
        conn,
        runtime,
        &SyncPlatformWorksInput {
            account_id: account.id,
            platform_id: profile.platform_id.clone(),
            platform_name: profile.platform_name.clone(),
            account_alias: account.alias,
            adapter_id: adapter_id.to_string(),
            as_of: arguments
                .get("asOf")
                .and_then(Value::as_str)
                .map(str::to_string),
            cursor: arguments
                .get("cursor")
                .and_then(Value::as_str)
                .map(str::to_string),
        },
    )
    .map_err(|error| McpCallError {
        code: "WORK_SYNC_FAILED".to_string(),
        message: error,
        field_errors: Vec::new(),
    })?;
    let status = if sync.status == "SUCCESS" || sync.status == "PARTIAL" {
        "success"
    } else {
        "failed"
    };
    let mut result = profile_summary(profile);
    result["sync"] = serde_json::to_value(sync).map_err(|error| McpCallError {
        code: "WORK_SYNC_SERIALIZE_ERROR".to_string(),
        message: error.to_string(),
        field_errors: Vec::new(),
    })?;
    Ok(CoreToolExecution {
        status: status.to_string(),
        result,
    })
}
