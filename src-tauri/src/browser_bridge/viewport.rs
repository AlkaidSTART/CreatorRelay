// Interactive display for the desktop user only. No arbitrary CDP or script IPC.
use super::{
    BrowserBridge, CdpTarget,
    cdp::Session,
    tabs::{ensure_local_debugger_target, get_json, url_matches_platform_id},
};
use crate::app::AppState;
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::State;
use url::Url;

pub(super) const RESTORED: u64 = 1;

impl BrowserBridge {
    pub(super) fn present(&self, id: &str) -> Result<(), String> {
        static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(RESTORED + 1);
        self.state.lock().map_err(|e| e.to_string())?.presentation = Some((
            NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed),
            id.to_owned(),
        ));
        Ok(())
    }
    pub(super) fn display_tabs(&self) -> Result<Vec<CdpTarget>, String> {
        let port = self
            .state
            .lock()
            .map_err(|e| e.to_string())?
            .devtools_port
            .ok_or("浏览器已关闭")?;
        let list = get_json(&format!("http://127.0.0.1:{port}/json/list"))?;
        Ok(list
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|t| serde_json::from_value::<CdpTarget>(t.clone()).ok())
            .filter(|t| {
                t.target_type == "page"
                    && ensure_local_debugger_target(t, port).is_ok()
                    && Url::parse(&t.url).is_ok_and(|u| u.scheme() == "https")
            })
            .collect())
    }
}

#[tauri::command(async)]
pub(crate) fn browser_link(
    state: State<'_, AppState>,
    platform_id: String,
    url: String,
    account_id: Option<String>,
) -> Result<(), String> {
    let official_source = crate::ecosystem::platform_admission(&platform_id)?
        .is_some_and(|a| a.official_sources.iter().any(|source| source.url == url));
    let configured = if official_source {
        url.clone()
    } else {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        crate::creator_centers::list(&db, Some(&platform_id))?
            .into_iter()
            .next()
            .ok_or("未配置平台")?
            .url
    };
    let allowed = Url::parse(&configured).map_err(|_| "平台配置无效")?;
    let dest = Url::parse(&url).map_err(|_| "无效链接")?;
    if !url_matches_platform_id(&platform_id, &allowed, &url)
        || !dest.username().is_empty()
        || dest.password().is_some()
        || dest.port().is_some()
    {
        return Err("只能在平台内打开对应站点的 HTTPS 链接".into());
    }
    let b = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        state.browser_for(&db, &platform_id, account_id.as_deref())?
    };
    let _guard = b.operations.lock().map_err(|e| e.to_string())?;
    b.start_internal()?;
    let port = b
        .state
        .lock()
        .map_err(|e| e.to_string())?
        .devtools_port
        .ok_or("浏览器未启动")?;
    let target = super::tabs::new_tab(port, &url)?;
    b.present(&target.id)
}

fn call(c: &mut Session, method: &str, args: Value) -> Result<Value, String> {
    let response = c.call(method, args)?;
    if response.get("error").is_some() {
        return Err(format!("浏览器操作失败：{method}"));
    }
    Ok(response["result"].clone())
}
#[cfg(test)]
fn frame(tab: &CdpTarget) -> Result<Value, String> {
    let mut c = Session::connect(&tab.websocket_url)?;
    let size = call(&mut c, "Page.getLayoutMetrics", json!({}))?;
    let shot = call(
        &mut c,
        "Page.captureScreenshot",
        json!({"format":"jpeg","quality":78,"captureBeyondViewport":false,"optimizeForSpeed":true}),
    )?;
    Ok(
        json!({"id":tab.id,"data":shot["data"],"width":size["cssVisualViewport"]["clientWidth"],"height":size["cssVisualViewport"]["clientHeight"]}),
    )
}

