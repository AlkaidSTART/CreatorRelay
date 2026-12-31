use super::forms::{
    click_exact_button, click_upload_trigger, fill_fields, query_file_inputs, set_file_input_files,
};
use super::snapshot::wait_for_page_text;
use super::tabs::{
    ensure_local_debugger_target, get_json, open_or_reuse_tab, url_matches_platform_id,
};
use super::{BrowserBridge, BrowserPageSnapshot, CdpTarget};
use crate::creator_centers;
use std::path::PathBuf;
use url::Url;

// Keep the operation lock across the entire workflow so another tool cannot switch tabs.
pub(crate) struct BrowserPage<'a> {
    bridge: &'a BrowserBridge,
    _operation: std::sync::MutexGuard<'a, ()>,
    target: CdpTarget,
    platform_id: String,
    pub(crate) platform_name: String,
}

impl BrowserBridge {
    pub(crate) fn open_form(
        &self,
        conn: &rusqlite::Connection,
        platform_id: &str,
        publish_url: &str,
    ) -> Result<BrowserPage<'_>, String> {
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
        self.state
            .lock()
            .map_err(|e| e.to_string())?
            .staged_content_id = None;
        let target = open_or_reuse_tab(port, platform_id, &configured, publish_url)?;
        self.present(&target.id)?;
        let page = wait_for_page_text(&target, platform_id, &link.platform_name)?;
        if page.page_status == "login_required" {
            return Err("平台需要登录，无法暂存发布内容".to_string());
        }

        Ok(BrowserPage {
            bridge: self,
            _operation,
            target,
            platform_id: platform_id.into(),
            platform_name: link.platform_name,
        })
    }
    pub(crate) fn staged_page(
        &self,
        platform_id: &str,
        content_id: &str,
    ) -> Result<BrowserPage<'_>, String> {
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

        Ok(BrowserPage {
            bridge: self,
            _operation,
            target,
            platform_id: current_platform,
            platform_name: link.platform_name,
        })
    }
}

impl BrowserPage<'_> {
    pub(crate) fn wait_for(&self, element: &str) -> Result<(), String> {
        super::actions::wait(&self.target, element).map(|_| ())
    }
    pub(crate) fn file_inputs(&self) -> Result<Vec<u64>, String> {
        query_file_inputs(&self.target)
    }
    pub(crate) fn open_upload(&self) -> Result<(), String> {
        click_upload_trigger(&self.target)
    }
    pub(crate) fn upload(&self, input: usize, files: &[PathBuf]) -> Result<(), String> {
        set_file_input_files(&self.target, input, files)
    }
    pub(crate) fn fill<const N: usize>(
        &self,
        fields: &[super::Field<'_>; N],
    ) -> Result<[bool; N], String> {
        fill_fields(&self.target, fields)
    }
    pub(crate) fn click_exact(&self, label: &str) -> Result<String, String> {
        self.bridge
            .state
            .lock()
            .map_err(|e| e.to_string())?
            .staged_content_id = None;
        click_exact_button(&self.target, label)
    }
    pub(crate) fn capture(&self, staged: Option<&str>) -> Result<BrowserPageSnapshot, String> {
        self.bridge.present(&self.target.id)?;
        let snapshot = wait_for_page_text(&self.target, &self.platform_id, &self.platform_name)?;
        let mut state = self.bridge.state.lock().map_err(|e| e.to_string())?;
        state.current_platform_id = Some(self.platform_id.clone());
        state.current_target_id = Some(self.target.id.clone());
        state.current_url = Some(snapshot.url.clone());
        state.current_page_status = Some(snapshot.page_status.clone());
        state.staged_content_id = staged.map(str::to_owned);
        Ok(snapshot)
    }
}
