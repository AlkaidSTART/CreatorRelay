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
        document.body.innerHTML='小红书账号：123456<input type=file multiple accept=".mp4"><button>发布</button>';
        let clicked=false;
        document.querySelector('button').onclick=()=>clicked=true;
        const input=document.querySelector("input");
        setTimeout(()=>{{
            for (const left of [-9726,100,100]) {{
                const tab=document.createElement("div");
                tab.className="creator-tab";
                tab.innerHTML="<span>上传图文</span>";
                tab.style.cssText="position:absolute;top:80px;left:"+left+"px;width:100px;height:40px";
                tab.onclick=()=>clicked=true;
                document.body.append(tab);
            }}
            const real=document.body.lastChild;
            real.onclick=()=>{{
                real.classList.add("active");
                setTimeout(()=>input.accept=".jpg,.jpeg,.png,.webp",200);
            }};
        }},250);
        input.onchange=()=>document.body.insertAdjacentHTML('beforeend','<input placeholder="标题"><textarea placeholder="正文"></textarea>');
        const fill=({});
        const job={{uid:'123456',expires:Date.now()/1000+30,post:{{count:2,title:'标题测试',body:'正文测试',tags:['标签']}}}};
        const images=['{}','Yg=='].map((data,index)=>({{index,mime:'image/png',data}}));
        await fill(job,images);
        let protectedDraft=false;
        try {{ await fill(job,images) }} catch(e) {{ protectedDraft=e.message.includes("已有草稿") }}
        if(!protectedDraft) throw Error("未拦截已有草稿");
        let blocked=false;
        try {{ await fill({{...job,uid:'654321'}},images) }} catch(e) {{ blocked=e.message.includes("账号已切换") }}
        return [input.files[0].size,await input.files[1].text(),document.querySelector('textarea').value,clicked,blocked];
    }})()"#,
        include_str!("identity.js"),
        compose,
        "YWFh".repeat(20000)
    );
    let res=c.call("Runtime.evaluate",json!({"contextId":ctx["result"]["executionContextId"],"expression":script,"returnByValue":true,"awaitPromise":true})).unwrap();
    assert_eq!(
        res["result"]["result"]["value"],
        json!([60000, "b", "正文测试 #标签", false, true]),
        "{res}"
    );
    let submit = include_str!("xhs_submit.js").replace("location.pathname", "'/publish/publish'");
    let script = format!(
        r#"(()=>{{
        {}
        const submit=({});
        const receipt=({});
        const job={{uid:'123456',expires:Date.now()/1000+60,post:{{title:'标题测试',body:'正文测试',tags:['标签'],count:1}}}};
        document.body.insertAdjacentHTML('beforeend','<div class="img-preview" style="height:20px;background-image:linear-gradient(red,blue)"></div>');
        const button=document.querySelector('button');
        let clicks=0;
        button.onclick=()=>clicks++;
        const reviewed=submit(job,null);
        if(clicks||receipt())throw Error('预览不得提交或归档');
        const blocked=()=>{{try{{submit(job,reviewed);return false}}catch{{return true}}}};
        button.disabled=true;
        if(!blocked())throw Error('按钮不可用');
        button.disabled=false;
        const body=document.querySelector('textarea');
        const old=body.value;
        body.value='变化';
        if(!blocked())throw Error('内容变化');
        body.value=old;
        job.uid='654321';
        if(!blocked())throw Error('账号变化');
        job.uid='123456';
        submit(job,reviewed);
        if(clicks!==1||receipt())throw Error('点击不等于成功');
        document.body.innerHTML='<div class="publish-success">发布成功</div>';
        if(receipt())throw Error('缺少作品 ID');
        const panel=document.querySelector('div');
        panel.insertAdjacentHTML('beforeend','<br><a href="https://www.xiaohongshu.com/explore/0123456789abcdef01234567">查看作品</a>');
        const id=receipt();
        panel.insertAdjacentHTML('beforeend','<a href="https://www.xiaohongshu.com/explore/0123456789abcdef01234568">其他作品</a>');
        return [clicks,id,receipt()];
    }})()"#,
        include_str!("identity.js"),
        submit,
        include_str!("xhs_receipt.js")
    );
    let res=c.call("Runtime.evaluate",json!({"contextId":ctx["result"]["executionContextId"],"expression":script,"returnByValue":true})).unwrap();
    bridge.stop().unwrap();
    assert_eq!(
        res["result"]["result"]["value"],
        json!([1, "0123456789abcdef01234567", null]),
        "{res}"
    );
}

