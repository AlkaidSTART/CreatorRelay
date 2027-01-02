use super::super::live::{Rules, WorkLink};

pub(super) const RULES: Rules = Rules {
    origins: &["https://member.bilibili.com"],
    labels: &[
        ("播放量", "views"),
        ("评论", "comments"),
        ("弹幕", "danmaku"),
        ("点赞", "likes"),
        ("分享", "shares"),
        ("收藏", "favorites"),
        ("投币", "coins"),
        ("粉丝总数", "followers"),
    ],
    overview_path: Some("/platform/home"),
    parse_work,
};

fn parse_work(link: WorkLink<'_>) -> Option<(String, serde_json::Value)> {
    let field = link.native_field;
    let id = match (link.host, link.parts) {
        ("www.bilibili.com", ["video", id])
            if id.len() == 12
                && id.starts_with("BV")
                && id.bytes().all(|b| b.is_ascii_alphanumeric()) =>
        {
            *id
        }
        ("www.bilibili.com", ["read", id])
            if id
                .strip_prefix("cv")
                .is_some_and(super::super::live::digits) =>
        {
            return Some(link.item(
                "articleId",
                id,
                format!("https://{}{}", link.host, link.path),
            ));
        }
        _ => return None,
    };
    Some(link.item(field, id, format!("https://{}{}", link.host, link.path)))
}
