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
    run_isolated(target, "https://creator.xiaohongshu.com", body)
}

fn run_isolated(target: &CdpTarget, origin: &str, body: &str) -> Result<Value, String> {
    evaluate_at(target, origin, body, None)
}

pub(super) fn evaluate_at(
    target: &CdpTarget,
    origin: &str,
    body: &str,
    files: Option<&[std::path::PathBuf]>,
) -> Result<Value, String> {
    let mut c = Session::connect(&target.websocket_url)?;
    c.set_timeout(20)?;
    let tree = c.call("Page.getFrameTree", json!({}))?;
    let frame = &tree["result"]["frameTree"]["frame"];
    let url =
        url::Url::parse(frame["url"].as_str().unwrap_or_default()).map_err(|_| "无法核对页面")?;
    if url.origin().ascii_serialization() != origin {
        return Err("请打开对应平台创作者中心".into());
    }
    let world = c.call("Page.createIsolatedWorld", json!({"frameId":frame["id"]}))?;
    let ctx = world["result"]["executionContextId"]
        .as_u64()
        .ok_or("无法建立隔离环境")?;
    let expression = format!(
        "(async()=>{{if(location.origin!=={}) throw Error('页面变化'); {}\n{} }})()",
        json!(origin),
        include_str!("identity.js"),
        body
    );
    c.set_timeout(150)?;
    let response = c.call(
        "Runtime.evaluate",
        json!({"expression":expression,"contextId":ctx,"returnByValue":files.is_none(),"awaitPromise":true}),
    )?;
    let result = &response["result"];
    if let Some(msg) = result["exceptionDetails"]["exception"]["description"].as_str() {
        return Err(msg.lines().next().unwrap_or("页面操作失败").to_string());
    }
    if let Some(files) = files {
        let object = result["result"]["objectId"]
            .as_str()
            .ok_or("未找到上传框")?;
        let res = c.call(
            "DOM.setFileInputFiles",
            json!({"objectId":object,"files":files}),
        )?;
        if res.get("result").is_none() {
            return Err("上传失败，请检查平台页面".into());
        }
        return Ok(json!(true));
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
    app: tauri::AppHandle,
    publish: Option<bool>,
    state: State<'_, AppState>,
    task_id: String,
    version: String,
) -> Result<String, String> {
    let submit = publish.unwrap_or(false);
    let (bridge, uid, account_id, alias, post, images, workspace) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let ws = active_workspace(&db)?.ok_or("请先选择工作区")?;
        let (uid,account_id,alias):(String,String,String)=db.query_row(
            "SELECT a.uid,a.id,a.alias FROM publish_tasks t JOIN platform_accounts a ON t.account_id=a.id
             WHERE t.id=? AND t.content_version=? AND t.platform_id='xiaohongshu'
             AND a.platform_id=t.platform_id AND a.uid<>'' AND a.enabled=1 AND t.error_code IS NULL
             AND t.confirmed_at IS NOT NULL AND t.status='NEEDS_MANUAL_ACTION' AND t.is_paused=0
             AND t.execution_mode='manual' AND coalesce(t.external_id,'')=''",
            params![task_id,version],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?)))
            .map_err(|_|"请检查账号绑定及任务状态，重新预览当前版本")?;
        if submit {
            let task = crate::operations::publish_task(&db, &task_id)?;
            if task.next_action.as_deref() != Some("browser_publish") {
                return Err("请重新预览并确认浏览器发布".into());
            }
            if task.scheduled_at.is_some() {
                return Err("定时任务不能立即提交".into());
            }
            crate::operations::check_browser_cover(&db, &ws, &task_id)?;
        }
        let load = |index| crate::operations::image_post(&db, &ws, &task_id, index);
        let post = load(None)?;
        let images = (0..post["count"].as_u64().ok_or("缺少图片")? as usize)
            .map(|i| load(Some(i)))
            .collect::<Result<Vec<_>, _>>()?;
        (
            state.browser_for(&db, XHS, Some(&account_id))?,
            uid,
            account_id,
            alias,
            post,
            images,
            ws,
        )
    };
    if !bridge.status()?.devtools_ready {
        let reader = rusqlite::Connection::open(&state.database_path).map_err(|e| e.to_string())?;
        bridge.open_creator_center(&reader, XHS)?;
    }
    bridge.with_current(XHS, |target, _| {
        let job = json!({"post":post,"uid":uid,"expires":chrono::Utc::now().timestamp()+180});
        stage_images(&bridge, target, &job, images)?;
        if !submit {
            return Ok("已填入图文，请在浏览器核对后自行发布".into());
        }

        let snapshot = inspect_or_submit(target, &job, &Value::Null)?;
        use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
        let prompt = format!(
            "小红书 · {alias}（{uid}）\n{}\n共 {} 张图片，首图为封面。确认后立即公开发布。",
            post["title"].as_str().unwrap_or_default(),
            post["count"]
        );
        let confirmed = app
            .dialog()
            .message(prompt)
            .title("确认发布图文")
            .buttons(MessageDialogButtons::OkCancelCustom(
                "确认发布".into(),
                "暂不发布".into(),
            ))
            .blocking_show();
        if !confirmed {
            return Ok("未提交，图文已留在编辑页".into());
        }
        verify_session(&bridge, &uid)?;
        if inspect_or_submit(target, &job, &Value::Null)? != snapshot {
            return Err("表单已变化，未提交".into());
        }
        {
            // Other commands acquire the database before the browser operation lock.
            let mut db = state
                .db
                .try_lock()
                .map_err(|_| "数据库忙，未提交，请核对页面")?;
            if active_workspace(&db)?.as_deref() != Some(workspace.as_path())
                || crate::operations::image_post(&db, &workspace, &task_id, None)? != post
            {
                return Err("工作区或内容发生变化，未提交".into());
            }
            crate::operations::claim_browser_submission(
                &mut db,
                &task_id,
                &version,
                &account_id,
                &uid,
            )?;
        }

        // Navigation may destroy the execution context before the click returns.
        // Observe the receipt even if the call disconnects. Never click twice.
        let _ = inspect_or_submit(target, &job, &snapshot);
        let uncertain = "提交结果待核对，请查看小红书笔记管理，勿重复发布";
        let note = wait_for_receipt(target).ok_or(uncertain)?;
        let mut db = state.db.try_lock().map_err(|_| uncertain)?;
        crate::operations::record_browser_receipt(&mut db, &task_id, &note)
            .map_err(|_| uncertain)?;
        Ok("小红书发布成功，已归档作品".into())
    })
}

