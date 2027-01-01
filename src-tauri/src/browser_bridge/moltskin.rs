use super::{CdpTarget, cdp::Session};
use crate::{app::AppState, workspace::settings::active_workspace};
use rusqlite::params;
use serde_json::{Value, json};
use tauri::State;

const XHS: &str = "xiaohongshu";

#[tauri::command(async)]
pub(crate) fn open_platform(
    state: State<'_, AppState>,
    platform_id: String,
    account_id: Option<String>,
) -> Result<(), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let bridge = state.browser_for(&db, &platform_id, account_id.as_deref())?;
    drop(db);
    let reader = rusqlite::Connection::open(&state.database_path).map_err(|e| e.to_string())?;
    bridge
        .open_creator_center(&reader, &platform_id)
        .map(|_| ())
}

// Never evaluate in the page's own JS world. Navigation invalidates this context.
pub(super) fn isolated(target: &CdpTarget, body: &str) -> Result<Value, String> {
    let mut c = Session::connect(&target.websocket_url)?;
    c.set_timeout(20)?;
    let tree = c.call("Page.getFrameTree", json!({}))?;
    let frame = &tree["result"]["frameTree"]["frame"];
    let url =
        url::Url::parse(frame["url"].as_str().unwrap_or_default()).map_err(|_| "无法核对页面")?;
    if url.origin().ascii_serialization() != "https://creator.xiaohongshu.com" {
        return Err("请打开小红书创作者中心".into());
    }
    let world = c.call("Page.createIsolatedWorld", json!({"frameId":frame["id"]}))?;
    let ctx = world["result"]["executionContextId"]
        .as_u64()
        .ok_or("无法建立隔离环境")?;
    let expression = format!(
        "(async()=>{{if(location.origin!=='https://creator.xiaohongshu.com') throw Error('页面变化'); {}\n{} }})()",
        include_str!("identity.js"),
        body
    );
    c.set_timeout(150)?;
    let response = c.call(
        "Runtime.evaluate",
        json!({"expression":expression,"contextId":ctx,"returnByValue":true,"awaitPromise":true}),
    )?;
    let result = &response["result"];
    if let Some(msg) = result["exceptionDetails"]["exception"]["description"].as_str() {
        return Err(msg.lines().next().unwrap_or("页面操作失败").to_string());
    }
    result["result"]
        .get("value")
        .cloned()
        .ok_or("页面变化，请检查浏览器".into())
}

// Observe only an already-running account. Never open or navigate a page while polling.
#[tauri::command(async)]
pub(crate) fn xhs_browser_status(
    state: State<'_, AppState>,
    account_id: String,
) -> Result<Value, String> {
    if account_id.trim().is_empty() {
        return Err("请指定账号".into());
    }
    let enabled:bool=state.db.lock().map_err(|e|e.to_string())?.query_row(
        "SELECT EXISTS(SELECT 1 FROM platform_accounts WHERE id=? AND platform_id='xiaohongshu' AND enabled=1)",
        [&account_id],|row|row.get(0)).map_err(|e|e.to_string())?;
    if !enabled {
        return Ok(Value::Null);
    }
    let Ok(bridge) = state.running_browser(Some(&account_id)) else {
        return Ok(Value::Null);
    };
    bridge.with_current(XHS, |target, _| {
        isolated(
            target,
            r#"
        if (/^\/login(?:\/|$)/.test(location.pathname)) return {loginRequired:true};
        if (!['/','/new/home','/new/home/'].includes(location.pathname)) return null;
        return readVisibleIdentity();
    "#,
        )
    })
}

#[tauri::command(async)]
pub(crate) fn xhs_identity(
    state: State<'_, AppState>,
    account_id: String,
    expected: Option<String>,
) -> Result<Value, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let bridge = state.browser_for(&db, XHS, Some(&account_id))?;
    let identity = bridge.with_current(XHS, |target, _| {
        isolated(target, "return readVisibleIdentity()")
    });
    if expected.is_none() && !matches!(&identity,Ok(v) if v["uid"].is_string()) {
        bridge.open_creator_center(&db, XHS)?;
        return Ok(Value::Null);
    }
    let identity = identity?;
    if let Some(uid) = expected {
        if identity["uid"] != uid {
            return Err("浏览器账号变化，请重新确认".into());
        }
        let n=db.execute("UPDATE platform_accounts SET uid=?1,nickname=?2,updated_at=?3,last_checked_at=?3 WHERE id=?4 AND platform_id='xiaohongshu' AND (uid='' OR uid=?1) AND NOT EXISTS(SELECT 1 FROM platform_accounts WHERE platform_id='xiaohongshu' AND uid=?1 AND id<>?4)",params![uid,identity["nickname"].as_str().unwrap_or_default(),chrono::Utc::now().to_rfc3339(),account_id]).map_err(|e|e.to_string())?;
        if n != 1 {
            return Err("账号不匹配或已绑定到其他记录".into());
        }
    }
    Ok(identity)
}

#[tauri::command(async)]
pub(crate) fn xhs_compose(
    state: State<'_, AppState>,
    task_id: String,
    version: String,
) -> Result<(), String> {
    let (bridge, uid, post, images) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let ws = active_workspace(&db)?.ok_or("请先选择工作区")?;
        let (uid,account_id):(String,String)=db.query_row("SELECT a.uid,a.id FROM publish_tasks t JOIN platform_accounts a ON t.account_id=a.id WHERE t.id=? AND t.content_version=? AND t.platform_id='xiaohongshu' AND a.platform_id=t.platform_id AND a.uid<>'' AND t.status='NEEDS_MANUAL_ACTION' AND t.is_paused=0 AND t.execution_mode='manual' AND coalesce(t.external_id,'')=''",params![task_id,version],|r|Ok((r.get(0)?,r.get(1)?))).map_err(|_|"请先绑定账号并确认当前版本的人工发布任务")?;
        let load = |index| crate::operations::image_post(&db, &ws, &task_id, index);
        let post = load(None)?;
        let images = (0..post["count"].as_u64().ok_or("缺少图片")? as usize)
            .map(|i| load(Some(i)))
            .collect::<Result<Vec<_>, _>>()?;
        (
            state.browser_for(&db, XHS, Some(&account_id))?,
            uid,
            post,
            images,
        )
    };
    bridge.with_current(XHS, |target, _| {
        let identity = isolated(target, "if(location.pathname.startsWith('/publish/')) throw Error('请先核对已有草稿并返回小红书首页'); return readVisibleIdentity()")?;
        if identity["uid"] != uid {
            return Err("请先在 Moltskin 小红书首页显示与任务一致的账号 ID".into());
        }
        bridge.present(&target.id)?;
        let mut c = Session::connect(&target.websocket_url)?;
        c.set_timeout(20)?;
        c.call(
            "Page.navigate",
            json!({"url":"https://creator.xiaohongshu.com/publish/publish"}),
        )?;
        let job = json!({"post":post,"uid":uid,"expires":chrono::Utc::now().timestamp()+180});
        for _ in 0..60 {
            std::thread::sleep(std::time::Duration::from_millis(250));
            if isolated(
                target,
                "return location.pathname==='/publish/publish' && document.readyState!=='loading'",
            ) == Ok(json!(true))
            {
                let script = format!(
                    "return ({})({job},{});",
                    include_str!("compose.js"),
                    Value::Array(images)
                );
                return isolated(target, &script).and_then(|ok| {
                    if ok == true {
                        Ok(())
                    } else {
                        Err("请核对图文".into())
                    }
                });
            }
        }
        Err("编辑器未就绪，请检查登录状态".into())
    })
}
