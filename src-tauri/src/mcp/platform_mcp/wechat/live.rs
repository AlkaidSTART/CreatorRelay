use super::super::live::slug;
use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://mp.weixin.qq.com"],
    labels: &[
        ("阅读次数|阅读量", "reads"),
        ("阅读人数", "readers"),
        ("分享次数|分享量", "shares"),
        ("收藏次数", "favorites"),
        ("总用户数|关注人数", "followers"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let field = "articleSlug";
    let id = match (link.host, link.parts) {
        ("mp.weixin.qq.com", ["s", id]) if slug(id) => *id,
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
