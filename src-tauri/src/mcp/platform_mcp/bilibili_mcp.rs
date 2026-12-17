use super::*;

pub(super) fn profile() -> PlatformMcpProfile {
    PlatformMcpProfile {
        server_name: "bilibili_mcp".to_string(),
        platform_id: "bilibili".to_string(),
        platform_name: "Bilibili".to_string(),
        description: "Bilibili 工具面：账号身份使用公开 nav 接口，稿件上传/专栏仍以创作者中心人工流程为主；作品统计使用 bvid/aid 和 stat 字段。".to_string(),
        transport: "core_bridge".to_string(),
        auth_mode: "browser_cookie_verified_nav".to_string(),
        admission_status: "evaluation_only".to_string(),
        auto_publish_allowed: false,
        publish_dispatch: "manual_only".to_string(),
        native_work_id_field: "bvid".to_string(),
        interfaces: vec![
            interface(
                "identity_nav",
                "read",
                "official_http",
                Some("GET"),
                Some("https://api.bilibili.com/x/web-interface/nav"),
                "浏览器 Cookie",
                "verified",
                "https://www.bilibili.com/",
                "CreatorRelay M3 已用于身份校验；返回 mid、uname 和 isLogin。",
            ),
            interface(
                "archive_stat",
                "read",
                "official_http",
                Some("GET"),
                Some("https://api.bilibili.com/x/web-interface/archive/stat?bvid={bvid}"),
                "公开读取或登录 Cookie",
                "documented_unverified",
                "https://www.bilibili.com/",
                "返回 aid、bvid、view、danmaku、reply、favorite、coin、share、like 等统计字段。",
            ),
            interface(
                "video_upload_page",
                "write",
                "manual_web",
                None,
                Some("https://member.bilibili.com/platform/upload/video/frame"),
                "人工登录会话",
                "manual_web",
                "https://member.bilibili.com/platform/home",
                "视频上传、封面、分区、标签和定时发布由用户人工完成。",
            ),
            interface(
                "article_editor",
                "write",
                "manual_web",
                None,
                Some("https://member.bilibili.com/platform/upload/text/edit"),
                "人工登录会话",
                "manual_web",
                "https://member.bilibili.com/platform/home",
                "专栏文章编辑器；正文、封面与分区由人工提交。",
            ),
        ],
        tools: vec![
            PlatformToolSpec{
              name:"bilibili_visible_works".into(), title:"回读 B 站页面视频链接".into(),
              description:"从当前创作中心页面提取带标题的可见视频链接和 BV 号，最多 50 条。不能据此推断投稿成功或作品归属。".into(),
              kind:PlatformToolKind::VisibleWorks, permission:ToolPermission::ExternalAction,
              input_schema:object_schema(json!({}),vec![]),
            },
            PlatformToolSpec{
              name:"bilibili_creator_overview".into(), title:"读取 B 站创作中心概览".into(),
              description:"从隔离浏览器已登录的创作中心首页提取可见指标，缺失值保留为空，不写入本地同步数据。".into(),
              kind:PlatformToolKind::CreatorOverview, permission:ToolPermission::ExternalAction,
              input_schema:object_schema(json!({}),vec![]),
            },
            account_tool("bilibili", "读取 Bilibili 账号", "读取 Core 中 Bilibili 账号的脱敏状态与能力；不返回 Cookie 或会话。"),
            work_list_tool(
                "bilibili",
                "bvid",
                "Bilibili 稿件",
                json!({
                    "aid": optional_string_property(64),
                    "mid": optional_string_property(64),
                    "tid": { "type": "integer", "minimum": 0 },
                }),
                "按 bvid/aid、分区、发布时间和关键词查询已同步的 Bilibili 稿件。",
            ),
            analytics_tool(
                "bilibili",
                "bvid",
                "Bilibili 稿件",
                vec!["view", "danmaku", "reply", "favorite", "coin", "share", "like"],
                json!({
                    "aid": optional_string_property(64),
                }),
            ),
            publish_validate_tool("bilibili", "Bilibili", "bvid", "Bilibili 稿件"),
        ],
        field_mappings: vec![
            mapping("title", "title", "write", true, "稿件标题；长度以投稿页当前限制为准。"),
            mapping("summary", "desc", "write", false, "简介/描述字段。"),
            mapping("body", "desc", "write", false, "专栏正文使用文章编辑器，不与视频简介混用。"),
            mapping("tags", "tag", "write", false, "视频标签以逗号分隔；分区 tid 单独选择。"),
            mapping("media.video", "video", "write", true, "视频文件通过投稿页上传。"),
            mapping("cover", "cover", "write", true, "视频封面由投稿页选择。"),
            mapping("externalId", "bvid", "read", true, "稿件回读主键；aid 为兼容数值 ID。"),
            mapping("metrics.view", "stat.view", "read", true, "播放数。"),
            mapping("metrics.danmaku", "stat.danmaku", "read", true, "弹幕数。"),
            mapping("metrics.comment", "stat.reply", "read", true, "评论数。"),
            mapping("metrics.favorite", "stat.favorite", "read", true, "收藏数。"),
            mapping("metrics.coin", "stat.coin", "read", true, "投币数。"),
            mapping("metrics.share", "stat.share", "read", true, "分享数。"),
            mapping("metrics.like", "stat.like", "read", true, "点赞数。"),
        ],
        content_rules: vec![
            content_rule("video", vec!["video"], 1, Some(1), None, None, None, true, false, "视频稿件必须包含一个视频和封面；分区与标签由用户确认。"),
            content_rule("article", vec![], 0, None, None, None, None, false, false, "专栏文章必须有正文；图片可选。"),
            content_rule("imageArticle", vec!["image"], 1, None, None, None, None, false, false, "图文专栏沿用文章编辑器，图片作为正文素材。"),
            content_rule("imageText", vec!["image"], 1, None, None, None, None, false, false, "动态图文未完成账号级接口验证，按人工网页交接。"),
        ],
        handoff: handoff(
            "https://member.bilibili.com/platform/upload/video/frame",
            "https://member.bilibili.com/platform/home",
            Some("https://member.bilibili.com/platform/data"),
            vec![
                "校验标题、简介、标签和视频/封面。",
                "在创作中心选择视频投稿或专栏编辑，人工填写并提交。",
                "发布后复制 bvid 回填 CreatorRelay。",
            ],
            "Bilibili 当前没有已核实的官方视频发布 API；bilibili_mcp 不调用创作者中心内部接口。",
        ),
    }
}

