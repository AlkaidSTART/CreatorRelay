use super::*;
use crate::{
    content,
    extension_bridge::{ORIGIN, control, init, tick},
    mcp, operations,
};
const NOTE: &str = "1234567890abcdef12345678";
struct Fixture {
    db: Connection,
    dir: tempfile::TempDir,
    key: String,
    device: String,
    scope: Value,
    target: Value,
}
impl Fixture {
    fn new() -> Self {
        let (mut db, dir) = test_workspace();
        let key = control(&db, "pair").unwrap()["code"]
            .as_str()
            .unwrap()
            .to_owned();
        let device = id();
        let scope = tick(&mut db, &key, &device, &Value::Null).unwrap()["scope"].clone();
        control(&db, "probe").unwrap();
        let probe = tick(&mut db, &key, &device, &Value::Null).unwrap()["probe"].clone();
        tick(&mut db,&key,&device,&json!({"origin":ORIGIN,"version":1,"id":id(),"request":probe["request"],"marker":probe["marker"]})).unwrap();
        let seen = now() - 1;
        let event = json!({"origin":ORIGIN,"version":1,"id":id(),"type":"identity","device":device,"scope":scope,"uid":"12345","nickname":"demo","pageOrigin":"https://creator.xiaohongshu.com","platform":"xiaohongshu","observed":seen*1000});
        tick(&mut db, &key, &device, &event).unwrap();
        assert!(control(&db, &format!("confirm_identity:99999:{seen}")).is_err());
        control(&db, &format!("confirm_identity:12345:{seen}")).unwrap();
        assert!(status(&db).is_err());
        control(&db, "bind_identity:12345:a").unwrap();
        let target = status(&db).unwrap()["target"].clone();
        Self {
            db,
            dir,
            key,
            device,
            scope,
            target,
        }
    }
    fn submit(&mut self, mut args: Value, result: Value) -> Value {
        args["accountId"] = json!("a");
        args["target"] = self.target.clone();
        let request = request(&self.db, &args, true).unwrap()["request"].clone();
        json!({"origin":ORIGIN,"version":1,"id":request,"request":request,"type":"observation","device":self.device,"scope":self.scope,"uid":"12345","client":"mac-edge","pageOrigin":"https://creator.xiaohongshu.com","platform":"xiaohongshu","observed":chrono::Utc::now().timestamp_millis(),"path":if matches!(args["operation"].as_str(),Some("draft"|"fill")){"/publish/publish"}else{"/new/note-manager"},"result":result})
    }
    fn send(&mut self, e: &Value) -> Value {
        tick(&mut self.db, &self.key, &self.device, e).unwrap()
    }
}

#[test]
fn pagination_replay_missing_metrics_atomic_failure() {
    let mut f = Fixture::new();
    let mut row = json!({"id":NOTE,"title":"demo","kind":"imageText","publishedAt":"2025-01-01T00:00:00Z","metrics":{"liked_count":4}});
    let args = json!({"operation":"sync","page":1});
    let event = f.submit(
        args.clone(),
        json!({"state":"synced","page":1,"more":true,"items":[row]}),
    );
    f.db.execute(
        "UPDATE app_settings SET value='another' WHERE key='workspace_path'",
        [],
    )
    .unwrap();
    assert_eq!(f.send(&event)["paused"], event["id"]);
    f.db.execute(
        "UPDATE app_settings SET value=? WHERE key='workspace_path'",
        [f.dir.path().to_str()],
    )
    .unwrap();
    for _ in 0..2 {
        assert_eq!(f.send(&event)["ack"], event["id"])
    }
    assert_eq!(status(&f.db).unwrap()["page"], 2);
    row["metrics"] = json!({});
    let bad=f.submit(json!({"operation":"sync","page":2}),json!({"state":"synced","page":2,"more":false,"items":[{"title":"changed","id":NOTE,"kind":"video","publishedAt":"2025-01-01T00:00:00Z","metrics":{}},{"id":"bad","title":"demo","kind":"video","publishedAt":"2025-01-01T00:00:00Z","metrics":{}}]}));
    assert_eq!(f.send(&bad)["reject"], bad["id"]);
    assert_eq!(status(&f.db).unwrap()["page"], 2);
    assert_eq!(
        f.db.query_row("SELECT title FROM external_works", [], |r| r
            .get::<_, String>(0))
            .unwrap(),
        "demo"
    );
    let next = f.submit(
        json!({"operation":"sync","page":2}),
        json!({"state":"synced","page":2,"more":false,"items":[row]}),
    );
    assert_eq!(f.send(&next)["ack"], next["id"]);
    assert_eq!(
        f.db.query_row(
            "SELECT count(*),sum(value) FROM metric_snapshots",
            [],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, f64>(1)?))
        )
        .unwrap(),
        (1, 4.0)
    );
    assert_eq!(
        f.db.query_row("SELECT count(*) FROM external_works", [], |r| r
            .get::<_, i64>(0))
            .unwrap(),
        1
    );
    assert_eq!(status(&f.db).unwrap()["page"], 1);
}

