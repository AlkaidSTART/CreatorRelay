use super::super::live::digits;
use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://juejin.cn"],
    labels: &[
        ("阅读量|阅读数", "reads"),
        ("点赞数|点赞量|点赞", "likes"),
        ("评论数|评论", "comments"),
        ("收藏数|收藏", "favorites"),
        ("粉丝数|关注者", "followers"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let field = link.native_field;
    let id = match (link.host, link.parts) {
        ("juejin.cn", ["post", id]) if digits(id) => *id,
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
