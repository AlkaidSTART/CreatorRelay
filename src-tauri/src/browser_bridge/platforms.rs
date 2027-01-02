use super::{BrowserBridge, CdpTarget, cdp, moltskin::evaluate_at, tabs};
use crate::{app::AppState, mcp::platform_mcp, operations, workspace::settings::active_workspace};
use rusqlite::params;
use serde_json::{Value, json};
use std::{thread::sleep, time::Duration};
use tauri::State;

fn home(id: &str) -> Result<&'static str, String> {
    Ok(match id {
        "zhihu" => "https://www.zhihu.com/creator",
        "csdn" => "https://mp.csdn.net/",
        "juejin" => "https://juejin.cn/creator",
        "wechat" => "https://mp.weixin.qq.com/",
        "weibo" => "https://weibo.com/",
        "douyin" => "https://creator.douyin.com/",
        "kuaishou" => "https://cp.kuaishou.com/",
        "youtube" => "https://studio.youtube.com/",
        "bilibili" => "https://member.bilibili.com/platform/home",
        _ => return Err("不支持此平台".into()),
    })
}

fn origin(url: &str) -> Result<String, String> {
    Ok(url::Url::parse(url)
        .map_err(|e| e.to_string())?
        .origin()
        .ascii_serialization())
}

fn read_identity(target: &CdpTarget, id: &str) -> Result<Value, String> {
    evaluate_at(
        target,
        &origin(home(id)?)?,
        &format!(
            "return ({})({})",
            include_str!("platform_identity.js"),
            json!(id)
        ),
        None,
    )
}