#[test]
fn logout_invalidates_approval_and_stops_delivery() {
    let mut f = Fixture::new();
    let pending = f.submit(
        json!({"operation":"sync","page":1}),
        json!({"state":"synced","items":[],"page":1,"more":false,"empty":true}),
    );
    let logout = json!({"origin":ORIGIN,"version":1,"id":id(),"type":"identity","device":f.device,"scope":f.scope,"uid":"","nickname":"","unavailable":true,"pageOrigin":"https://creator.xiaohongshu.com","platform":"xiaohongshu","observed":now()*1000});
    assert_eq!(f.send(&logout)["ack"], logout["id"]);
    assert!(f.send(&Value::Null)["job"].is_null());
    assert!(status(&f.db).is_err());
    assert_eq!(f.send(&pending)["reject"], pending["id"]);
}

#[test]
fn manual_stages_do_not_publish_or_regress() {
    let mut f = Fixture::new();
    let dir = f.dir.path();
    std::fs::create_dir_all(dir.join("contents")).unwrap();
    let p = content::create_content_package(dir, content::ContentKind::Article, "test").unwrap();
    let task = operations::create_publish_tasks(
        &mut f.db,
        dir,
        &operations::CreatePublishTasksInput {
            source_id: p.manifest.id,
            source_type: operations::PublishSourceType::Content,
            scheduled_at: None,
            targets: vec![operations::PublishTargetInput {
                platform_id: "xiaohongshu".into(),
                platform_name: "小红书".into(),
                account_id: "a".into(),
                account_alias: "demo".into(),
                adapter_id: None,
            }],
        },
    )
    .unwrap()
    .tasks
    .remove(0);
    f.db.execute(
        "UPDATE publish_tasks SET status='NEEDS_MANUAL_ACTION',confirmed_at='now'",
        [],
    )
    .unwrap();
    let mut args = json!({"operation":"draft","taskId":task.id,"version":task.content_version});
    for state in ["filled", "edited", "submitted", "review", "public"] {
        if state == "submitted" {
            args["operation"] = json!("reconcile");
            args["noteId"] = json!(NOTE);
        }
        let event = f.submit(args.clone(), json!({"state":state,"noteId":NOTE}));
        assert_eq!(f.send(&event)["ack"], event["id"]);
        assert_eq!(f.send(&event)["ack"], event["id"]);
    }
    let late = f.submit(args, json!({"state":"submitted","noteId":NOTE}));
    assert_eq!(f.send(&late)["reject"], late["id"]);
    let current = operations::publish_task(&f.db, &task.id).unwrap();
    assert_eq!(
        current.status,
        operations::PublishTaskStatus::NeedsManualAction
    );
    assert_eq!(current.external_id.as_deref(), Some(NOTE));
    assert!(current.next_action.unwrap().contains("已公开"));
}

