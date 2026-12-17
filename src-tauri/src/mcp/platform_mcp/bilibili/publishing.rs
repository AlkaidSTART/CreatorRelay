use super::super::PlatformMcpProfile;
use crate::content;
pub(super) fn stage_url(
    profile: &PlatformMcpProfile,
    kind: content::ContentKind,
) -> Result<&str, String> {
    match kind {
        content::ContentKind::Article | content::ContentKind::ImageArticle => {
            return Ok("https://member.bilibili.com/platform/upload/text/edit");
        }
        content::ContentKind::ImageText => return Err("B 站动态图文仅支持人工交接".into()),
        _ => {}
    }
    Ok(&profile.handoff.publish_url)
}

#[test]
fn bilibili_stage_routes_and_draft_guard() {
    use super::super::execute::{stage_url, validate_draft_button};
    use content::ContentKind::*;
    use serde_json::json;
    let profile = super::profile::profile();
    assert!(
        stage_url(&profile, Video)
            .unwrap()
            .ends_with("/video/frame")
    );
    for kind in [Article, ImageArticle] {
        assert!(stage_url(&profile, kind).unwrap().ends_with("/text/edit"));
    }
    assert!(stage_url(&profile, ImageText).is_err());
    assert!(
        validate_draft_button(&profile, &json!({"mode":"draft","buttonLabel":"立即投稿"})).is_err()
    );
    assert!(
        validate_draft_button(&profile, &json!({"mode":"draft","buttonLabel":"存草稿"})).is_ok()
    );
}
