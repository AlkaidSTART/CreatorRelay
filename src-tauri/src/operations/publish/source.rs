use crate::content::ContentKind;
use crate::operations::PublishSourceType;
use crate::operations::types::{SourceSnapshot, TaskRow};
use crate::plugins::{PublishInput, PublishMediaRef};
use crate::{content, plugins};
use sha2::{Digest, Sha256};
use std::path::Path;

pub(super) fn digest(value: &str) -> String {
    format!("{:x}", Sha256::digest(value.as_bytes()))
}

pub(super) fn parse_content_kind(value: &str) -> Result<ContentKind, String> {
    match value {
        "video" => Ok(ContentKind::Video),
        "imageText" => Ok(ContentKind::ImageText),
        "imageArticle" => Ok(ContentKind::ImageArticle),
        "article" => Ok(ContentKind::Article),
        _ => Err(format!("未知内容形态：{value}")),
    }
}

pub(super) fn plugin_content_kind(kind: ContentKind) -> plugins::ContentKind {
    match kind {
        ContentKind::Video => plugins::ContentKind::Video,
        ContentKind::ImageText => plugins::ContentKind::ImageText,
        ContentKind::ImageArticle => plugins::ContentKind::ImageArticle,
        ContentKind::Article => plugins::ContentKind::Article,
    }
}

pub(super) fn source_snapshot(
    workspace: &Path,
    source_type: PublishSourceType,
    source_id: &str,
) -> Result<SourceSnapshot, String> {
    match source_type {
        PublishSourceType::PlatformDraft => {
            let draft = content::read_platform_draft(workspace, source_id)?;
            let package = content::read_content_package(workspace, &draft.content_id)?;
            Ok(SourceSnapshot {
                source_type,
                source_id: draft.id,
                summary: draft.summary,
                platform_id: Some(draft.platform_id),
                base_hash: Some(draft.source_version),
                content_id: draft.content_id,
                content_version: draft.hash,
                content_kind: package.manifest.kind,
                title: draft.title,
                body: draft.body,
                tags: draft.tags,
                cover: draft.cover,
                media: draft.media,
            })
        }
        PublishSourceType::Content => {
            let package = content::read_content_package(workspace, source_id)?;
            Ok(SourceSnapshot {
                source_type,
                source_id: package.manifest.id.clone(),
                summary: package.manifest.summary.clone(),
                platform_id: None,
                base_hash: None,
                content_id: package.manifest.id.clone(),
                content_version: package.content_version,
                content_kind: package.manifest.kind,
                title: package.manifest.title,
                body: if package.manifest.kind.as_str() == "imageText"
                    && package.body.trim().is_empty()
                {
                    package.manifest.summary
                } else {
                    package.body
                },
                tags: package.manifest.tags,
                cover: package.manifest.cover,
                media: package.manifest.media,
            })
        }
    }
}

pub(in crate::operations) fn validate_source_unchanged(
    workspace: &Path,
    task: &TaskRow,
) -> Result<SourceSnapshot, String> {
    let snapshot = source_snapshot(workspace, task.source_type, &task.source_id)?;
    if snapshot.content_version != task.content_version {
        return Err("源内容版本已经变化，请重新创建发布任务以核对最新内容".to_string());
    }
    if snapshot.content_kind != task.content_kind
        || snapshot.tags != task.tags()?
        || snapshot.title != task.title
        || snapshot.body != task.body
        || snapshot.media != task.media()?
        || snapshot.cover != task.cover()?
    {
        return Err("源内容与已确认快照不一致，请重新创建发布任务".to_string());
    }
    Ok(snapshot)
}

pub(super) fn publish_input_from_task(task: &TaskRow) -> Result<PublishInput, String> {
    let media = task
        .media()?
        .into_iter()
        .map(|asset| PublishMediaRef {
            asset_id: asset.id,
            kind: match asset.kind {
                content::AssetKind::Video => plugins::MediaKind::Video,
                content::AssetKind::Image => plugins::MediaKind::Image,
            },
            mime_type: asset.mime_type,
            byte_size: asset.byte_size,
            order: asset.order,
            role: Some("media".to_string()),
        })
        .collect::<Vec<_>>();
    let cover = task.cover()?.map(|asset| PublishMediaRef {
        asset_id: asset.id,
        kind: plugins::MediaKind::Image,
        mime_type: asset.mime_type,
        byte_size: asset.byte_size,
        order: asset.order,
        role: Some("cover".to_string()),
    });
    Ok(PublishInput {
        content_kind: plugin_content_kind(task.content_kind),
        title: task.title.clone(),
        body: if task.body.trim().is_empty() {
            None
        } else {
            Some(task.body.clone())
        },
        media,
        cover,
    })
}