#[test]
fn fill_delivers_current_title_and_body_without_submitting() {
    let mut f = Fixture::new();
    let dir = f.dir.path();
    std::fs::create_dir_all(dir.join("contents")).unwrap();
    let package =
        content::create_content_package(dir, content::ContentKind::Article, "test").unwrap();
    let task = operations::create_publish_tasks(
        &mut f.db,
        dir,
        &operations::CreatePublishTasksInput {
            source_id: package.manifest.id,
            source_type: operations::PublishSourceType::Content,
            scheduled_at: None,
            targets: vec![operations::PublishTargetInput {
                platform_id: "xiaohongshu".into(),
                platform_name: "小红书".into(),
                account_id: "a".into(),
                account_alias: "demo".into(),
                adapter_id: None,
            }],
        },
    )
    .unwrap()
    .tasks
    .remove(0);
    f.db.execute(
        "UPDATE publish_tasks SET status='NEEDS_MANUAL_ACTION',confirmed_at='now'",
        [],
    )
    .unwrap();
    let args = json!({"operation":"fill","taskId":task.id,"version":task.content_version});
    let event = f.submit(args, json!({"state":"filled"}));
    let workspace = workspace(&f.db).unwrap();
    let job = pending(&f.db, &workspace, &f.device).unwrap().unwrap();
    assert_eq!(job["operation"], "fill");
    assert_eq!(job["title"], package.manifest.title);
    assert_eq!(job["body"], package.body);
    assert_eq!(f.send(&event)["ack"], event["id"]);
    let current = operations::publish_task(&f.db, &task.id).unwrap();
    assert_eq!(
        current.status,
        operations::PublishTaskStatus::NeedsManualAction
    );
    assert!(current.external_id.is_none());
    assert!(current.next_action.unwrap().contains("尚未核实提交"));

    let _stale = f.submit(
        json!({"operation":"fill","taskId":task.id,"version":task.content_version}),
        json!({"state":"filled"}),
    );
    f.db.execute(
        "UPDATE publish_tasks SET status='SUCCESS' WHERE id=?",
        [&task.id],
    )
    .unwrap();
    assert!(pending(&f.db, &workspace, &f.device).unwrap().is_none());
    assert_eq!(
        f.db.query_row(
            "SELECT outcome FROM bridge_jobs WHERE task=? ORDER BY rowid DESC LIMIT 1",
            [&task.id],
            |r| r.get::<_, String>(0)
        )
        .unwrap(),
        "unknown"
    );
}

#[test]
fn mcp_requires_single_use_confirmation() {
    let mut f = Fixture::new();
    let dir = f.dir.path();
    let exe = std::env::current_exe().unwrap();
    let host = mcp::McpHost::new(exe.clone());
    let runtime = crate::plugins::PluginRuntime::new(
        dir.join("plugins"),
        dir.into(),
        dir.join("test.db"),
        exe,
    )
    .unwrap();
    let bridge = crate::browser_bridge::BrowserBridge::new(dir.into()).unwrap();
    let args = json!({"accountId":"a","target":f.target,"operation":"sync","page":1});
    let name = "creator_extension_request";
    let preview = mcp::preview_tool_call(
        &f.db,
        dir,
        mcp::McpPreviewRequest {
            tool_name: name.into(),
            thread_id: None,
            arguments: args.clone(),
        },
    )
    .unwrap();
    assert!(
        preview.field_errors.is_empty(),
        "{:?}",
        preview.field_errors
    );
    assert!(preview.requires_confirmation);
    for (i, token) in [
        None,
        preview.authorization_token.clone(),
        preview.authorization_token,
    ]
    .into_iter()
    .enumerate()
    {
        let result = mcp::call_tool_with_browser(
            &mut f.db,
            &runtime,
            dir,
            &host,
            mcp::McpCallRequest {
                call_id: (i == 1).then(|| preview.call_id.clone()),
                tool_name: name.into(),
                thread_id: None,
                arguments: args.clone(),
                authorization_token: token,
                timeout_ms: None,
                context_scope: None,
            },
            Some(&bridge),
        )
        .unwrap();
        assert_eq!(result.status == "success", i == 1, "{:?}", result.error);
        if i == 2 {
            assert_eq!(result.error.unwrap().code, "AUTHORIZATION_USED");
        }
    }
    assert_eq!(
        f.db.query_row("SELECT count(*) FROM bridge_jobs", [], |r| r
            .get::<_, i64>(0))
            .unwrap(),
        1
    );
}

#[test]
fn compose_order_click_receipt_and_replay() {
    for state in ["success", "review", "unknown", "untrusted"] {
        let mut f = Fixture::new();
        let args = confirmed_post(&mut f.db, f.dir.path(), state == "success");
        let task_id = args["taskId"].as_str().unwrap();
        let req = compose(&f.db, &args).unwrap()["request"].clone();
        assert!(compose(&f.db, &args).is_err());
        let job = f.send(&Value::Null)["job"].clone();
        assert_eq!(
            job["post"],
            json!({"count":2,"title":"模拟图文","body":"测试正文","tags":["旅行"]})
        );
        for i in 0..=2 {
            let pull = json!({"type":"image","version":1,"origin":ORIGIN,"id":id(),"scope":f.scope,"device":f.device,"request":req,"index":i});
            let image = f.send(&pull)["image"].clone();
            if i == 2 {
                assert!(image.is_null())
            } else {
                assert_eq!(image["data"], PNGS[i])
            }
        }
        let event = json!({"origin":ORIGIN,"version":1,"id":req,"request":req,"type":"observation","device":f.device,"scope":f.scope,"uid":"12345","client":"mac-chrome","pageOrigin":"https://creator.xiaohongshu.com","platform":"xiaohongshu","observed":chrono::Utc::now().timestamp_millis(),"path":"/publish/publish","result":{"state":if state=="untrusted"{"success"}else{state},"title":"模拟图文","userClick":state!="untrusted","noteId":NOTE}});
        let result = f.send(&event);
        if state == "untrusted" {
            assert_eq!(result["reject"], req)
        } else {
            assert_eq!(result["ack"], req);
            assert_eq!(f.send(&event)["ack"], req)
        }
        let current = operations::publish_task(&f.db, task_id).unwrap();
        assert_eq!(
            current.status == operations::PublishTaskStatus::Success,
            state == "success"
        );
        if state == "success" {
            assert_eq!(current.external_id.as_deref(), Some(NOTE));
            assert_eq!(
                f.db.query_row(
                    "SELECT count(*) FROM external_works WHERE source='browser'",
                    [],
                    |r| r.get::<_, i64>(0)
                )
                .unwrap(),
                1
            );
        }
    }
}