#[tauri::command(async)]
pub(crate) fn platform_identity(
    state: State<'_, AppState>,
    account_id: String,
    expected: Option<String>,
) -> Result<Value, String> {
    let (bridge, id) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let id: String = db
            .query_row(
                "SELECT platform_id FROM platform_accounts WHERE id=? AND enabled=1",
                [&account_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        home(&id)?;
        (state.browser_for(&db, &id, Some(&account_id))?, id)
    };
    if !bridge.status()?.devtools_ready && expected.is_none() {
        let reader = rusqlite::Connection::open(&state.database_path).map_err(|e| e.to_string())?;
        bridge.open_creator_center(&reader, &id)?;
        return Ok(Value::Null);
    }
    bridge.with_current(&id, |target, _| {
        let identity = read_identity(target, &id)?;
        if let Some(uid) = expected {
            if identity["uid"] != uid || uid.is_empty() {
                return Err("账号变化，请重新核对".into());
            }
            let db = state.db.try_lock().map_err(|_| "请稍后重新绑定")?;
            let n=db.execute(
                    "UPDATE platform_accounts SET uid=?1,updated_at=?2,last_checked_at=?2
                     WHERE id=?3 AND platform_id=?4 AND enabled=1 AND (uid='' OR uid=?1)
                     AND NOT EXISTS(SELECT 1 FROM platform_accounts WHERE platform_id=?4 AND uid=?1 AND id<>?3)",
                    params![uid,chrono::Utc::now().to_rfc3339(),account_id,id]
                ).map_err(|e|e.to_string())?;
            if n != 1 {
                return Err("账号不匹配或已绑定".into());
            }
        }
        Ok(identity)
    })
}

fn verify(bridge: &BrowserBridge, id: &str, uid: &str) -> Result<(), String> {
    let port = bridge
        .state
        .lock()
        .map_err(|e| e.to_string())?
        .devtools_port
        .ok_or("浏览器已关闭")?;
    let tab = tabs::new_tab(port, home(id)?)?;
    let mut result = Err("无法复核当前浏览器账号，请检查登录和创作首页账号 ID".into());
    for _ in 0..32 {
        sleep(Duration::from_millis(300));
        if let Ok(value) = read_identity(&tab, id)
            && let Some(actual) = value["uid"].as_str()
        {
            if actual == uid {
                result = Ok(())
            } else {
                result = Err("浏览器账号已切换".into())
            }
            break;
        }
    }
    let _ = cdp::cdp_command(&tab.websocket_url, "Page.close", json!({}));
    result
}

#[tauri::command(async)]
pub(crate) fn platform_compose(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    task_id: String,
    version: String,
    publish: bool,
) -> Result<String, String> {
    let (bridge, task, uid, ws, files) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let task = operations::publish_task(&db, &task_id)?;
        home(&task.platform_id)?;
        let uid:String=db.query_row("SELECT a.uid FROM publish_tasks t JOIN platform_accounts a ON a.id=t.account_id AND a.platform_id=t.platform_id
        WHERE t.id=? AND t.content_version=? AND t.confirmed_at IS NOT NULL AND t.status='NEEDS_MANUAL_ACTION'
        AND t.execution_mode='manual' AND t.next_action='browser_publish' AND t.scheduled_at IS NULL AND t.is_paused=0
        AND t.error_code IS NULL AND coalesce(t.external_id,'')='' AND a.uid<>'' AND a.enabled=1",params![task_id,version],|r|r.get(0)).map_err(|_|"请重新预览并核对账号")?;
        let ws = active_workspace(&db)?.ok_or("请选择工作区")?;
        let files = operations::browser_files(&db, &ws, &task_id)?;
        (
            state.browser_for(&db, &task.platform_id, Some(&task.account_id))?,
            task,
            uid,
            ws,
            files,
        )
    };
    let id = &task.platform_id;
    let url = platform_mcp::editor_url(id, task.content_kind)?;
    let site = origin(&url)?;
    if !bridge.status()?.devtools_ready {
        let reader = rusqlite::Connection::open(&state.database_path).map_err(|e| e.to_string())?;
        bridge.open_creator_center(&reader, id)?;
    }
    bridge.with_current(id, |target, name| {
        verify(&bridge, id, &uid)?;
        bridge.present(&target.id)?;
        let job = json!({
            "id":id, "kind":task.content_kind.as_str(), "title":task.title,
            "body":task.body, "tags":task.tags, "count":files[0].len(),
            "cover":!files[1].is_empty(),
            "filename":files[0].first().and_then(|p|p.file_stem()).and_then(|s|s.to_str())
        });
        let run = |mode: &str, review: &Value, paths: Option<&[std::path::PathBuf]>| {
            evaluate_at(
                target,
                &site,
                &format!(
                    "return ({})({job},{},{review})",
                    include_str!("platform_compose.js"),
                    json!(mode)
                ),
                paths,
            )
        };
        if run("editor", &Value::Null, None) != Ok(json!(true)) {
            let current = url::Url::parse(&target.url).map_err(|e| e.to_string())?;
            let entry = url::Url::parse(home(id)?).map_err(|e| e.to_string())?;
            let channel = id == "youtube"
                && current.path().starts_with("/channel/")
                && current.path().matches('/').count() == 2;
            let landing = matches!(
                current.path(),
                "/" | "/creator/"
                    | "/creator/home"
                    | "/profile"
                    | "/creator-micro/home"
                    | "/cgi-bin/home"
            );
            if current.origin() != entry.origin()
                || !(current.path() == entry.path() || landing || channel)
            {
                return Err("请先保留已有草稿，返回创作首页或打开空白编辑器".into());
            }
            if matches!(id.as_str(), "youtube" | "wechat" | "weibo" | "kuaishou") {
                run("open", &Value::Null, None)?;
            } else {
                cdp::cdp_command(&target.websocket_url, "Page.navigate", json!({"url":url}))?;
            }
            for _ in 0..60 {
                sleep(Duration::from_millis(300));
                if run("editor", &Value::Null, None) == Ok(json!(true)) {
                    break;
                }
            }
        }
        run("empty", &Value::Null, None)?;
        for (group, mode) in files.iter().zip(["media", "cover"]) {
            if !group.is_empty() {
                run(mode, &Value::Null, Some(group))?;
            }
        }
        run("fill", &Value::Null, None)?;
        if !publish {
            return Ok("已填写，请在平台核对并自行提交".into());
        }
        let snapshot = run("inspect", &Value::Null, None)?;
        use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
        let prompt = format!(
            "{name} · {}（{uid}）\n{}\n素材 {} 个。请核对正文、封面、标签和可见范围。确认后将点击「{}」，可能立即公开。",
            task.account_alias,
            task.title,
            files[0].len(),
            snapshot["label"].as_str().unwrap_or_default()
        );
        if !app
            .dialog()
            .message(prompt)
            .title("确认发布")
            .buttons(MessageDialogButtons::OkCancelCustom(
                "确认发布".into(),
                "暂不发布".into(),
            ))
            .blocking_show()
        {
            return Ok("未提交，内容保留在编辑页".into());
        }
        verify(&bridge, id, &uid)?;
        if run("inspect", &Value::Null, None)? != snapshot {
            return Err("编辑页已变化，未提交".into());
        }
        {
            let mut db = state.db.try_lock().map_err(|_| "数据库忙，未提交")?;
            if active_workspace(&db)?.as_ref() != Some(&ws)
                || operations::browser_files(&db, &ws, &task_id)? != files
            {
                return Err("任务素材或工作区变化".into());
            }
            operations::claim_browser_submission(&mut db, &task_id, &version, &task.account_id, &uid)?;
        }
        let _ = run("submit", &snapshot, None);
        let uncertain = "结果待核对，请查看平台作品管理，勿重复提交";
        for _ in 0..50 {
            sleep(Duration::from_millis(400));
            if let Ok(Value::String(link)) = run("receipt", &Value::Null, None)
                && platform_mcp::published_link(id, &link).is_some()
            {
                let mut db = state.db.try_lock().map_err(|_| uncertain)?;
                operations::record_browser_receipt(&mut db, &task_id, &link).map_err(|_| uncertain)?;
                return Ok("已核对平台回执并归档作品".into());
            }
        }
        Err(uncertain.into())
    })
}
