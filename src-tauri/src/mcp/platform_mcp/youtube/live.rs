use super::super::live::slug;
use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://studio.youtube.com"],
    labels: &[
        ("观看次数|Views", "views"),
        ("订阅人数|订阅者|Subscribers", "subscribers"),
        ("顶|点赞数|Likes", "likes"),
        ("评论|Comments", "comments"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let field = link.native_field;
    let id = match (link.host, link.parts) {
        ("www.youtube.com" | "youtube.com", ["watch"]) => link.video_id?,
        ("www.youtube.com", ["shorts" | "live", id])
        | ("youtu.be", [id])
        | ("studio.youtube.com", ["video", id, "edit"]) => *id,
        _ => return None,
    };
    if id.len() != 11 || !slug(id) {
        return None;
    }
    Some(link.item(field, id, format!("https://www.youtube.com/watch?v={id}")))
}