#[cfg(unix)]
#[test]
fn startup_preserves_live_profile_and_reports_early_exit() {
    let dir = tempfile::tempdir().unwrap();
    let profile = dir.path();
    let port = profile.join("DevToolsActivePort");
    std::fs::write(&port, "keep").unwrap();
    let lock = profile.join("SingletonLock");
    std::os::unix::fs::symlink(format!("host-name-{}", std::process::id()), &lock).unwrap();
    assert!(
        super::process::prepare_profile(profile)
            .unwrap_err()
            .contains("仍在运行")
    );
    assert_eq!(std::fs::read_to_string(&port).unwrap(), "keep");
    std::fs::remove_file(lock).unwrap();
    super::process::prepare_profile(profile).unwrap();
    assert!(!port.exists());
    let mut child = std::process::Command::new("/usr/bin/false")
        .spawn()
        .unwrap();
    child.wait().unwrap();
    assert!(
        super::process::wait_for_devtools(&mut child, profile, std::time::Instant::now())
            .unwrap_err()
            .contains("端口就绪前退出")
    );
}

#[cfg(unix)]
#[test]
#[ignore = "requires installed Moltskin kernel; temporary profile only"]
fn live_profile_owner_survives_duplicate_start() {
    let dir = tempfile::tempdir().unwrap();
    let first = BrowserBridge::new(dir.path().to_owned()).unwrap();
    let second = BrowserBridge::new(dir.path().to_owned()).unwrap();
    first.start().unwrap();
    let port_file = dir
        .path()
        .join(super::MCP_PROFILE)
        .join("DevToolsActivePort");
    let original = std::fs::read(&port_file).unwrap();
    assert!(second.start().unwrap_err().contains("仍在运行"));
    assert_eq!(std::fs::read(&port_file).unwrap(), original);
    assert!(first.status().unwrap().devtools_ready);
    first.stop().unwrap();
    assert!(second.start().unwrap().devtools_ready);
    second.stop().unwrap();
}

#[cfg(target_os = "macos")]
#[test]
#[ignore = "requires local Moltskin on macOS"]
fn recover_orphan_preserves_draft() {
    use super::{cdp::cdp_command, tabs::get_json};
    use serde_json::json;
    const KEY: &str = "CREATORRELAY_TEST_ORPHAN_DIR";
    if let Some(path) = std::env::var_os(KEY) {
        let mut browser = BrowserBridge::new(path.into()).unwrap();
        browser.hardware_seed = Some(123456);
        browser.start().unwrap();
        // Simulate a dev server restart without running BrowserState::drop.
        std::process::exit(0);
    }
    let dir = tempfile::tempdir().unwrap();
    let mut browser = BrowserBridge::new(dir.path().into()).unwrap();
    browser.hardware_seed = Some(123456);
    assert!(!browser.connect_internal(false).unwrap().devtools_ready);
    assert!(
        std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--ignored", "recover_orphan_preserves_draft"])
            .env(KEY, dir.path())
            .status()
            .unwrap()
            .success()
    );
    let profile = browser.state.lock().unwrap().profile_directory.clone();
    let file = profile.join("DevToolsActivePort");
    let recorded = std::fs::read_to_string(&file).unwrap();
    let port = recorded.lines().next().unwrap();
    let tabs = get_json(&format!("http://127.0.0.1:{port}/json/list")).unwrap();
    let ws = tabs
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["type"] == "page")
        .unwrap()["webSocketDebuggerUrl"]
        .as_str()
        .unwrap();
    let evaluate =
        |expr: &str| cdp_command(ws, "Runtime.evaluate", json!({"expression":expr})).unwrap();
    evaluate("document.body.textContent='draft'");
    browser.hardware_seed = Some(654321);
    assert!(
        browser
            .connect_internal(false)
            .unwrap_err()
            .contains("不匹配")
    );
    browser.hardware_seed = Some(123456);
    std::fs::write(&file, "1\n/invalid").unwrap();
    assert!(
        browser
            .connect_internal(false)
            .unwrap_err()
            .contains("不一致")
    );
    std::fs::write(&file, recorded.as_bytes()).unwrap();
    assert!(browser.connect_internal(false).unwrap().devtools_ready);
    assert!(browser.start().unwrap().devtools_ready);
    assert!(super::reconnect::lease(&profile).is_err());
    assert_eq!(
        evaluate("document.body.textContent")["result"]["result"]["value"],
        "draft"
    );
    browser.stop().unwrap();
    assert!(super::reconnect::lease(&profile).is_ok());
}
