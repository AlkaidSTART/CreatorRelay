use super::super::live::digits;
use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://www.zhihu.com"],
    labels: &[
        ("阅读量|阅读数", "reads"),
        ("赞同数|赞同", "upvotes"),
        ("评论数|评论", "comments"),
        ("感谢数|感谢", "thanks"),
        ("收藏数|收藏", "favorites"),
        ("关注者", "followers"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let mut field = link.native_field;
    let id = match (link.host, link.parts) {
        ("zhuanlan.zhihu.com", ["p", id]) if digits(id) => *id,
        ("www.zhihu.com", ["question", q, "answer", id]) if digits(q) && digits(id) => {
            field = "answerId";
            *id
        }
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