// Keep frame reads independent of the automation lock so users see pending operations.
#[tauri::command(async)]
pub(crate) fn browser_view(
    state: State<'_, AppState>,
    selected: Option<String>,
    visible: bool,
) -> Result<Value, String> {
    let mut generation = 0;
    let mut preferred = String::new();
    let mut tabs = Vec::new();
    for env in state.browsers()? {
        let presentation = {
            let mut s = env.bridge.state.lock().map_err(|e| e.to_string())?;
            if s.devtools_port.is_none()
                || s.child
                    .as_mut()
                    .is_none_or(|p| !matches!(p.try_wait(), Ok(None)))
            {
                continue;
            }
            s.presentation.clone()
        };
        let Some((seq, id)) = presentation else {
            continue;
        };
        if seq > generation {
            generation = seq;
            preferred = id;
        }
        if visible {
            for tab in env.bridge.display_tabs().unwrap_or_default() {
                tabs.push(json!({"id":tab.id,"accountId":env.id,"alias":env.label,"platformId":env.platform,
                    "origin": Url::parse(&tab.url).map_err(|e|e.to_string())?.origin().ascii_serialization(),"title":tab.title}));
            }
        }
    }
    if generation == 0 {
        return Ok(Value::Null);
    }
    let current = tabs
        .iter()
        .find(|t| selected.as_deref() == t["id"].as_str())
        .or_else(|| tabs.iter().find(|t| t["id"] == preferred))
        .or_else(|| tabs.first());
    Ok(
        json!({"generation":generation.to_string(),"preferred":preferred,"current":current.map(|t|&t["id"]),"tabs":tabs}),
    )
}

fn target(
    state: &AppState,
    account: Option<&str>,
    id: &str,
    origin: &str,
) -> Result<CdpTarget, String> {
    state
        .running_browser(account)?
        .display_tabs()?
        .into_iter()
        .find(|t| {
            t.id == id
                && Url::parse(&t.url).is_ok_and(|u| u.origin().ascii_serialization() == origin)
        })
        .ok_or("页面已切换，请重新操作".into())
}

// Only the visible tab streams pixels. Detaching shuts down a blocked reader even on static pages.
#[derive(Default)]
pub(crate) struct Streams(std::sync::Mutex<std::collections::HashMap<String, std::net::TcpStream>>);
#[tauri::command(async)]
pub(crate) fn browser_stream(
    state: State<'_, AppState>,
    account_id: Option<String>,
    id: String,
    origin: String,
    frames: tauri::ipc::Channel<String>,
) -> Result<String, String> {
    let tab = target(&state, account_id.as_deref(), &id, &origin)?;
    let mut session = Session::connect(&tab.websocket_url)?;
    call(&mut session, "Page.bringToFront", json!({}))?;
    let key = uuid::Uuid::new_v4().to_string();
    state
        .streams
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .insert(key.clone(), session.socket()?);
    state.environments.activate(account_id.as_deref())?;
    std::thread::spawn(move || {
        let _ = session.cast(|data| frames.send(data).is_ok());
        let _ = frames.send(String::new());
    });
    Ok(key)
}

