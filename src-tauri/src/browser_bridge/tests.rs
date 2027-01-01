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

#[test]
#[ignore = "requires installed Moltskin kernel; uses only about:blank"]
fn moltskin_local_compose() {
    use super::{cdp::Session, tabs::get_json};
    use serde_json::json;
    let root = tempfile::tempdir().unwrap();
    let bridge = BrowserBridge::new(root.path().to_owned()).unwrap();
    bridge.start().unwrap();
    let port = bridge.state.lock().unwrap().devtools_port.unwrap();
    let targets = get_json(&format!("http://127.0.0.1:{port}/json/list")).unwrap();
    let tab = targets
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["url"] == "about:blank")
        .unwrap();
    let mut c = Session::connect(tab["webSocketDebuggerUrl"].as_str().unwrap()).unwrap();
    let tree = c.call("Page.getFrameTree", json!({})).unwrap();
    let frame = &tree["result"]["frameTree"]["frame"]["id"];
    let ctx = c
        .call("Page.createIsolatedWorld", json!({"frameId":frame}))
        .unwrap();
    let compose = include_str!("compose.js").replace("location.pathname", "'/publish/publish'");
    let script = format!(
        r#"(async()=>{{
        {}
        document.body.innerText='测试昵称\n账号状态正常\n0 关注数 0 粉丝数 4 获赞与收藏\n小红书账号： 123456 还没有简介';
        const identity=readVisibleIdentity();
        if(identity?.nickname!=='测试昵称'||identity.uid!=='123456') throw Error("登录身份解析失败");
        document.body.innerText+='\n小红书账号：999999';
        if(readVisibleIdentity()!==null) throw Error("身份冲突未拦截");
        document.body.innerHTML='小红书账号：123456<input type=file multiple accept="image/png"><button>发布</button>';
        let clicked=false;
        document.querySelector('button').onclick=()=>clicked=true;
        const input=document.querySelector("input");
        input.onchange=()=>document.body.insertAdjacentHTML('beforeend','<input placeholder="标题"><textarea placeholder="正文"></textarea>');
        const fill=({});
        const job={{uid:'123456',expires:Date.now()/1000+30,post:{{count:2,title:'标题测试',body:'正文测试',tags:['标签']}}}};
        const images=['{}','Yg=='].map((data,index)=>({{index,mime:'image/png',data}}));
        await fill(job,images);
        let blocked=false;
        try {{ await fill({{...job,uid:'654321'}},images) }} catch(e) {{ blocked=e.message.includes("账号已切换") }}
        return [input.files[0].size,await input.files[1].text(),document.querySelector('textarea').value,clicked,blocked];
    }})()"#,
        include_str!("identity.js"),
        compose,
        "YWFh".repeat(20000)
    );
    let res=c.call("Runtime.evaluate",json!({"contextId":ctx["result"]["executionContextId"],"expression":script,"returnByValue":true,"awaitPromise":true})).unwrap();
    bridge.stop().unwrap();
    assert_eq!(
        res["result"]["result"]["value"],
        json!([60000, "b", "正文测试 #标签", false, true]),
        "{res}"
    );
}
