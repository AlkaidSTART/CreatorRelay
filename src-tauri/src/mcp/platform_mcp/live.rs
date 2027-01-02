//! Read-only extraction from the authorized tab. Never persist page-derived identities.
use super::*;
use crate::browser_bridge::BrowserPageSnapshot;
use url::Url;

pub(super) struct Rules {
    pub origins: &'static [&'static str],
    pub labels: &'static [(&'static str, &'static str)],
    pub overview_path: Option<&'static str>,
    pub parse_work: fn(WorkLink<'_>) -> Option<(String, Value)>,
}

pub(super) struct WorkLink<'a> {
    pub native_field: &'a str,
    pub host: &'a str,
    pub path: &'a str,
    pub parts: &'a [&'a str],
    pub title: &'a str,
    pub video_id: Option<&'a str>,
}
impl WorkLink<'_> {
    pub fn item(&self, field: &str, id: &str, url: String) -> (String, Value) {
        (
            format!("{field}:{id}"),
            json!({(field):id,"title":self.title,"url":url}),
        )
    }
}

fn check_origin(id: &str, origin: &str) -> Result<(), String> {
    if !platform(id)?.live.origins.contains(&origin) {
        return Err("请登录并打开对应平台的创作中心".into());
    }
    Ok(())
}

fn count(raw: &str) -> Option<u64> {
    let mut chunks = raw.split(',');
    let first = chunks.next()?;
    if first.is_empty()
        || !first.bytes().all(|b| b.is_ascii_digit())
        || (raw.contains(',') && first.len() > 3)
        || !chunks.all(|s| s.len() == 3 && s.bytes().all(|b| b.is_ascii_digit()))
    {
        return None;
    }
    raw.replace(',', "").parse().ok()
}

fn metrics(id: &str, text: &str) -> Result<Value, String> {
    let tokens: Vec<_> = text
        .split(|c: char| c.is_whitespace() || c == '：' || c == ':')
        .filter(|s| !s.is_empty())
        .collect();
    let mut data = json!({});
    for &(aliases, key) in platform(id)?.live.labels {
        let mut values = tokens
            .windows(2)
            .filter(|w| aliases.split('|').any(|alias| alias == w[0]))
            .filter_map(|w| count(w[1]));
        let first = values.next();
        data[key] = if values.next().is_none() {
            json!(first)
        } else {
            Value::Null
        };
    }
    if data.as_object().unwrap().values().all(Value::is_null) {
        return Err("未识别到明确的统计指标，请核对页面布局".into());
    }
    Ok(data)
}

pub(super) fn overview(
    profile: &PlatformMcpProfile,
    page: BrowserPageSnapshot,
) -> Result<Value, String> {
    let url = Url::parse(&page.url).map_err(|e| e.to_string())?;
    let id = profile.platform_id.as_str();
    check_origin(id, &url.origin().ascii_serialization())?;
    if page.platform_id != id
        || page.page_status != "page_visible"
        || (platform(id)?
            .live
            .overview_path
            .is_some_and(|expected| url.path().trim_end_matches('/') != expected))
    {
        return Err("请先在隔离浏览器登录并打开创作中心概览页".into());
    }
    Ok(
        json!({"platformId":id,"source":"visibleText","capturedAt":page.captured_at,"metrics":metrics(id,&page.text)?}),
    )
}

pub(super) fn digits(s: &str) -> bool {
    !s.is_empty() && s.len() <= 32 && s.bytes().all(|b| b.is_ascii_digit())
}
pub(super) fn slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}

pub(super) fn work(profile: &PlatformMcpProfile, link: &Value) -> Option<(String, Value)> {
    let title = link["title"].as_str()?.trim();
    let url = Url::parse(link["url"].as_str()?).ok()?;
    if title.is_empty()
        || url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return None;
    }
    let host = url.host_str()?;
    let path = url.path().trim_end_matches('/');
    let parts: Vec<_> = path.strip_prefix('/')?.split('/').collect();
    (platform(&profile.platform_id).ok()?.live.parse_work)(WorkLink {
        native_field: &profile.native_work_id_field,
        host,
        path,
        parts: &parts,
        title,
        video_id: link["videoId"].as_str(),
    })
}