fn stage_images(
    bridge: &super::BrowserBridge,
    target: &CdpTarget,
    job: &Value,
    images: Vec<Value>,
) -> Result<(), String> {
    let identity = isolated(
        target,
        r#"
        if (['/publish/publish','/publish/publish/'].includes(location.pathname))
          return {editor:true};
        if (!['/', '/new/home', '/new/home/'].includes(location.pathname))
          throw Error('请先核对已有草稿并返回小红书首页');
        return readVisibleIdentity();
    "#,
    )?;
    if identity["editor"] == true {
        // Retry in place. Recheck the account in a separate tab so a draft is never reloaded.
        verify_session(bridge, job["uid"].as_str().ok_or("缺少任务账号")?)?;
        bridge.present(&target.id)?;
    } else {
        if identity["uid"] != job["uid"] {
            return Err("请先在 Moltskin 小红书首页显示与任务一致的账号 ID".into());
        }
        bridge.present(&target.id)?;
        let mut c = Session::connect(&target.websocket_url)?;
        c.set_timeout(20)?;
        c.call(
            "Page.navigate",
            json!({"url":"https://creator.xiaohongshu.com/publish/publish"}),
        )?;
    }
    for _ in 0..60 {
        std::thread::sleep(std::time::Duration::from_millis(250));
        let ready = isolated(
            target,
            "return ['/publish/publish','/publish/publish/'].includes(location.pathname) && document.readyState!=='loading'",
        );
        if ready == Ok(json!(true)) {
            let script = format!(
                "return ({})({job},{});",
                include_str!("compose.js"),
                Value::Array(images)
            );
            if isolated(target, &script)? != true {
                return Err("请核对图文".into());
            }
            return Ok(());
        }
    }
    Err("编辑器未就绪，请检查登录状态".into())
}