#[tauri::command]
pub(crate) fn browser_detach(state: State<'_, AppState>, key: String) -> Result<(), String> {
    if let Some(socket) = state
        .streams
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .remove(&key)
    {
        let _ = socket.shutdown(std::net::Shutdown::Both);
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub(crate) enum Input {
    Mouse {
        x: f64,
        y: f64,
        phase: String,
        buttons: u8,
        count: u8,
    },
    Wheel {
        x: f64,
        y: f64,
        dx: f64,
        dy: f64,
    },
    Key {
        key: String,
        code: String,
        vk: u16,
        modifiers: u8,
        down: bool,
    },
    Text {
        text: String,
    },
    Reload,
    Back,
    Forward,
    Activate,
    Close,
}
fn dispatch(tab: &CdpTarget, input: Input) -> Result<(), String> {
    let mut c = Session::connect(&tab.websocket_url)?;
    match input {
        Input::Mouse {
            x,
            y,
            phase,
            buttons,
            count,
        } => {
            if !matches!(
                phase.as_str(),
                "mousePressed" | "mouseReleased" | "mouseMoved"
            ) {
                return Err("无效指针操作".into());
            }
            call(
                &mut c,
                "Input.dispatchMouseEvent",
                json!({"type":phase,"x":x,"y":y,"buttons":buttons,"button":if phase=="mouseMoved" && buttons==0{"none"}else{"left"},"clickCount":count}),
            )?;
        }
        Input::Wheel { x, y, dx, dy } => {
            call(
                &mut c,
                "Input.dispatchMouseEvent",
                json!({"type":"mouseWheel","x":x,"y":y,"deltaX":dx,"deltaY":dy}),
            )?;
        }
        Input::Key {
            key,
            code,
            vk,
            modifiers,
            down,
        } => {
            let text = if key == "Enter" && down { "\r" } else { "" };
            call(
                &mut c,
                "Input.dispatchKeyEvent",
                json!({"type":if down{"keyDown"}else{"keyUp"},"key":key,"code":code,"windowsVirtualKeyCode":vk,"modifiers":modifiers,"text":text}),
            )?;
        }
        Input::Text { text } => {
            if text.len() > 65536 {
                return Err("单次输入过长".into());
            }
            call(&mut c, "Input.insertText", json!({"text":text}))?;
        }
        Input::Reload => {
            call(&mut c, "Page.reload", json!({}))?;
        }
        Input::Activate => {
            call(&mut c, "Page.bringToFront", json!({}))?;
        }
        Input::Close => {
            call(&mut c, "Target.closeTarget", json!({"targetId":tab.id}))?;
        }
        Input::Back | Input::Forward => {
            let h = call(&mut c, "Page.getNavigationHistory", json!({}))?;
            let i = h["currentIndex"].as_i64().ok_or("无历史记录")?
                + if matches!(input, Input::Back) { -1 } else { 1 };
            let entry = &h["entries"][i as usize];
            if entry["url"]
                .as_str()
                .is_some_and(|u| u.starts_with("https://"))
            {
                call(
                    &mut c,
                    "Page.navigateToHistoryEntry",
                    json!({"entryId":entry["id"]}),
                )?;
            }
        }
    }
    Ok(())
}
#[tauri::command(async)]
pub(crate) fn browser_input(
    state: State<'_, AppState>,
    id: String,
    account_id: Option<String>,
    origin: String,
    input: Input,
) -> Result<(), String> {
    let tab = target(&state, account_id.as_deref(), &id, &origin)?;
    if matches!(input, Input::Close)
        && state
            .running_browser(account_id.as_deref())?
            .display_tabs()?
            .len()
            == 1
    {
        state.running_browser(account_id.as_deref())?.stop()?;
        if state.environments.selected().as_deref() == account_id.as_deref() {
            state.environments.activate(None)?;
        }
        return Ok(());
    }
    dispatch(&tab, input)
}

// Resolve the node before opening the picker. A navigation invalidates the node
// instead of delivering the chosen files to a different document.
#[tauri::command(async)]
pub(crate) fn browser_pick_files(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    account_id: Option<String>,
    origin: String,
) -> Result<(), String> {
    use tauri_plugin_dialog::DialogExt;
    let tab = target(&state, account_id.as_deref(), &id, &origin)?;
    let mut c = Session::connect(&tab.websocket_url)?;
    let root = call(&mut c, "DOM.getDocument", json!({"depth":0}))?;
    let fields = call(
        &mut c,
        "DOM.querySelectorAll",
        json!({"nodeId":root["root"]["nodeId"],"selector":"input[type=file]:not([disabled])"}),
    )?;
    let nodes = fields["nodeIds"].as_array().ok_or("找不到上传控件")?;
    if nodes.len() != 1 {
        return Err("请先进入只有一个可用上传控件的编辑页面".into());
    }
    let Some(chosen) = app
        .dialog()
        .file()
        .set_title(format!("上传到 {origin}"))
        .blocking_pick_files()
    else {
        return Ok(());
    };
    let files = chosen
        .into_iter()
        .map(|f| f.into_path().map_err(|e| e.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    call(
        &mut c,
        "DOM.setFileInputFiles",
        json!({"nodeId":nodes[0],"files":files}),
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "requires Moltskin kernel, local blank page only"]
    fn local_viewport_input() {
        let tmp = tempfile::tempdir().unwrap();
        let b = BrowserBridge::new(tmp.path().to_owned()).unwrap();
        b.start().unwrap();
        let port = b.state.lock().unwrap().devtools_port.unwrap();
        let list = get_json(&format!("http://127.0.0.1:{port}/json/list")).unwrap();
        let tab: CdpTarget = serde_json::from_value(
            list.as_array()
                .unwrap()
                .iter()
                .find(|v| v["url"] == "about:blank")
                .unwrap()
                .clone(),
        )
        .unwrap();
        let mut c = Session::connect(&tab.websocket_url).unwrap();
        call(&mut c,"Runtime.evaluate",json!({"expression":"document.body.innerHTML='<input style=\"position:absolute;top:0;left:0;width:300px;height:70px\"><div style=\"height:3000px\"></div>';true"})).unwrap();
        let shot = frame(&tab).unwrap();
        assert!(shot["width"].as_f64().unwrap() > 600.);
        assert!(shot["data"].as_str().unwrap().starts_with("/9j/"));
        for (phase, buttons) in [("mousePressed", 1), ("mouseReleased", 0)] {
            dispatch(
                &tab,
                Input::Mouse {
                    x: 40.,
                    y: 20.,
                    phase: phase.into(),
                    buttons,
                    count: 1,
                },
            )
            .unwrap();
        }
        dispatch(
            &tab,
            Input::Text {
                text: "内部测试A".into(),
            },
        )
        .unwrap();
        dispatch(
            &tab,
            Input::Key {
                key: "Backspace".into(),
                code: "Backspace".into(),
                vk: 8,
                modifiers: 0,
                down: true,
            },
        )
        .unwrap();
        dispatch(
            &tab,
            Input::Wheel {
                x: 400.,
                y: 200.,
                dx: 0.,
                dy: 250.,
            },
        )
        .unwrap();
        std::thread::sleep(std::time::Duration::from_millis(300));
        let check=call(&mut c,"Runtime.evaluate",json!({"expression":"[document.querySelector('input').value,scrollY>0]","returnByValue":true})).unwrap();
        assert_eq!(check["result"]["value"], json!(["内部测试", true]));
        b.stop().unwrap();
    }
}

#[cfg(test)]
#[test]
#[ignore = "requires installed Moltskin; isolated loopback only"]
fn concurrent_profiles_and_frame_rate() {
    use std::{
        io::{Read, Write},
        net::TcpListener,
        thread,
        time::{Duration, Instant},
    };
    let dir = tempfile::tempdir().unwrap();
    let db_path = dir.path().join("test.sqlite3");
    let mut db = rusqlite::Connection::open(&db_path).unwrap();
    crate::database::migrate(&mut db).unwrap();
    let root = dir.path().join("platform-sessions");
    let pool = super::accounts::Environments::default();
    let create = |db: &mut rusqlite::Connection, alias: &str| {
        let account = crate::platforms::create_account(db, &root, "xiaohongshu", alias).unwrap();
        let b = pool
            .account(db, &root, &db_path, "xiaohongshu", &account.id)
            .unwrap();
        assert!(
            pool.account(db, &root, &db_path, "douyin", &account.id)
                .is_err()
        );
        b.start().unwrap();
        (account, b)
    };
    let (first, a) = create(&mut db, "账号 A");
    let (second, b) = create(&mut db, "账号 B");
    assert_ne!(a.hardware_seed, b.hardware_seed);
    let port = |bridge: &BrowserBridge| bridge.state.lock().unwrap().devtools_port.unwrap();
    assert_ne!(port(&a), port(&b));
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    listener.set_nonblocking(true).unwrap();
    let server = thread::spawn(move || {
        let start = Instant::now();
        while start.elapsed() < Duration::from_secs(24) {
            if let Ok((mut stream, _)) = listener.accept() {
                thread::spawn(move || {
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
                    let _ = stream.read(&mut [0; 4096]);
                    let _=stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n\r\n<!doctype html><body>test<script>function tick(){document.body.style.backgroundColor='hsl('+performance.now()%360+' 60% 50%)';requestAnimationFrame(tick)}tick()</script>");
                });
            } else {
                thread::sleep(Duration::from_millis(5));
            }
        }
    });
    let page = |bridge: &BrowserBridge| {
        let target = super::tabs::new_tab(port(bridge), &url).unwrap();
        let mut c = Session::connect(&target.websocket_url).unwrap();
        for _ in 0..100 {
            let res = call(
                &mut c,
                "Runtime.evaluate",
                json!({"expression":"location.href"}),
            )
            .unwrap();
            if res["result"]["value"] == url {
                return target;
            }
            thread::sleep(Duration::from_millis(30));
        }
        panic!("local page failed")
    };
    let ta = page(&a);
    let tb = page(&b);
    let eval = |tab: &CdpTarget, expr: &str| {
        let mut c = Session::connect(&tab.websocket_url).unwrap();
        call(
            &mut c,
            "Runtime.evaluate",
            json!({"expression":expr,"returnByValue":true,"awaitPromise":true}),
        )
        .unwrap()["result"]["value"]
            .clone()
    };
    let features = "[navigator.hardwareConcurrency,navigator.deviceMemory,navigator.language,Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.userAgent]";
    let fa = eval(&ta, features);
    let fb = eval(&tb, features);
    assert!(fa.is_array() && fb.is_array());
    println!("A={fa} B={fb}");
    let write = "(async()=>{const cache=await caches.open('creator');await cache.put('/draft',new Response(localStorage.account));return true})()";
    let draft = "caches.match('/draft').then(r=>r?r.text():'empty')";
    let read = "document.cookie+'|'+localStorage.getItem('account')";
    eval(
        &ta,
        "document.cookie='session=A;max-age=3600';localStorage.account='A'",
    );
    assert_eq!(eval(&ta, write), true);
    assert_eq!(eval(&tb, draft), "empty");
    assert_eq!(eval(&tb, read), "|null");
    eval(
        &tb,
        "document.cookie='session=B;max-age=3600';localStorage.account='B'",
    );
    assert_eq!(eval(&tb, write), true);
    assert_eq!(eval(&ta, draft), "A");
    assert_eq!(eval(&tb, draft), "B");
    assert_eq!(eval(&ta, read), "session=A|A");
    assert_eq!(eval(&tb, read), "session=B|B");
    let begin = Instant::now();
    let mut old = 0;
    while begin.elapsed() < Duration::from_secs(2) {
        assert!(frame(&tb).unwrap()["data"].is_string());
        old += 1;
        thread::sleep(Duration::from_millis(75));
    }
    let baseline = old as f64 / begin.elapsed().as_secs_f64();
    let mut c = Session::connect(&tb.websocket_url).unwrap();
    let guard = c.socket().unwrap();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(6));
        let _ = guard.shutdown(std::net::Shutdown::Both);
    });
    let start = Instant::now();
    let mut frames = 0;
    c.cast(|jpeg| {
        assert!(jpeg.starts_with("/9j/"));
        frames += 1;
        start.elapsed() < Duration::from_secs(3)
    })
    .unwrap();
    let fps = frames as f64 / start.elapsed().as_secs_f64();
    println!("1360x840 loopback animation, old {baseline:.1} fps, new {fps:.1} fps");
    assert!(frames > 0);
    pool.remove(&first.id).unwrap();
    assert_eq!(eval(&tb, read), "session=B|B");
    let again = pool
        .account(&db, &root, &db_path, "xiaohongshu", &first.id)
        .unwrap();
    assert_eq!(a.hardware_seed, again.hardware_seed);
    again.start().unwrap();
    let reopened = page(&again);
    assert_eq!(eval(&reopened, read), "session=A|A");
    assert_eq!(eval(&reopened, draft), "A");
    assert_eq!(eval(&reopened, features), fa);
    assert_eq!(eval(&tb, draft), "B");
    pool.remove(&first.id).unwrap();
    pool.remove(&second.id).unwrap();
    drop(server);
}

// Run in a temporary blank target in the same browser, never in the creator page.
fn probe_exit(port: u16, endpoint: &str) -> Result<String, String> {
    let blank = super::tabs::new_tab(port, "about:blank")?;
    let mut c = Session::connect(&blank.websocket_url)?;
    let result = (|| {
        c.set_timeout(10)?;
        let expr = format!(
            "fetch({},{{
            credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)
        }}).then(r=>r.ok?r.text():'')",
            json!(endpoint)
        );
        let v = call(
            &mut c,
            "Runtime.evaluate",
            json!({"expression":expr,"awaitPromise":true,"returnByValue":true}),
        )?;
        v["result"]["value"]
            .as_str()
            .unwrap_or_default()
            .trim()
            .parse::<std::net::IpAddr>()
            .map(|ip| ip.to_string())
            .map_err(|_| "未获得有效出口 IP".into())
    })();
    let _ = c.call("Page.close", json!({}));
    result
}