pub(super) fn overview(page: crate::browser_bridge::BrowserPageSnapshot) -> Result<Value, String> {
    if page.page_status == "login_required"
        || !url::Url::parse(&page.url).is_ok_and(|url| {
            url.origin().ascii_serialization() == "https://member.bilibili.com"
                && url.path().trim_end_matches('/') == "/platform/home"
        })
    {
        return Err("请先在隔离浏览器登录并打开 B 站创作中心首页".into());
    }
    Ok(
        json!({"platformId":"bilibili","source":"visibleText","capturedAt":page.captured_at,"metrics":metrics(&page.text)?}),
    )
}

fn metrics(text: &str) -> Result<Value, String> {
    let tokens: Vec<_> = text
        .split(|c: char| c.is_whitespace() || c == '：' || c == ':')
        .filter(|s| !s.is_empty())
        .collect();
    let mut data = json!({});
    for (label, key) in [
        ("播放量", "views"),
        ("评论", "comments"),
        ("弹幕", "danmaku"),
        ("点赞", "likes"),
        ("分享", "shares"),
        ("收藏", "favorites"),
        ("投币", "coins"),
        ("粉丝总数", "followers"),
    ] {
        let mut values = tokens
            .windows(2)
            .filter(|w| w[0] == label)
            .filter_map(|w| w[1].replace(',', "").parse::<u64>().ok());
        let first = values.next();
        data[key] = if values.next().is_none() {
            json!(first)
        } else {
            Value::Null
        };
    }
    if data.as_object().unwrap().values().all(Value::is_null) {
        return Err("未识别到明确的首页指标，请核对页面布局".into());
    }
    Ok(data)
}

#[test]
fn visible_metrics_preserve_unknowns() {
    let values = metrics("播放量\n1,234\n评论：0 弹幕 1 点赞 5 点赞 2 分享 1万").unwrap();
    assert_eq!(values["views"], 1234);
    assert_eq!(values["comments"], 0);
    assert!(values["likes"].is_null() && values["shares"].is_null() && values["coins"].is_null());
    assert!(metrics("加载中").is_err());
}

pub(super) fn works(page: Value) -> Result<Value, String> {
    if page["origin"] != "https://member.bilibili.com" {
        return Err("请在隔离浏览器打开 B 站创作中心稿件页面".into());
    }
    let mut seen = std::collections::HashSet::new();
    let links = page["links"].as_array().ok_or("无法读取页面链接")?;
    let items:Vec<_>=links.iter().filter_map(|link|{
 let id=link["url"].as_str()?.strip_prefix("https://www.bilibili.com/video/")?.trim_end_matches('/');
 if id.len()!=12 || !id.starts_with("BV") || !id.bytes().all(|b|b.is_ascii_alphanumeric()) || !seen.insert(id){return None}
 Some(json!({"bvid":id,"title":link["title"],"url":format!("https://www.bilibili.com/video/{id}")}))
 }).take(50).collect();
    Ok(json!({"platformId":"bilibili","source":"visibleLinks","items":items,"complete":false}))
}

#[test]
fn works_filter_duplicates_and_foreign_links() {
    let item = json!({"url":"https://www.bilibili.com/video/BV1234567890/","title":"test"});
    let page = json!({"origin":"https://member.bilibili.com","links":[item,item,{"url":"https://example.org/video/BV1234567890"}]});
    assert_eq!(works(page).unwrap()["items"].as_array().unwrap().len(), 1);
    assert!(works(json!({"origin":"https://passport.bilibili.com"})).is_err());
}
