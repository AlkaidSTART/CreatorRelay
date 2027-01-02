use chrono::{DateTime, Datelike, Duration, Utc};
use rusqlite::{Connection, OptionalExtension, params};
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
};
use uuid::Uuid;

use crate::{
    content::{self, ContentAsset, ContentKind},
    platforms,
    plugins::{self, CapabilityLevel, PluginRuntime, PublishValidationResult},
};

mod analytics;
mod dashboard;
mod external_works;
mod manual_package;
mod publish;
pub(crate) use publish::lifecycle::{archive_content, backfill_versions, index_source};
pub use publish::lifecycle::{confirm_publication, content_performance};
mod types;

pub use analytics::{
    AnalyticsGranularity, AnalyticsPoint, AnalyticsQuery, AnalyticsResult, AnalyticsSeries,
    analytics_trend,
};
pub use dashboard::{
    DashboardFilter, DashboardFilterApplied, OperationsDashboard, operations_dashboard,
};
pub use external_works::{
    ExternalWork, ExternalWorkFilter, MetricSnapshot, SyncPlatformWorksInput, SyncRunResult,
    external_work, list_external_works, list_sync_runs, sync_platform_works,
};
pub use manual_package::export_manual_publish_package;
pub use publish::{
    cancel_publish_task, complete_manual_publish_task, confirm_publish_task, create_publish_tasks,
    list_publish_task_events, list_publish_tasks, prepare_publish_task, publish_task,
    resolve_uncertain_publish_task, resume_account_tasks, retry_publish_task,
    run_due_publish_tasks, update_publish_task_schedule,
};
pub use types::{
    CreatePublishTasksInput, CreatePublishTasksResult, ManualCompletionInput, ManualPackageAsset,
    ManualPublishPackage, PreviewAction, PublishExecutionMode, PublishPreview, PublishSourceType,
    PublishTargetInput, PublishTask, PublishTaskEvent, PublishTaskStatus, ResolveUncertainInput,
    UncertainOutcome,
};

/// Reuse the publishing pipeline's workspace and snapshot checks for browser observations.
// The browser can only address a confirmed task's media by position.
pub(crate) fn image_post(
    conn: &Connection,
    workspace: &Path,
    task_id: &str,
    index: Option<usize>,
) -> Result<serde_json::Value, String> {
    use base64::Engine as _;
    use serde_json::json;
    let task = publish::task_record(conn, task_id)?;
    let source = publish::validate_source_unchanged(workspace, &task)?;
    if task.content_kind.as_str() != "imageText"
        || source.tags != task.tags()?
        || task.title.trim().is_empty()
        || task.body.trim().is_empty()
    {
        return Err("请检查图文标题、正文和话题，重新生成任务".into());
    }
    let mut media = task.media()?;
    media.sort_by_key(|asset| asset.order);
    if media.is_empty()
        || media.iter().any(|a| {
            !matches!(
                a.mime_type.as_str(),
                "image/png" | "image/jpeg" | "image/webp"
            ) || a.byte_size > 16 * 1024 * 1024
        })
        || media.iter().map(|a| a.byte_size).sum::<u64>() > 64 * 1024 * 1024
    {
        return Err("请选择 PNG、JPEG 或 WebP 图片，单张限 16 MiB，合计限 64 MiB".into());
    }
    if let Some(i) = index {
        let a = media.get(i).ok_or("图片序号无效")?;
        let file = match task.source_type {
            PublishSourceType::Content => {
                content::read_content_asset(workspace, &task.content_id, &a.id)
            }
            PublishSourceType::PlatformDraft => {
                content::read_platform_draft_asset(workspace, &task.source_id, &a.id)
            }
        }?;
        if file.mime_type != a.mime_type
            || file.bytes.len() as u64 != a.byte_size
            || file.bytes.is_empty()
        {
            return Err("图片已变化".into());
        }
        return Ok(
            json!({"index":i,"mime":file.mime_type,"data":base64::engine::general_purpose::STANDARD.encode(file.bytes)}),
        );
    }
    Ok(
        json!({"title":task.title.trim(),"body":task.body.trim(),"tags":source.tags,"count":media.len()}),
    )
}
pub(crate) use publish::{claim_browser_submission, record_browser_receipt};

pub(crate) fn check_browser_cover(
    conn: &Connection,
    workspace: &Path,
    id: &str,
) -> Result<(), String> {
    let task = publish::task_record(conn, id)?;
    let Some(cover) = task.cover()? else {
        return Ok(());
    };
    let media = task.media()?;
    let first = media.iter().min_by_key(|a| a.order).ok_or("没有首图")?;
    let read = |asset: &str| match task.source_type {
        PublishSourceType::Content => {
            content::read_content_asset(workspace, &task.content_id, asset)
        }
        PublishSourceType::PlatformDraft => {
            content::read_platform_draft_asset(workspace, &task.source_id, asset)
        }
    };
    if cover.byte_size != first.byte_size || read(&cover.id)?.bytes != read(&first.id)?.bytes {
        return Err("独立封面与首图不同，请改用人工发布或将封面排在第一张".into());
    }
    Ok(())
}

pub(crate) fn browser_kind(platform: &str, kind: &str) -> bool {
    match platform {
        "xiaohongshu" => kind == "imageText",
        "csdn" | "zhihu" | "juejin" => matches!(kind, "article" | "imageArticle"),
        "douyin" => matches!(kind, "video" | "imageText"),
        "youtube" | "kuaishou" => kind == "video",
        "bilibili" => matches!(kind, "video" | "article" | "imageArticle"),
        "weibo" => matches!(kind, "imageText" | "article"),
        "wechat" => matches!(kind, "article" | "imageArticle" | "imageText" | "video"),
        _ => false,
    }
}

pub(crate) fn browser_files(
    conn: &Connection,
    workspace: &Path,
    id: &str,
) -> Result<Vec<Vec<std::path::PathBuf>>, String> {
    let task = publish::task_record(conn, id)?;
    let mut source = publish::validate_source_unchanged(workspace, &task)?;
    if source.tags != task.tags()? || !browser_kind(&task.platform_id, task.content_kind.as_str()) {
        return Err("内容形态或标签已变化，请重新生成任务".into());
    }
    source.media.sort_by_key(|a| a.order);
    let mut groups = vec![vec![], vec![]];
    for (i, assets) in [source.media, source.cover.into_iter().collect()]
        .into_iter()
        .enumerate()
    {
        for a in assets {
            let path = content::publishing_asset(
                workspace,
                matches!(task.source_type, PublishSourceType::PlatformDraft),
                &task.source_id,
                &a.file,
            )?;
            if a.byte_size == 0 || path.metadata().map_err(|e| e.to_string())?.len() != a.byte_size
            {
                return Err("发布素材已变化".into());
            }
            groups[i].push(path);
        }
    }
    Ok(groups)
}
