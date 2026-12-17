//! Read-only extraction from the authorized tab. Never persist page-derived identities.
use super::*;
use crate::browser_bridge::BrowserPageSnapshot;
use url::Url;

fn check_origin(id: &str, origin: &str) -> Result<(), String> {
    let allowed: &[&str] = match id {
        "bilibili" => &["https://member.bilibili.com"],
        "douyin" => &["https://creator.douyin.com"],
        "xiaohongshu" => &["https://creator.xiaohongshu.com"],
        "kuaishou" => &["https://cp.kuaishou.com"],
        "wechat" => &["https://mp.weixin.qq.com"],
        "weibo" => &[
            "https://weibo.com",
            "https://www.weibo.com",
            "https://data.weibo.com",
        ],
        "youtube" => &["https://studio.youtube.com"],
        "zhihu" => &["https://www.zhihu.com"],
        "juejin" => &["https://juejin.cn"],
        "csdn" => &["https://mp.csdn.net"],
        _ => &[],
    };
    if !allowed.contains(&origin) {
        return Err("请登录并打开对应平台的创作中心".into());
    }
    Ok(())
}

fn labels(id: &str) -> &'static [(&'static str, &'static str)] {
    match id {
        "bilibili" => &[
            ("播放量", "views"),
            ("评论", "comments"),
            ("弹幕", "danmaku"),
            ("点赞", "likes"),
            ("分享", "shares"),
            ("收藏", "favorites"),
            ("投币", "coins"),
            ("粉丝总数", "followers"),
        ],
        "douyin" | "kuaishou" => &[
            ("播放量|播放数", "views"),
            ("点赞量|点赞数|点赞", "likes"),
            ("分享量|分享数|分享", "shares"),
            ("评论量|评论数|评论", "comments"),
            ("粉丝数|粉丝总数", "followers"),
            ("收藏量|收藏数", "favorites"),
        ],
        "xiaohongshu" => &[
            ("观看量|观看数", "views"),
            ("曝光量|曝光数", "impressions"),
            ("点赞数|点赞", "likes"),
            ("收藏数|收藏", "favorites"),
            ("分享数|分享", "shares"),
            ("评论数|评论", "comments"),
            ("粉丝数", "followers"),
        ],
        "youtube" => &[
            ("观看次数|Views", "views"),
            ("订阅人数|订阅者|Subscribers", "subscribers"),
            ("顶|点赞数|Likes", "likes"),
            ("评论|Comments", "comments"),
        ],
        "wechat" => &[
            ("阅读次数|阅读量", "reads"),
            ("阅读人数", "readers"),
            ("分享次数|分享量", "shares"),
            ("收藏次数", "favorites"),
            ("总用户数|关注人数", "followers"),
        ],
        "weibo" => &[
            ("阅读量", "reads"),
            ("转发量|转发", "reposts"),
            ("评论量|评论", "comments"),
            ("点赞量|点赞", "likes"),
            ("粉丝数", "followers"),
        ],
        "zhihu" => &[
            ("阅读量|阅读数", "reads"),
            ("赞同数|赞同", "upvotes"),
            ("评论数|评论", "comments"),
            ("感谢数|感谢", "thanks"),
            ("收藏数|收藏", "favorites"),
            ("关注者", "followers"),
        ],
        "juejin" | "csdn" => &[
            ("阅读量|阅读数", "reads"),
            ("点赞数|点赞量|点赞", "likes"),
            ("评论数|评论", "comments"),
            ("收藏数|收藏", "favorites"),
            ("粉丝数|关注者", "followers"),
        ],
        _ => &[],
    }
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
    for &(aliases, key) in labels(id) {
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
        || (id == "bilibili" && url.path().trim_end_matches('/') != "/platform/home")
    {
        return Err("请先在隔离浏览器登录并打开创作中心概览页".into());
    }
    Ok(
        json!({"platformId":id,"source":"visibleText","capturedAt":page.captured_at,"metrics":metrics(id,&page.text)?}),
    )
}

fn digits(s: &str) -> bool {
    !s.is_empty() && s.len() <= 32 && s.bytes().all(|b| b.is_ascii_digit())
}
fn slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}

fn work(profile: &PlatformMcpProfile, link: &Value) -> Option<(String, Value)> {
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
    let mut field = profile.native_work_id_field.as_str();
    let id = match (profile.platform_id.as_str(), host, parts.as_slice()) {
        ("bilibili", "www.bilibili.com", ["video", id])
            if id.len() == 12
                && id.starts_with("BV")
                && id.bytes().all(|b| b.is_ascii_alphanumeric()) =>
        {
            *id
        }
        ("douyin", "www.douyin.com" | "douyin.com", ["video" | "note", id]) if digits(id) => *id,
        ("kuaishou", "www.kuaishou.com" | "kuaishou.com", ["short-video", id]) if slug(id) => *id,
        ("xiaohongshu", "www.xiaohongshu.com", ["explore", id] | ["discovery", "item", id])
            if id.len() == 24 && id.bytes().all(|b| b.is_ascii_hexdigit()) =>
        {
            *id
        }
        ("juejin", "juejin.cn", ["post", id]) if digits(id) => *id,
        ("csdn", "blog.csdn.net", [user, "article", "details", id]) if slug(user) && digits(id) => {
            *id
        }
        ("zhihu", "zhuanlan.zhihu.com", ["p", id]) if digits(id) => *id,
        ("zhihu", "www.zhihu.com", ["question", q, "answer", id]) if digits(q) && digits(id) => {
            field = "answerId";
            *id
        }
        ("weibo", "weibo.com" | "www.weibo.com", [user, id]) if digits(user) && slug(id) => {
            field = "shortCode";
            *id
        }
        ("weibo", "m.weibo.cn", ["detail", id]) if digits(id) => *id,
        ("wechat", "mp.weixin.qq.com", ["s", id]) if slug(id) => {
            field = "articleSlug";
            *id
        }
        ("youtube", "www.youtube.com" | "youtube.com", ["watch"]) => link["videoId"].as_str()?,
        ("youtube", "www.youtube.com", ["shorts" | "live", id])
        | ("youtube", "youtu.be", [id])
        | ("youtube", "studio.youtube.com", ["video", id, "edit"]) => *id,
        _ => return None,
    };
    let public_url = if profile.platform_id == "youtube" {
        if id.len() != 11 || !slug(id) {
            return None;
        }
        format!("https://www.youtube.com/watch?v={id}")
    } else {
        format!("https://{host}{path}")
    };
    Some((
        format!("{field}:{id}"),
        json!({(field):id,"title":title,"url":public_url}),
    ))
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