const PNGS: [&str; 2] = [
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGP4z8AARAAI/gH/xp559wAAAABJRU5ErkJggg==",
];
fn confirmed_post(db: &mut Connection, dir: &std::path::Path, draft: bool) -> Value {
    use base64::Engine as _;

    std::fs::create_dir_all(dir.join("contents")).unwrap();
    let package =
        content::create_content_package(dir, content::ContentKind::ImageText, "test").unwrap();
    let media: Vec<_> = (1..=2)
        .map(|i| {
            content::import_content_asset(
                dir,
                &package.manifest.id,
                "media",
                &format!("{i}.png"),
                "image/png",
                &base64::engine::general_purpose::STANDARD
                    .decode(PNGS[i - 1])
                    .unwrap(),
            )
            .unwrap()
        })
        .collect();
    content::save_content_package(
        dir,
        &package.manifest.id,
        content::ContentSaveInput {
            title: "模拟图文".into(),
            summary: "测试正文".into(),
            tags: vec!["旅行".into()],
            cover: Some(media[0].clone()),
            media,
            body: String::new(),
            base_hash: Some(package.content_hash),
        },
    )
    .unwrap();
    let (source_id, source_type) = if draft {
        let draft = content::create_platform_drafts(
            dir,
            &package.manifest.id,
            &[content::DraftTarget {
                platform_id: "xiaohongshu".into(),
                platform_name: "小红书".into(),
                account_id: "a".into(),
                account_alias: "demo".into(),
                adapter_id: None,
            }],
        )
        .unwrap()
        .remove(0);
        (draft.id, operations::PublishSourceType::PlatformDraft)
    } else {
        (package.manifest.id, operations::PublishSourceType::Content)
    };
    let task = operations::create_publish_tasks(
        db,
        dir,
        &operations::CreatePublishTasksInput {
            source_id,
            source_type,
            scheduled_at: None,
            targets: vec![operations::PublishTargetInput {
                platform_id: "xiaohongshu".into(),
                platform_name: "小红书".into(),
                account_id: "a".into(),
                account_alias: "demo".into(),
                adapter_id: None,
            }],
        },
    )
    .unwrap()
    .tasks
    .remove(0);
    let runtime = crate::plugins::PluginRuntime::new(
        dir.join("plugins"),
        dir.into(),
        dir.join("test.db"),
        std::env::current_exe().unwrap(),
    )
    .unwrap();
    let preview = operations::prepare_publish_task(db, &runtime, dir, &task.id).unwrap();
    assert!(preview.validation.ok, "{:?}", preview.validation.issues);
    operations::confirm_publish_task(
        db,
        &runtime,
        dir,
        &task.id,
        preview.confirmation_token.as_deref().unwrap(),
    )
    .unwrap();
    json!({"taskId":task.id,"version":task.content_version})
}

fn test_workspace() -> (Connection, tempfile::TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let mut db = Connection::open_in_memory().unwrap();
    crate::database::migrate(&mut db).unwrap();
    init(&db).unwrap();
    db.execute(
        "INSERT INTO app_settings VALUES('workspace_path',?)",
        [dir.path().to_str().unwrap()],
    )
    .unwrap();
    db.execute_batch("INSERT INTO platform_accounts(id,platform_id,alias,status,profile_id,credential_ref,created_at,updated_at) VALUES('a','xiaohongshu','demo','NEEDS_REAUTH','sample','reference','now','now')").unwrap();
    (db, dir)
}

