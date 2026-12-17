use super::super::live::digits;
use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://creator.douyin.com"],
    labels: &[
        ("播放量|播放数", "views"),
        ("点赞量|点赞数|点赞", "likes"),
        ("分享量|分享数|分享", "shares"),
        ("评论量|评论数|评论", "comments"),
        ("粉丝数|粉丝总数", "followers"),
        ("收藏量|收藏数", "favorites"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let field = link.native_field;
    let id = match (link.host, link.parts) {
        ("www.douyin.com" | "douyin.com", ["video" | "note", id]) if digits(id) => *id,
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
