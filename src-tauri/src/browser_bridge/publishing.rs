use super::forms::{
    click_exact_button, click_upload_trigger, fill_publish_form, query_file_inputs,
    set_file_input_files,
};
use super::snapshot::wait_for_page_text;
use super::tabs::{
    ensure_local_debugger_target, get_json, open_or_reuse_tab, url_matches_platform_id,
};
use super::{BrowserBridge, BrowserStageReceipt, BrowserSubmitReceipt, CdpTarget};
use crate::creator_centers;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;
use url::Url;

impl BrowserBridge {
    #[allow(clippy::too_many_arguments)]
    pub fn stage_publish(
        &self,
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
        let _operation = self.operations.lock().map_err(|error| error.to_string())?;
        let link = creator_centers::list(conn, Some(platform_id))?
            .into_iter()
            .next()
            .ok_or_else(|| "没有该平台的创作者中心链接".to_string())?;
        let configured = Url::parse(&link.url).map_err(|error| error.to_string())?;
        let destination = Url::parse(publish_url).map_err(|error| error.to_string())?;
        if destination.scheme() != "https"
            || !url_matches_platform_id(platform_id, &configured, publish_url)
        {
            return Err("发布页不属于已配置平台官方 HTTPS 域名".to_string());
        }
        self.start_internal()?;
        let port = self
            .state
            .lock()
            .map_err(|error| error.to_string())?
            .devtools_port
            .ok_or_else(|| "Chrome DevTools 端口不可用".to_string())?;
        let target = open_or_reuse_tab(port, platform_id, &configured, publish_url)?;
        let page = wait_for_page_text(&target, platform_id, &link.platform_name)?;
        if page.page_status == "login_required" {
            return Err("平台需要登录，无法暂存发布内容".to_string());
        }

        let mut uploaded_cover = false;
        if !media_files.is_empty() || cover_file.is_some() {
            let mut inputs = query_file_inputs(&target)?;
            if inputs.is_empty() {
                click_upload_trigger(&target)?;
                thread::sleep(Duration::from_millis(900));
                inputs = query_file_inputs(&target)?;
            }
            if inputs.is_empty() {
                return Err("当前发布页未找到可用的文件上传控件；未执行任何提交".to_string());
            }
            if media_files.is_empty() {
                if let Some(cover) = cover_file {
                    set_file_input_files(&target, inputs[0], &[cover.to_path_buf()])?;
                    uploaded_cover = true;
                }
            } else {
                set_file_input_files(&target, inputs[0], media_files)?;
                if let Some(cover) = cover_file
                    && inputs.len() > 1
                {
                    set_file_input_files(&target, inputs[1], &[cover.to_path_buf()])?;
                    uploaded_cover = true;
                }
            }
        }
        thread::sleep(Duration::from_millis(700));
        let values = fill_publish_form(&target, title, body, tags)?;
        thread::sleep(Duration::from_millis(500));
        let snapshot = wait_for_page_text(&target, platform_id, &link.platform_name)?;
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        state.current_platform_id = Some(platform_id.to_string());
        state.current_target_id = Some(target.id);
        state.current_url = Some(snapshot.url.clone());
        state.current_page_status = Some(snapshot.page_status.clone());
        state.staged_content_id = Some(content_id.to_string());
        drop(state);
        Ok(BrowserStageReceipt {
            platform_id: platform_id.to_string(),
            platform_name: link.platform_name,
            content_id: content_id.to_string(),
            url: snapshot.url,
            page_status: snapshot.page_status,
            uploaded_media_count: media_files.len(),
            uploaded_cover,
            title_filled: values.0,
            body_filled: values.1,
            tags_filled: values.2,
            captured_at: chrono::Utc::now().to_rfc3339(),
            note: if cover_file.is_some() && !uploaded_cover {
                "媒体和文字已暂存；页面只提供单一文件控件，封面需人工设置。未点击保存或发布。"
                    .to_string()
            } else {
                "媒体和文字已暂存在隔离浏览器页面；未点击保存草稿或最终发布。".to_string()
            },
        })
    }

    pub fn submit_current_publish(
        &self,
        platform_id: &str,
        content_id: &str,
        mode: &str,
        button_label: &str,
    ) -> Result<BrowserSubmitReceipt, String> {
        let _operation = self.operations.lock().map_err(|error| error.to_string())?;
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        if state.child.as_mut().is_none_or(|child| {
            child
                .try_wait()
                .map(|status| status.is_some())
                .unwrap_or(true)
        }) {
            return Err("MCP 浏览器尚未启动".to_string());
        }
        if state.current_platform_id.as_deref() != Some(platform_id) {
            return Err("当前隔离浏览器页面不属于目标平台".to_string());
        }
        if state.staged_content_id.as_deref() != Some(content_id) {
            return Err("当前页面暂存的内容与请求不一致；请重新执行 media_stage".to_string());
        }
        if !matches!(mode, "draft" | "publish") {
            return Err("发布模式无效".to_string());
        }
        let port = state
            .devtools_port
            .ok_or_else(|| "Chrome DevTools 端口不可用".to_string())?;
        let target_id = state
            .current_target_id
            .clone()
            .ok_or_else(|| "当前标签页标识不可用".to_string())?;
        let current_platform = state
            .current_platform_id
            .clone()
            .ok_or_else(|| "当前没有暂存页面".to_string())?;
        drop(state);
        let conn = rusqlite::Connection::open(&self.database_path)
            .map_err(|error| format!("无法读取链接配置：{error}"))?;
        let link = creator_centers::list(&conn, Some(platform_id))?
            .into_iter()
            .next()
            .ok_or_else(|| "没有该平台的创作者中心链接".to_string())?;
        let configured = Url::parse(&link.url).map_err(|error| error.to_string())?;
        let targets = get_json(&format!("http://127.0.0.1:{port}/json/list"))?;
        let target = targets
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|value| serde_json::from_value::<CdpTarget>(value.clone()).ok())
            .find(|target| {
                target.target_type == "page"
                    && target.id == target_id
                    && url_matches_platform_id(platform_id, &configured, &target.url)
            })
            .ok_or_else(|| "未找到当前平台暂存页".to_string())?;
        ensure_local_debugger_target(&target, port)?;
        let snapshot = wait_for_page_text(&target, &current_platform, &link.platform_name)?;
        if snapshot.page_status == "login_required" {
            return Err("平台登录已失效，未点击任何提交按钮".to_string());
        }
        let clicked = click_exact_button(&target, button_label)?;
        thread::sleep(Duration::from_millis(800));
        let after = wait_for_page_text(&target, &current_platform, &link.platform_name)?;
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        state.current_url = Some(after.url.clone());
        state.current_page_status = Some(after.page_status.clone());
        state.staged_content_id = None;
        Ok(BrowserSubmitReceipt {
            platform_id: platform_id.to_string(),
            content_id: content_id.to_string(),
            mode: mode.to_string(),
            button_label: clicked.clone(),
            clicked: true,
            url: after.url,
            page_status: after.page_status,
            captured_at: chrono::Utc::now().to_rfc3339(),
            note:
                "已点击一个精确匹配且启用的按钮。结果仍需通过页面或作品列表复核；工具不会自动重试。"
                    .to_string(),
        })
    }
}