#[test]
#[ignore = "requires BRIDGE_BROWSER with unpacked extensions and playwright-core"]
fn local_xhs_browser() {
    use crate::extension_bridge::serve;
    use std::{
        fs,
        net::TcpListener,
        process::Command,
        sync::{Arc, Mutex},
        thread,
        time::{Duration, Instant},
    };
    let (db, dir) = test_workspace();
    let pair = control(&db, "pair").unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let ext = dir.path().canonicalize().unwrap().join("extension");
    fs::create_dir(&ext).unwrap();
    for item in fs::read_dir("../browser-extension").unwrap().flatten() {
        if item.path().is_file() {
            fs::copy(item.path(), ext.join(item.file_name())).unwrap();
        }
    }
    let worker = ext.join("worker.js");
    let script = fs::read_to_string(&worker).unwrap();
    assert_eq!(script.matches("127.0.0.1:47631").count(), 1);
    fs::write(
        worker,
        script.replace(
            "127.0.0.1:47631",
            &listener.local_addr().unwrap().to_string(),
        ),
    )
    .unwrap();
    let mut child = Command::new("node")
        .arg("tests/xhs_local.mjs")
        .arg(dir.path().join("profile"))
        .arg(ext)
        .env("TEST_PAIR", pair["code"].as_str().unwrap())
        .spawn()
        .unwrap();
    let db = Arc::new(Mutex::new(db));
    let mut probe = false;
    let mut task = None;
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait().unwrap() {
            assert!(status.success());
            break;
        }
        if start.elapsed() > Duration::from_secs(95) {
            let _ = child.kill();
            let _ = child.wait();
            panic!("local browser timeout");
        }
        if let Ok((socket, _)) = listener.accept() {
            let conn = db.clone();
            thread::spawn(move || {
                let _ = serve(None, &conn, socket);
            });
        }
        let mut lock = db.lock().unwrap();
        let state = control(&lock, "status").unwrap();
        if !probe && state["online"] == true {
            control(&lock, "probe").unwrap();
            probe = true;
        }
        if task.is_none() && state["verified"].is_number() && state["identity"]["uid"] == "12345" {
            control(
                &lock,
                &format!("confirm_identity:12345:{}", state["identity"]["seen"]),
            )
            .unwrap();
            control(&lock, "bind_identity:12345:a").unwrap();
            let args = confirmed_post(&mut lock, dir.path(), true);
            control(&lock, &format!("compose:{args}")).unwrap();
            task = Some(args["taskId"].as_str().unwrap().to_owned());
        }
        drop(lock);
        thread::sleep(Duration::from_millis(100));
    }
    let lock = db.lock().unwrap();
    let result = operations::publish_task(&lock, &task.unwrap()).unwrap();
    assert_eq!(result.status, operations::PublishTaskStatus::Success);
    assert_eq!(result.external_id.as_deref(), Some(NOTE));
    assert_eq!(
        result.external_url.unwrap(),
        format!("https://www.xiaohongshu.com/explore/{NOTE}")
    );
    assert_eq!(
        lock.query_row(
            "SELECT count(*) FROM external_works WHERE source='browser' AND external_id=?",
            [NOTE],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        1
    );
}

#[test]
fn compose_capability_progress_and_checked_timeout_retry() {
    let mut f = Fixture::new();
    let mut args = confirmed_post(&mut f.db, f.dir.path(), true);
    let action = format!("compose:{args}");
    assert!(
        control(&f.db, &action)
            .unwrap_err()
            .to_string()
            .contains("0.2.1")
    );
    let beat = |f: &mut Fixture, request: &Value| {
        crate::extension_bridge::heartbeat(
            &mut f.db,
            &f.key,
            &f.device,
            &json!({"composeProtocol":1,"progress":{"request":request,"stage":"接收图片 1/2"}}),
        )
        .unwrap();
    };
    beat(&mut f, &Value::Null);
    let req = control(&f.db, &action).unwrap()["request"].clone();
    beat(&mut f, &req);
    assert_eq!(
        control(&f.db, "status").unwrap()["uploads"][0]["stage"],
        "接收图片 1/2"
    );
    args["retryAfterCheck"] = req;
    let retry = format!("compose:{args}");
    assert!(control(&f.db, &retry).is_err());
    f.db.execute("UPDATE bridge_jobs SET created=created-301", [])
        .unwrap();
    assert_eq!(
        control(&f.db, "status").unwrap()["uploads"][0]["state"],
        "timeout"
    );
    assert!(control(&f.db, &action).is_err());
    control(&f.db, &retry).unwrap();
    assert!(control(&f.db, &retry).is_err());
}