fn inspect_or_submit(target: &CdpTarget, job: &Value, reviewed: &Value) -> Result<Value, String> {
    isolated(
        target,
        &format!(
            "return ({})({job},{reviewed})",
            include_str!("xhs_submit.js")
        ),
    )
}

fn wait_for_receipt(target: &CdpTarget) -> Option<String> {
    let check = format!("return ({})()", include_str!("xhs_receipt.js"));
    for _ in 0..40 {
        std::thread::sleep(std::time::Duration::from_millis(400));
        if let Ok(Value::String(note)) = isolated(target, &check) {
            return Some(note);
        }
    }
    None
}

// The editor does not always show the UID. Check a fresh creator homepage
// in this exact account process without replacing the reviewed editor.
fn verify_session(bridge: &super::BrowserBridge, uid: &str) -> Result<(), String> {
    let port = bridge
        .state
        .lock()
        .map_err(|e| e.to_string())?
        .devtools_port
        .ok_or("浏览器已关闭")?;
    let home = super::tabs::new_tab(port, "https://creator.xiaohongshu.com/new/home")?;
    let mut result = Err("未能再次验证小红书账号，未提交".into());
    for _ in 0..40 {
        std::thread::sleep(std::time::Duration::from_millis(250));
        if let Ok(identity) = isolated(&home, "return readVisibleIdentity()")
            && let Some(actual) = identity["uid"].as_str()
        {
            if actual == uid {
                result = Ok(())
            } else {
                result = Err("小红书账号已切换，未提交".into())
            }
            break;
        }
    }
    let _ = super::cdp::cdp_command(&home.websocket_url, "Page.close", json!({}));
    result
}

#[tauri::command(async)]
pub(crate) fn xhs_engage(
    state: State<'_, AppState>,
    account_id: String,
    keyword: String,
    comment: String,
) -> Result<Value, String> {
    let keyword = keyword.trim();
    let comment = comment.trim();
    if keyword.is_empty()
        || keyword.chars().count() > 50
        || comment.is_empty()
        || comment.chars().count() > 200
    {
        return Err("请填写关键词（最多 50 字）和评论（最多 200 字）".into());
    }
    let (bridge, uid) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let uid: String = db.query_row(
            "SELECT uid FROM platform_accounts WHERE id=?1 AND platform_id='xiaohongshu' AND enabled=1 AND uid<>''",
            [&account_id], |row| row.get(0)
        ).map_err(|_| "请选择已绑定并启用的小红书账号")?;
        (state.browser_for(&db, XHS, Some(&account_id))?, uid)
    };
    let _guard = bridge.operations.try_lock().map_err(|_| "账号正在操作中")?;
    bridge.start_internal()?;
    let port = bridge
        .state
        .lock()
        .map_err(|e| e.to_string())?
        .devtools_port
        .ok_or("浏览器未启动")?;
    let target = super::tabs::new_tab(port, "https://www.xiaohongshu.com/explore")?;
    bridge.present(&target.id)?;
    let origin = "https://www.xiaohongshu.com";
    let mut ready = false;
    for _ in 0..40 {
        if run_isolated(
            &target,
            origin,
            "return location.pathname === '/explore' && !!document.body",
        )
        .ok()
            == Some(json!(true))
        {
            ready = true;
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
    }
    if !ready {
        return Err("小红书推荐页未就绪，请检查登录状态".into());
    }
    let input = json!({"uid":uid,"keyword":keyword,"comment":comment});
    let body = format!("const input={input};\n{}", include_str!("xhs_engage.js"));
    run_isolated(&target, origin, &body)
}