#[tauri::command(async)]
pub(crate) fn browser_health(
    state: State<'_, AppState>,
    account_id: String,
    id: String,
    origin: String,
    network: bool,
) -> Result<Value, String> {
    let (platform, uid, profile): (String, String, String) = state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .query_row(
            "SELECT platform_id,uid,profile_id FROM platform_accounts WHERE id=? AND enabled=1",
            [&account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "账号已停用或不存在")?;
    let b = state.running_browser(Some(&account_id))?;
    let _guard = b.operations.lock().map_err(|e| e.to_string())?;
    let tab = target(&state, Some(&account_id), &id, &origin)?;
    let port = {
        let s = b.state.lock().map_err(|e| e.to_string())?;
        let path = &s.profile_directory;
        if path
            != &state
                .platform_session_root
                .join(profile)
                .join(super::MCP_PROFILE)
            || path.parent().is_none_or(|parent| parent.is_symlink())
            || path.is_symlink()
            || !path.is_dir()
        {
            return Err("环境目录异常".into());
        }
        s.devtools_port.ok_or("浏览器已关闭")?
    };
    let session = if platform != "xiaohongshu" || origin != "https://creator.xiaohongshu.com" {
        "此页面不支持身份核对"
    } else if uid.is_empty() {
        "账号尚未绑定"
    } else if let Ok(v) = super::moltskin::isolated(&tab, "return readVisibleIdentity()") {
        match v["uid"].as_str() {
            Some(actual) if actual == uid => "页面账号与绑定一致",
            Some(_) => "警告：页面账号与绑定不一致",
            None => "未识别身份，请检查登录并打开创作首页",
        }
    } else {
        "无法核对页面身份"
    };
    let ip = network
        .then(|| probe_exit(port, "https://api64.ipify.org").unwrap_or_else(|_| "检测失败".into()));
    Ok(json!({"session":session,"ip":ip}))
}

#[test]
#[ignore = "requires installed Moltskin kernel"]
fn local_exit_probe() {
    use std::io::{Read, Write};
    let dir = tempfile::tempdir().unwrap();
    let b = BrowserBridge::new(dir.path().to_owned()).unwrap();
    b.start().unwrap();
    let port = b.state.lock().unwrap().devtools_port.unwrap();
    let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", server.local_addr().unwrap());
    std::thread::spawn(move || {
        for mut stream in server.incoming().flatten().take(3) {
            let _ = stream.read(&mut [0; 4096]);
            let _=stream.write_all(b"HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n192.0.2.1");
        }
    });
    let result = probe_exit(port, &url);
    b.stop().unwrap();
    assert_eq!(result.unwrap(), "192.0.2.1");
}
