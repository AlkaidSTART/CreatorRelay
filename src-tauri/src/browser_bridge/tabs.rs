use super::cdp::cdp_command;
use super::{CdpTarget, MAX_DEBUGGER_JSON};
use serde_json::Value;
use std::io::Read;
use url::Url;

pub(super) fn get_json(url: &str) -> Result<Value, String> {
    let response = ureq::get(url)
        .call()
        .map_err(|error| format!("读取 Chrome DevTools 失败：{error}"))?;
    let mut bytes = Vec::new();
    response
        .into_body()
        .into_reader()
        .take(MAX_DEBUGGER_JSON as u64)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("读取 Chrome DevTools 响应失败：{error}"))?;
    serde_json::from_slice(&bytes)
        .map_err(|error| format!("Chrome DevTools 返回无效 JSON：{error}"))
}

#[cfg(test)]
pub(super) fn url_matches_platform(configured: &Url, candidate: &str) -> bool {
    Url::parse(candidate)
        .is_ok_and(|url| url.scheme() == "https" && url.host_str() == configured.host_str())
}

pub(super) fn url_matches_platform_id(
    platform_id: &str,
    configured: &Url,
    candidate: &str,
) -> bool {
    let Ok(url) = Url::parse(candidate) else {
        return false;
    };
    if url.scheme() != "https" {
        return false;
    }
    let Some(host) = url.host_str() else {
        return false;
    };
    if host == configured.host_str().unwrap_or_default() {
        return true;
    }
    let official_domains: &[&str] = match platform_id {
        "weibo" => &["weibo.com"],
        "youtube" => &["studio.youtube.com"],
        "douyin" => &["douyin.com", "iesdouyin.com"],
        "xiaohongshu" => &["xiaohongshu.com", "xiaohongshu.net"],
        "zhihu" => &["zhihu.com"],
        "wechat" => &["weixin.qq.com"],
        "kuaishou" => &["kuaishou.com"],
        "bilibili" => &["bilibili.com"],
        "juejin" => &["juejin.cn"],
        "csdn" => &["csdn.net"],
        _ => &[],
    };
    official_domains.iter().any(|domain| {
        host == *domain
            || host
                .strip_suffix(domain)
                .is_some_and(|prefix| prefix.ends_with('.'))
    })
}

pub(super) fn open_or_reuse_tab(
    port: u16,
    platform_id: &str,
    configured: &Url,
    destination: &str,
) -> Result<CdpTarget, String> {
    let targets = get_json(&format!("http://127.0.0.1:{port}/json/list"))?;
    let reusable = targets
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|value| serde_json::from_value::<CdpTarget>(value.clone()).ok())
        .filter(|target| ensure_local_debugger_target(target, port).is_ok())
        .find(|target| {
            target.target_type == "page"
                && (target.url.starts_with("about:")
                    || url_matches_platform_id(platform_id, configured, &target.url))
        });
    if let Some(target) = reusable {
        ensure_local_debugger_target(&target, port)?;
        cdp_command(&target.websocket_url, "Page.enable", serde_json::json!({}))?;
        cdp_command(
            &target.websocket_url,
            "Page.navigate",
            serde_json::json!({"url":destination}),
        )?;
        return Ok(CdpTarget {
            url: destination.to_string(),
            ..target
        });
    }
    let url = format!(
        "http://127.0.0.1:{port}/json/new?{}",
        percent_encode(destination)
    );
    let response = ureq::put(&url)
        .send_empty()
        .map_err(|error| format!("无法创建平台标签页：{error}"))?;
    let mut bytes = Vec::new();
    response
        .into_body()
        .into_reader()
        .take(MAX_DEBUGGER_JSON as u64)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    let mut target: CdpTarget =
        serde_json::from_slice(&bytes).map_err(|error| format!("无法解析新标签页信息：{error}"))?;
    ensure_local_debugger_target(&target, port)?;
    cdp_command(&target.websocket_url, "Page.enable", serde_json::json!({}))?;
    cdp_command(
        &target.websocket_url,
        "Page.navigate",
        serde_json::json!({"url":destination}),
    )?;
    target.url = destination.to_string();
    Ok(target)
}

pub(super) fn ensure_local_debugger_target(
    target: &CdpTarget,
    expected_port: u16,
) -> Result<(), String> {
    let websocket = Url::parse(&target.websocket_url)
        .map_err(|error| format!("Chrome target 的 DevTools WebSocket 地址无效：{error}"))?;
    if websocket.scheme() != "ws"
        || websocket.host_str() != Some("127.0.0.1")
        || websocket.port() != Some(expected_port)
    {
        return Err("拒绝连接不属于 CreatorRelay 隔离 Chrome 的 DevTools WebSocket".to_string());
    }
    Ok(())
}

fn percent_encode(value: &str) -> String {
    value
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || b"-_.~".contains(&byte) {
                (byte as char).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}