pub(super) fn works(profile: &PlatformMcpProfile, page: Value) -> Result<Value, String> {
    check_origin(
        &profile.platform_id,
        page["origin"].as_str().unwrap_or_default(),
    )?;
    let links = page["links"].as_array().ok_or("无法读取页面链接")?;
    let mut seen = std::collections::HashSet::new();
    let items: Vec<_> = links
        .iter()
        .filter_map(|link| work(profile, link))
        .filter(|(key, _)| seen.insert(key.clone()))
        .map(|(_, item)| item)
        .take(50)
        .collect();
    Ok(
        json!({"platformId":profile.platform_id,"source":"visibleLinks","items":items,"complete":false}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_platforms_extract_only_scoped_metrics_and_links() {
        let cases = [
            (
                "bilibili",
                "member.bilibili.com",
                "播放量",
                "views",
                "www.bilibili.com/video/BV1234567890",
                "bvid",
            ),
            (
                "csdn",
                "mp.csdn.net",
                "阅读数",
                "reads",
                "blog.csdn.net/author/article/details/123",
                "articleId",
            ),
            (
                "douyin",
                "creator.douyin.com",
                "播放量",
                "views",
                "www.douyin.com/video/123",
                "itemId",
            ),
            (
                "juejin",
                "juejin.cn",
                "阅读量",
                "reads",
                "juejin.cn/post/123",
                "articleId",
            ),
            (
                "kuaishou",
                "cp.kuaishou.com",
                "播放数",
                "views",
                "www.kuaishou.com/short-video/abcd",
                "photoId",
            ),
            (
                "wechat",
                "mp.weixin.qq.com",
                "阅读人数",
                "readers",
                "mp.weixin.qq.com/s/sample_1",
                "articleSlug",
            ),
            (
                "weibo",
                "weibo.com",
                "转发量",
                "reposts",
                "weibo.com/123/abc",
                "shortCode",
            ),
            (
                "xiaohongshu",
                "creator.xiaohongshu.com",
                "曝光量",
                "impressions",
                "www.xiaohongshu.com/explore/0123456789abcdef01234567",
                "noteId",
            ),
            (
                "youtube",
                "studio.youtube.com",
                "Views",
                "views",
                "www.youtube.com/watch",
                "videoId",
            ),
            (
                "zhihu",
                "www.zhihu.com",
                "赞同",
                "upvotes",
                "zhuanlan.zhihu.com/p/123",
                "articleId",
            ),
        ];
        assert_eq!(cases.len(), platform_mcp_catalog().len());
        for (id, host, label, key, path, field) in cases {
            let profile = platform_mcp_profile(id).unwrap();
            let origin = format!("https://{host}");
            let snapshot = BrowserPageSnapshot {
                platform_id: id.into(),
                platform_name: id.into(),
                url: format!("{origin}/platform/home"),
                title: String::new(),
                text: format!("{label}：1,234"),
                page_status: "page_visible".into(),
                captured_at: String::new(),
                note: String::new(),
            };
            assert_eq!(
                overview(&profile, snapshot.clone()).unwrap()["metrics"][key],
                1234,
                "{id}"
            );
            assert!(
                overview(
                    &profile,
                    BrowserPageSnapshot {
                        page_status: "login_required".into(),
                        ..snapshot
                    }
                )
                .is_err()
            );
            let link = json!({"url":format!("https://{path}?token=private"),"videoId":"a1234567890","title":"test"});
            let mut page = json!({"origin":origin,"links":[link,link,{"url":format!("https://bad.example/{path}"),"title":"bad"}]});
            for other in platform_mcp_catalog()
                .iter()
                .filter(|p| p.platform_id != id)
            {
                assert!(
                    works(other, page.clone()).is_err(),
                    "{} accepted {id} origin",
                    other.platform_id
                );
                assert!(
                    work(other, &link).is_none(),
                    "{} parsed {id} link",
                    other.platform_id
                );
            }
            let result = works(&profile, page.clone()).unwrap();
            assert_eq!(result["items"].as_array().unwrap().len(), 1, "{id}");
            assert!(result["items"][0][field].is_string(), "{id}");
            assert!(!result.to_string().contains("private"));
            page["origin"] = json!(format!("{origin}.example.org"));
            assert!(works(&profile, page).is_err());
        }
    }
    #[test]
    fn ambiguous_or_missing_values_stay_unknown() {
        let values = metrics(
            "bilibili",
            "播放量 1,234 评论：0 弹幕 1 点赞 5 点赞 2 分享 1万",
        )
        .unwrap();
        assert_eq!(values["comments"], 0);
        assert!(
            values["likes"].is_null() && values["shares"].is_null() && values["coins"].is_null()
        );
        assert!(metrics("youtube", "Views 1,2").is_err());
        assert!(metrics("douyin", "加载中").is_err());
    }
}
