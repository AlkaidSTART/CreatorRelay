use super::tabs::url_matches_platform;
use super::tabs::{ensure_local_debugger_target, url_matches_platform_id};
use super::{BrowserBridge, CdpTarget};
use url::Url;

#[test]
fn url_scope_accepts_subpaths_but_not_other_hosts_or_http() {
    let configured = Url::parse("https://creator.douyin.com/creator/home").unwrap();
    assert!(url_matches_platform(
        &configured,
        "https://creator.douyin.com/creator-micro/home"
    ));
    assert!(!url_matches_platform(&configured, "https://evil.example/"));
    assert!(!url_matches_platform(
        &configured,
        "http://creator.douyin.com/"
    ));
    let bili = Url::parse("https://member.bilibili.com/platform/home").unwrap();
    assert!(url_matches_platform_id(
        "bilibili",
        &bili,
        "https://passport.bilibili.com/login"
    ));
    assert!(!url_matches_platform_id(
        "bilibili",
        &bili,
        "https://bilibili.com.attacker.example/"
    ));
}

#[test]
fn devtools_targets_must_use_the_exact_loopback_endpoint() {
    let target = CdpTarget {
        id: "local-page".to_string(),
        target_type: "page".to_string(),
        url: "about:blank".to_string(),
        title: "".to_string(),
        websocket_url: "ws://127.0.0.1:9431/devtools/page/test".to_string(),
    };
    assert!(ensure_local_debugger_target(&target, 9431).is_ok());
    assert!(ensure_local_debugger_target(&target, 9999).is_err());
    let remote = CdpTarget {
        websocket_url: "ws://192.0.2.1:9431/devtools/page/test".to_string(),
        ..target
    };
    assert!(ensure_local_debugger_target(&remote, 9431).is_err());
}
#[test]
fn live_isolated_chrome_can_load_a_creator_center() {
    if std::env::var("CREATORRELAY_LIVE_BROWSER_TEST").as_deref() != Ok("1") {
        return;
    }
    let temp = tempfile::tempdir().unwrap();
    let mut conn = rusqlite::Connection::open(temp.path().join("creatorrelay.sqlite3")).unwrap();
    crate::database::migrate(&mut conn).unwrap();
    let bridge = BrowserBridge::new_with_database(
        temp.path().to_path_buf(),
        temp.path().join("creatorrelay.sqlite3"),
    )
    .unwrap();
    let page = bridge.open_creator_center(&conn, "xiaohongshu").unwrap();
    assert_eq!(page.platform_id, "xiaohongshu");
    assert!(page.url.starts_with("https://creator.xiaohongshu.com/"));
    assert!(!page.title.trim().is_empty());
    assert!(!page.text.trim().is_empty());
    assert!(
        page.url.contains("login")
            || page.text.contains("登录")
            || page.text.contains("扫码")
            || page.text.contains("笔记"),
        "页面没有呈现可识别的登录或创作中心内容：{}",
        page.text
    );
    println!(
        "LIVE_CREATOR_BROWSER platform={} title={} url={} body_chars={}",
        page.platform_id,
        page.title,
        page.url,
        page.text.chars().count()
    );
    bridge.stop().unwrap();
}
