use super::super::live::{Rules, WorkLink};
use super::super::live::{digits, slug};

pub(super) const RULES: Rules = Rules {
    origins: &[
        "https://weibo.com",
        "https://www.weibo.com",
        "https://data.weibo.com",
    ],
    labels: &[
        ("阅读量", "reads"),
        ("转发量|转发", "reposts"),
        ("评论量|评论", "comments"),
        ("点赞量|点赞", "likes"),
        ("粉丝数", "followers"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let mut field = link.native_field;
    let id = match (link.host, link.parts) {
        ("weibo.com" | "www.weibo.com", [user, id]) if digits(user) && slug(id) => {
            field = "shortCode";
            *id
        }
        ("m.weibo.cn", ["detail", id]) if digits(id) => *id,
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
