use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://creator.xiaohongshu.com"],
    labels: &[
        ("观看量|观看数", "views"),
        ("曝光量|曝光数", "impressions"),
        ("点赞数|点赞", "likes"),
        ("收藏数|收藏", "favorites"),
        ("分享数|分享", "shares"),
        ("评论数|评论", "comments"),
        ("粉丝数", "followers"),
    ],
    overview_path: None,
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let field = link.native_field;
    let id = match (link.host, link.parts) {
        ("www.xiaohongshu.com", ["explore", id] | ["discovery", "item", id])
            if id.len() == 24 && id.bytes().all(|b| b.is_ascii_hexdigit()) =>
        {
            *id
        }
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
