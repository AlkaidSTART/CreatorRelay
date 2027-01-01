use super::snapshot::wait_for_page_text;
use super::tabs::{
    ensure_local_debugger_target, get_json, open_or_reuse_tab, url_matches_platform_id,
};
use super::{BrowserBridge, BrowserPageSnapshot, CdpTarget};
use crate::creator_centers;
use url::Url;

impl BrowserBridge {
    fn existing_tab(&self, platform: &str, allowed: &Url) -> Result<Option<CdpTarget>, String> {
        Ok(self
            .display_tabs()?
            .into_iter()
            .find(|tab| url_matches_platform_id(platform, allowed, &tab.url)))
    }

    #[cfg(target_os = "macos")]
    pub(super) fn restore_account(
        &self,
        conn: &rusqlite::Connection,
        platform: &str,
    ) -> Result<(), String> {
        let _operation = self.operations.lock().map_err(|e| e.to_string())?;
        // A user-initiated open may have won the race with background recovery.
        if self.status()?.devtools_ready || !self.connect_internal(false)?.devtools_ready {
            return Ok(());
        }
        let link = creator_centers::list(conn, Some(platform))?
            .into_iter()
            .next()
            .ok_or("平台配置不可用")?;
        let allowed = Url::parse(&link.url).map_err(|e| e.to_string())?;
        if let Some(tab) = self.existing_tab(platform, &allowed)? {
            let mut state = self.state.lock().map_err(|e| e.to_string())?;
            state.current_platform_id = Some(platform.into());
            state.current_target_id = Some(tab.id.clone());
            state.current_url = Some(tab.url);
            // Restored tabs share the lowest priority, even if recovery completes late.
            state.presentation = Some((super::viewport::RESTORED, tab.id));
        }
        Ok(())
    }

    pub fn open_creator_center(
        &self,
        conn: &rusqlite::Connection,
        platform_id: &str,
    ) -> Result<BrowserPageSnapshot, String> {
        let link = creator_centers::list(conn, Some(platform_id))?
            .into_iter()
            .next()
            .ok_or_else(|| "没有该平台的创作者中心链接".to_string())?;
        let allowed = Url::parse(&link.url).map_err(|error| error.to_string())?;
        if allowed.scheme() != "https" || allowed.host_str().is_none() {
            return Err("仅允许访问已配置的 HTTPS 创作者中心地址".to_string());
        }
        let _operation = self.operations.lock().map_err(|e| e.to_string())?;
        self.state
            .lock()
            .map_err(|e| e.to_string())?
            .staged_content_id = None;
        let _ = self.start_internal()?;
        let port = self
            .state
            .lock()
            .map_err(|error| error.to_string())?
            .devtools_port
            .ok_or_else(|| "Chrome DevTools 端口不可用".to_string())?;
        #[cfg(target_os = "macos")]
        let recovered = matches!(
            self.state.lock().map_err(|e| e.to_string())?.child,
            Some(super::reconnect::Process::Recovered { .. })
        );
        #[cfg(not(target_os = "macos"))]
        let recovered = false;
        let target = if recovered {
            match self.existing_tab(platform_id, &allowed)? {
                Some(tab) => tab,
                None => super::tabs::new_tab(port, &link.url)?,
            }
        } else {
            open_or_reuse_tab(port, platform_id, &allowed, &link.url)?
        };
        self.present(&target.id)?;
        let target_id = target.id.clone();
        let mut page = wait_for_page_text(&target, platform_id, &link.platform_name)?;
        page.platform_id = platform_id.to_string();
        page.platform_name = link.platform_name.clone();
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        state.current_platform_id = Some(platform_id.to_string());
        state.current_target_id = Some(target_id);
        state.current_url = Some(page.url.clone());
        state.current_page_status = Some(page.page_status.clone());
        Ok(page)
    }

    pub fn read_current_page(&self, platform_id: &str) -> Result<BrowserPageSnapshot, String> {
        self.with_current(platform_id, |page, name| {
            let snapshot = wait_for_page_text(page, platform_id, name)?;
            let mut state = self.state.lock().map_err(|e| e.to_string())?;
            state.current_url = Some(snapshot.url.clone());
            state.current_page_status = Some(snapshot.page_status.clone());
            Ok(snapshot)
        })
    }
    pub(super) fn with_current<T>(
        &self,
        platform_id: &str,
        action: impl FnOnce(&CdpTarget, &str) -> Result<T, String>,
    ) -> Result<T, String> {
        let _operation = self.operations.lock().map_err(|error| error.to_string())?;
        let mut state = self.state.lock().map_err(|error| error.to_string())?;
        let exited = match state.child.as_mut() {
            Some(child) => child
                .try_wait()
                .map_err(|error| error.to_string())?
                .is_some(),
            None => true,
        };
        if exited {
            state.child = None;
            state.lease = None;
            state.devtools_port = None;
            return Err("MCP 浏览器尚未启动".to_string());
        }
        let port = state
            .devtools_port
            .ok_or_else(|| "Chrome DevTools 端口不可用".to_string())?;
        let target_id = state
            .current_target_id
            .clone()
            .ok_or_else(|| "当前标签页标识不可用".to_string())?;
        let platform = state
            .current_platform_id
            .clone()
            .ok_or_else(|| "当前没有通过 MCP 打开的创作者中心页面".to_string())?;
        if platform != platform_id {
            return Err("读取的平台与当前已授权访问页面不匹配".to_string());
        }
        drop(state);
        let conn = rusqlite::Connection::open(&self.database_path)
            .map_err(|error| format!("无法读取链接配置：{error}"))?;
        let link = creator_centers::list(&conn, Some(platform_id))?
            .into_iter()
            .next()
            .ok_or_else(|| "没有该平台的创作者中心链接".to_string())?;
        let targets = get_json(&format!("http://127.0.0.1:{port}/json/list"))?;
        let page: CdpTarget = targets
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|value| serde_json::from_value(value.clone()).ok())
            .find_map(|value| {
                let target: CdpTarget = serde_json::from_value(value).ok()?;
                let configured = Url::parse(&link.url).ok()?;
                if target.target_type == "page"
                    && target.id == target_id
                    && url_matches_platform_id(platform_id, &configured, &target.url)
                {
                    Some(target)
                } else {
                    None
                }
            })
            .ok_or_else(|| "未找到该平台的当前标签页".to_string())?;
        ensure_local_debugger_target(&page, port)?;
        action(&page, &link.platform_name)
    }
}
