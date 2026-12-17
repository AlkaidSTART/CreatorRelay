use crate::browser_bridge::BrowserBridge;
use serde::Serialize;
use std::{
    path::{Path, PathBuf},
    thread,
    time::Duration,
};
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct BrowserStageReceipt {
    pub platform_id: String,
    pub platform_name: String,
    pub content_id: String,
    pub url: String,
    pub page_status: String,
    pub uploaded_media_count: usize,
    pub uploaded_cover: bool,
    pub title_filled: bool,
    pub body_filled: bool,
    pub tags_filled: usize,
    pub captured_at: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct BrowserSubmitReceipt {
    pub platform_id: String,
    pub content_id: String,
    pub mode: String,
    pub button_label: String,
    pub clicked: bool,
    pub url: String,
    pub page_status: String,
    pub captured_at: String,
    pub note: String,
}

#[allow(clippy::too_many_arguments)]
pub(super) fn stage_publish(
    bridge: &BrowserBridge,
    conn: &rusqlite::Connection,
    platform_id: &str,
    publish_url: &str,
    content_id: &str,
    title: &str,
    body: &str,
    tags: &[String],
    media_files: &[PathBuf],
    cover_file: Option<&Path>,
) -> Result<BrowserStageReceipt, String> {
    let page = bridge.open_form(conn, platform_id, publish_url)?;
    let mut uploaded_cover = false;
    if !media_files.is_empty() || cover_file.is_some() {
        let mut inputs = page.file_inputs()?;
        if inputs.is_empty() {
            page.open_upload()?;
            page.wait_for("file")?;
            inputs = page.file_inputs()?;
        }
        if inputs.is_empty() {
            return Err("当前发布页未找到可用的文件上传控件；未执行任何提交".to_string());
        }
        if media_files.is_empty() {
            if let Some(cover) = cover_file {
                page.upload(0, &[cover.to_path_buf()])?;
                uploaded_cover = true;
            }
        } else {
            page.upload(0, media_files)?;
            if let Some(cover) = cover_file
                && inputs.len() > 1
            {
                page.upload(1, &[cover.to_path_buf()])?;
                uploaded_cover = true;
            }
        }
    }
    page.wait_for("editor")?;
    let hashtags = if platform_id == "bilibili" {
        tags.join(",")
    } else {
        tags.iter()
            .map(|t| format!("#{t}"))
            .collect::<Vec<_>>()
            .join(" ")
    };
    use crate::browser_bridge::Field;
    let [title_filled, body_filled, tags_filled] = page.fill(&[
        Field {
            hints: &["标题", "title"],
            value: title,
            multiline: false,
        },
        Field {
            hints: &["正文", "内容", "描述", "简介", "body", "content"],
            value: body,
            multiline: true,
        },
        Field {
            hints: &["标签", "话题", "tag", "topic"],
            value: &hashtags,
            multiline: false,
        },
    ])?;
    thread::sleep(Duration::from_millis(500));

    if !title_filled || (!body.is_empty() && !body_filled) {
        return Err("标题或正文未填完，可能已上传素材。请人工检查页面，未开放提交。".into());
    }
    let snapshot = page.capture(Some(content_id))?;
    Ok(BrowserStageReceipt {
        platform_id: platform_id.to_string(),
        platform_name: page.platform_name,
        content_id: content_id.to_string(),
        url: snapshot.url,
        page_status: snapshot.page_status,
        uploaded_media_count: media_files.len(),
        uploaded_cover,
        title_filled,
        body_filled,
        tags_filled: usize::from(tags_filled),
        captured_at: chrono::Utc::now().to_rfc3339(),
        note: if cover_file.is_some() && !uploaded_cover {
            "媒体和文字已暂存；页面只提供单一文件控件，封面需人工设置。未点击保存或发布。"
                .to_string()
        } else {
            "媒体和文字已暂存在隔离浏览器页面；未点击保存草稿或最终发布。".to_string()
        },
    })
}

pub(super) fn submit_current_publish(
    bridge: &BrowserBridge,
    platform_id: &str,
    content_id: &str,
    mode: &str,
    button_label: &str,
) -> Result<BrowserSubmitReceipt, String> {
    if !matches!(mode, "draft" | "publish") {
        return Err("发布模式无效".to_string());
    }

    let page = bridge.staged_page(platform_id, content_id)?;
    let clicked = page.click_exact(button_label)?;
    thread::sleep(Duration::from_millis(800));
    let after = page.capture(None)?;
    Ok(BrowserSubmitReceipt {
        platform_id: platform_id.to_string(),
        content_id: content_id.to_string(),
        mode: mode.to_string(),
        button_label: clicked.clone(),
        clicked: true,
        url: after.url,
        page_status: after.page_status,
        captured_at: chrono::Utc::now().to_rfc3339(),
        note: "已点击一个精确匹配且启用的按钮。结果仍需通过页面或作品列表复核；工具不会自动重试。"
            .to_string(),
    })
}
