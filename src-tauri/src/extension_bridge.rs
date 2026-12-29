pub(crate) mod jobs;
use crate::{app::AppState, workspace::settings::active_workspace};
use hmac::{Hmac, KeyInit, Mac};
use rusqlite::{Connection, params};
use serde_json::{Value, json};
use std::{
    net::{TcpListener, TcpStream},
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::Duration,
};
use tauri::{AppHandle, Manager};
use tungstenite::{
    Message,
    handshake::server::{ErrorResponse, Request, Response},
};
use uuid::Uuid;

const ORIGIN: &str = "chrome-extension://bbeinblkgohaajkchbhmioakcdchdlfm";
fn id() -> String {
    Uuid::new_v4().to_string()
}
fn now() -> i64 {
    chrono::Utc::now().timestamp()
}
fn init(db: &Connection) -> rusqlite::Result<()> {
    jobs::init(db)?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS bridge_pair(slot INTEGER PRIMARY KEY CHECK(slot=1),secret TEXT,expires INTEGER,device TEXT,seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS bridge_probe(request TEXT PRIMARY KEY,workspace TEXT,device TEXT,marker TEXT,created INTEGER,event TEXT UNIQUE,verified INTEGER);")?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS bridge_identity(workspace TEXT NOT NULL,device TEXT NOT NULL,uid TEXT NOT NULL,nickname TEXT NOT NULL,seen INTEGER NOT NULL,confirmed INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(workspace,device));")?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS bridge_identity_receipt(
        scope TEXT NOT NULL, event TEXT NOT NULL, observed INTEGER NOT NULL,
        PRIMARY KEY(scope,event));
        CREATE INDEX IF NOT EXISTS bridge_identity_order ON bridge_identity_receipt(scope,observed);")?;
    Ok(())
}
fn workspace(db: &Connection) -> Result<String, String> {
    active_workspace(db)?
        .and_then(|p| p.to_str().map(String::from))
        .ok_or("请先选择工作区".into())
}
#[tauri::command]
pub(crate) fn extension_control(
    state: tauri::State<'_, AppState>,
    ready: tauri::State<'_, BridgeReady>,
    action: String,
) -> Result<Value, String> {
    if !ready.0 && action != "revoke" {
        return Err("回传服务不可用，请检查本机端口 47631 和数据库".into());
    }
    let db = state.db.lock().map_err(|e| e.to_string())?;
    control(&db, &action).map_err(|e| e.to_string())
}
fn control(db: &Connection, action: &str) -> Result<Value, Box<dyn std::error::Error>> {
    let t = now();
    if let Some(args) = action.strip_prefix("compose:") {
        return jobs::compose(db, &serde_json::from_str(args)?);
    }
    if action == "pair" {
        let secret = id();
        db.execute(
            "INSERT OR REPLACE INTO bridge_pair(slot,secret,expires) VALUES(1,?1,?2)",
            params![secret, t + 180],
        )?;
        return Ok(json!({"code":secret}));
    }
    if action == "revoke" {
        db.execute("DELETE FROM bridge_pair", [])?;
    }
    let (device, seen): (String, i64) = db
        .query_row(
            "SELECT coalesce(device,''),seen FROM bridge_pair",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .or_else(|e| {
            if e == rusqlite::Error::QueryReturnedNoRows {
                Ok(Default::default())
            } else {
                Err(e)
            }
        })?;
    let online = seen > t - 15;
    let ws = workspace(db).unwrap_or_default();
    if let Some(expected) = action.strip_prefix("confirm_identity:") {
        if !online || ws.is_empty() {
            return Err("请先连接扩展并选择工作区".into());
        }
        let updated = db.execute(
            "UPDATE bridge_identity SET confirmed=1 WHERE workspace=? AND device=? AND seen>? AND uid=? AND seen=?",
            params![ws, device, t - 300,expected.split_once(':').map(|x|x.0),expected.split_once(':').map(|x|x.1)],
        )?;
        if updated != 1 {
            return Err("请先在扩展重新识别当前小红书账号".into());
        }
    }
    if let Some(binding) = action.strip_prefix("bind_identity:") {
        let (expected, account_id) = binding.split_once(':').ok_or("请重新选择账号")?;
        if !online || ws.is_empty() {
            return Err("请先连接扩展并选择工作区".into());
        }
        let identity: (String, String, i64, bool) = db.query_row(
            "SELECT uid,nickname,seen,confirmed FROM bridge_identity WHERE workspace=? AND device=?",
            params![ws,device], |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))
        )?;
        if identity.0 != expected || !identity.3 || identity.2 <= t - 300 {
            return Err("请先在扩展重新识别并确认当前小红书账号".into());
        }
        let tx = db.unchecked_transaction()?;
        let (platform_id, alias): (String, String) = tx.query_row(
            "SELECT platform_id,alias FROM platform_accounts WHERE id=?",
            [account_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        if platform_id != "xiaohongshu" {
            return Err("只能绑定到小红书账号".into());
        }
        let duplicate: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM platform_accounts WHERE platform_id='xiaohongshu' AND uid=? AND id<>?)",
            params![identity.0,account_id],|r|r.get(0)
        )?;
        if duplicate {
            return Err("此小红书账号 ID 已绑定到其他账号记录".into());
        }
        let bound=tx.execute(
            "UPDATE platform_accounts SET uid=?1,nickname=?2,updated_at=?3 WHERE id=?4 AND (uid='' OR uid=?1)",
            params![
                identity.0,
                identity.1,
                chrono::Utc::now().to_rfc3339(),
                account_id
            ],
        )?;
        if bound != 1 {
            return Err("已有账号 ID 不匹配，无法覆盖".into());
        }
        tx.execute(
            "INSERT OR REPLACE INTO bridge_binding(workspace,device,account,uid) VALUES(?,?,?,?)",
            params![ws, device, account_id, identity.0],
        )?;
        tx.execute("INSERT INTO account_audit_logs(account_id,platform_id,account_alias,action,detail,created_at) VALUES(?1,'xiaohongshu',?2,'IDENTITY_BOUND',?3,?4)",
            params![account_id,alias,format!("从扩展确认小红书账号 ID {}",identity.0),chrono::Utc::now().to_rfc3339()])?;
        tx.commit()?;
    }
    if action == "probe" {
        if !online || ws.is_empty() {
            return Err("请先选择工作区并连接扩展".into());
        }
        db.execute(
            "INSERT INTO bridge_probe(request,workspace,device,marker,created) VALUES(?,?,?,?,?)",
            params![id(), ws, device, id(), t],
        )?;
    }
    let (verified, pending, expired): (Option<i64>, bool, bool) = db.query_row(
        "WITH probes AS (SELECT rowid, * FROM bridge_probe WHERE workspace=?1 AND device=?2)
        SELECT max(verified),coalesce(max(event IS NULL AND created>?3),0),
        coalesce((SELECT event IS NULL AND created<=?3 FROM probes ORDER BY rowid DESC LIMIT 1),0)
        FROM probes",
        params![ws, device, t - 60],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;
    let identity: Option<Value> = db
        .query_row(
            "SELECT uid,nickname,seen,confirmed FROM bridge_identity WHERE workspace=? AND device=?",
            params![ws, device],
            |row| {
                Ok(json!({
                    "uid": row.get::<_, String>(0)?,
                    "nickname": row.get::<_, String>(1)?,
                    "seen": row.get::<_, i64>(2)?,
                    "confirmed": row.get::<_, i64>(3)? != 0,
                }))
            },
        )
        .ok();
    Ok(
        json!({"operations":if identity.is_some(){jobs::status(db).ok()}else{None},"online":online,"paired":!device.is_empty(),"verified":verified,"pending":pending,"expired":expired,"identity":identity}),
    )
}

fn tick(db: &mut Connection, secret: &str, device: &str, event: &Value) -> rusqlite::Result<Value> {
    let tx = db.transaction()?;
    let t = now();
    let matched = tx.execute(
        "UPDATE bridge_pair SET device=?1,seen=?2 WHERE secret=?3
         AND (device=?1 OR (device IS NULL AND expires>?2))",
        params![device, t, secret],
    )?;
    if matched != 1 {
        return Ok(json!({"error":"revoked"}));
    }
    let ws = active_workspace(&tx)
        .ok()
        .flatten()
        .and_then(|p| p.into_os_string().into_string().ok())
        .unwrap_or_default();
    // Bind observations to the pairing without disclosing local paths.
    let scope = (!ws.is_empty()).then(|| proof(secret, &format!("workspace:{device}:{ws}")));
    let mut out = json!({"scope":scope});
    if !event.is_null() {
        let request = event["request"].as_str().unwrap_or_default();
        let eid = event["id"].as_str().unwrap_or_default();
        let marker = event["marker"].as_str().unwrap_or_default();
        let other_workspace: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM bridge_probe
             WHERE request=? AND device=? AND workspace<>?)",
            params![request, device, ws],
            |r| r.get(0),
        )?;
        if Uuid::parse_str(eid).is_err() || event["origin"] != ORIGIN || event["version"] != 1 {
            out["reject"] = json!(eid);
        } else if event["type"] == "image"
            && event["scope"] == out["scope"]
            && event["device"] == device
        {
            out["image"] = jobs::image(
                &tx,
                request,
                event["index"].as_u64().unwrap_or(u64::MAX) as usize,
            )
            .unwrap_or(Value::Null);
        } else if event["type"] == "observation" {
            jobs::receive(&tx, &ws, device, event, &mut out)?;
        } else if other_workspace {
            out["paused"] = json!(eid);
        } else if event["type"] == "identity"
            && event["platform"] == "xiaohongshu"
            && event["pageOrigin"] == "https://creator.xiaohongshu.com"
            && ((event["unavailable"] == true && event["uid"] == "")
                || event["uid"].as_str().is_some_and(|uid| {
                    uid.len() >= 5 && uid.len() <= 24 && uid.bytes().all(|b| b.is_ascii_digit())
                }))
            && event["nickname"]
                .as_str()
                .is_some_and(|name| name.len() <= 120)
        {
            let uid = event["uid"].as_str().unwrap_or_default();
            let nickname = event["nickname"].as_str().unwrap_or_default();
            let observed = event["observed"].as_i64().unwrap_or_default();
            if event["device"] != device || !event["scope"].is_string() {
                out["reject"] = json!(eid);
                out["reason"] = json!("identity_invalid");
            } else if scope.is_none() || event["scope"] != out["scope"] {
                out["paused"] = json!(eid);
            } else if tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM bridge_identity_receipt WHERE scope=? AND event=?)",
                params![scope,eid], |r| r.get::<_,bool>(0))? {
                out["ack"] = json!(eid);
            } else if observed <= (t-300)*1000 || observed >= (t+1)*1000 || tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM bridge_identity_receipt WHERE scope=? AND observed>=?)",
                params![scope,observed], |r| r.get::<_,bool>(0))? {
                out["reject"] = json!(eid);
                out["reason"] = json!("identity_stale");
            } else {
                tx.execute("INSERT INTO bridge_identity_receipt(scope,event,observed) VALUES(?,?,?)",
                    params![scope,eid,observed])?;
                let confirmed: bool = tx.query_row(
                    "INSERT INTO bridge_identity(workspace,device,uid,nickname,seen,confirmed)
                     VALUES(?1,?2,?3,?4,?5,0)
                     ON CONFLICT(workspace,device) DO UPDATE SET uid=excluded.uid,nickname=excluded.nickname,
                     seen=excluded.seen,confirmed=(bridge_identity.uid=excluded.uid AND bridge_identity.confirmed)
                     RETURNING confirmed",
                    params![ws,device,uid,nickname,observed/1000], |r| r.get(0))?;
                out["ack"] = json!(eid);
                if uid.is_empty(){
                    tx.execute("DELETE FROM bridge_identity WHERE workspace=? AND device=?",params![ws,device])?;
                }
                if !confirmed {
                    tx.execute("DELETE FROM bridge_binding WHERE workspace=? AND device=?",params![ws,device])?;
                    tx.execute("UPDATE bridge_jobs SET outcome='unknown' WHERE workspace=? AND device=? AND outcome='waiting'",params![ws,device])?;
                    out["identityChanged"] = json!(true);
                }
            }
        } else if event["type"] == "identity" {
            out["reject"] = json!(eid);
            out["reason"] = json!("identity_invalid");
        } else {
            // A replay must match the original event and keep its commit time.
            let saved = tx.execute(
                "UPDATE OR IGNORE bridge_probe SET event=?1,verified=coalesce(verified,?2)
                 WHERE request=?3 AND workspace=?4 AND device=?5 AND marker=?6
                 AND ((event IS NULL AND created>?2-86400) OR event=?1)",
                params![eid, t, request, ws, device, marker],
            )?;
            out[if saved == 1 { "ack" } else { "reject" }] = json!(eid);
        }
    }
    let mut stmt = tx.prepare(
        "SELECT request,marker FROM bridge_probe WHERE workspace=? AND device=?
         AND event IS NULL AND created>? ORDER BY rowid DESC LIMIT 1",
    )?;
    if let Some(row) = stmt.query(params![ws, device, t - 60])?.next()? {
        out["probe"] = json!({"request":row.get::<_,String>(0)?,"marker":row.get::<_,String>(1)?});
    }
    drop(stmt);
    if let Some(job) = jobs::pending(&tx, &ws, device)? {
        out["job"] = job;
    }
    tx.commit()?;
    Ok(out)
}

fn proof(secret: &str, input: &str) -> String {
    let mut mac = Hmac::<sha2_new::Sha256>::new_from_slice(secret.as_bytes()).unwrap();
    mac.update(input.as_bytes());
    mac.finalize()
        .into_bytes()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
#[cfg(test)]
#[derive(Default)]
struct DeliveryTrace {
    acknowledgments: AtomicUsize,
    pauses: AtomicUsize,
    duplicate_rejected: std::sync::atomic::AtomicBool,
    empty_after_ack: std::sync::atomic::AtomicBool,
}

fn serve(
    #[cfg(test)] trace: Option<&DeliveryTrace>,
    db: &std::sync::Mutex<Connection>,
    s: TcpStream,
) -> Result<(), Box<dyn std::error::Error>> {
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_secs(12)))?;
    s.set_write_timeout(Some(Duration::from_secs(3)))?;
    let config = tungstenite::protocol::WebSocketConfig::default()
        .max_message_size(Some(65536))
        .max_frame_size(Some(65536));
    let mut socket = tungstenite::accept_hdr_with_config(
        s,
        |req: &Request, res: Response| {
            if req.headers().get("origin").and_then(|h| h.to_str().ok()) == Some(ORIGIN)
                && req.uri().path() == "/bridge"
            {
                Ok(res)
            } else {
                let mut e = ErrorResponse::new(None);
                *e.status_mut() = tungstenite::http::StatusCode::FORBIDDEN;
                Err(e)
            }
        },
        Some(config),
    )?;

    let secret: String =
        db.lock()
            .map_err(|_| "db")?
            .query_row("SELECT secret FROM bridge_pair", [], |r| r.get(0))?;
    let nonce = id();
    socket.send(Message::text(json!({"nonce":nonce}).to_string()))?;
    let hello: Value = serde_json::from_str(socket.read()?.to_text()?)?;
    let device = Uuid::parse_str(hello["device"].as_str().ok_or("device")?)?.to_string();
    let challenge = format!(
        "{nonce}:{device}:{}",
        Uuid::parse_str(hello["salt"].as_str().ok_or("salt")?)?
    );
    if hello["proof"] != proof(&secret, &format!("client:{challenge}")) {
        return Err("auth".into());
    }
    socket.send(Message::text(
        json!({"proof":proof(&secret,&format!("server:{challenge}"))}).to_string(),
    ))?;
    loop {
        let msg: Value = serde_json::from_str(socket.read()?.to_text()?)?;
        let result = tick(
            &mut *db.lock().map_err(|_| "db")?,
            &secret,
            &device,
            &msg["event"],
        )?;
        #[cfg(test)]
        if let Some(trace) = trace {
            if msg["duplicateRejected"] == true {
                trace.duplicate_rejected.store(true, Ordering::SeqCst);
            }
            if result["paused"].is_string() {
                trace.pauses.fetch_add(1, Ordering::SeqCst);
            }
            if msg["event"].is_null() && trace.acknowledgments.load(Ordering::SeqCst) >= 2 {
                trace.empty_after_ack.store(true, Ordering::SeqCst);
            }
            if result["ack"].is_string()
                && trace.acknowledgments.fetch_add(1, Ordering::SeqCst) == 0
            {
                // Simulate transport loss after commit but before delivery.
                return Ok(());
            }
        }
        socket.send(Message::text(result.to_string()))?;
        if result["error"].is_string() {
            break;
        }
        // Drive the next heartbeat from the desktop. Background browser
        // timers can be throttled for longer than the socket read timeout.
        thread::sleep(Duration::from_millis(2500));
        socket.send(Message::text(r#"{"poll":true}"#))?;
    }
    Ok(())
}
pub(crate) struct BridgeReady(bool);
pub(crate) fn start(app: AppHandle) {
    if let Err(e) = init(&app.state::<AppState>().db.lock().unwrap()) {
        app.manage(BridgeReady(false));
        eprintln!("Bridge: {e}");
        return;
    }
    let Ok(listener) = TcpListener::bind("127.0.0.1:47631") else {
        app.manage(BridgeReady(false));
        return;
    };
    app.manage(BridgeReady(true));
    thread::spawn(move || {
        let count = Arc::new(AtomicUsize::new(0));
        for s in listener.incoming().flatten() {
            if count.load(Ordering::Relaxed) >= 6 {
                continue;
            }
            let count = count.clone();
            let app = app.clone();
            count.fetch_add(1, Ordering::Relaxed);
            thread::spawn(move || {
                let _ = serve(
                    #[cfg(test)]
                    None,
                    &app.state::<AppState>().db,
                    s,
                );
                count.fetch_sub(1, Ordering::Relaxed);
            });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(unix)]
    unsafe extern "C" {
        fn kill(pid: i32, signal: i32) -> i32;
    }

    fn stop_browser(child: &mut std::process::Child) {
        #[cfg(unix)]
        unsafe {
            // The test launches an isolated headless browser in its own
            // process group, so terminate renderer and worker children too.
            let _ = kill(-(child.id() as i32), 9);
        }
        #[cfg(not(unix))]
        let _ = child.kill();
        let _ = child.wait();
    }

    fn fixture() -> (Connection, String) {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE app_settings(key TEXT,value TEXT); INSERT INTO app_settings VALUES('workspace_path','one');").unwrap();
        init(&db).unwrap();
        let code = control(&db, "pair").unwrap()["code"]
            .as_str()
            .unwrap()
            .to_owned();
        (db, code)
    }
    fn confirm(db: &Connection) -> Result<Value, Box<dyn std::error::Error>> {
        let i = &control(db, "status")?["identity"];
        control(
            db,
            &format!(
                "confirm_identity:{}:{}",
                i["uid"].as_str().unwrap(),
                i["seen"]
            ),
        )
    }

    #[test]
    fn replay_and_workspace_isolation() {
        let (mut db, key) = fixture();
        let device = id();
        tick(&mut db, &key, &device, &Value::Null).unwrap();
        assert!(tick(&mut db, &key, &id(), &Value::Null).unwrap()["error"].is_string());
        control(&db, "probe").unwrap();
        let p = tick(&mut db, &key, &device, &Value::Null).unwrap()["probe"].clone();
        let mut event =
            json!({"id":id(),"version":1,"origin":ORIGIN,"request":p["request"],"marker":"wrong"});
        assert!(tick(&mut db, &key, &device, &event).unwrap()["reject"].is_string());
        event["marker"] = p["marker"].clone();
        db.execute("UPDATE app_settings SET value='two'", [])
            .unwrap();
        assert_eq!(
            tick(&mut db, &key, &device, &event).unwrap()["paused"],
            event["id"]
        );
        db.execute("UPDATE app_settings SET value='one'", [])
            .unwrap();
        for _ in 0..2 {
            assert_eq!(
                tick(&mut db, &key, &device, &event).unwrap()["ack"],
                event["id"]
            );
        }
        assert!(control(&db, "status").unwrap()["verified"].is_number());
        event["id"] = json!(id());
        assert!(tick(&mut db, &key, &device, &event).unwrap()["reject"].is_string());
        control(&db, "revoke").unwrap();
        assert!(tick(&mut db, &key, &device, &event).unwrap()["error"].is_string());
    }

    #[test]
    fn expired_codes_and_probes_cannot_be_reused() {
        let (mut db, key) = fixture();
        let device = id();
        db.execute("UPDATE bridge_pair SET expires=0", []).unwrap();
        assert!(tick(&mut db, &key, &device, &Value::Null).unwrap()["error"].is_string());
        let key = control(&db, "pair").unwrap()["code"]
            .as_str()
            .unwrap()
            .to_owned();
        tick(&mut db, &key, &device, &Value::Null).unwrap();
        control(&db, "probe").unwrap();
        let probe = tick(&mut db, &key, &device, &Value::Null).unwrap()["probe"].clone();
        db.execute("UPDATE bridge_probe SET created=0", []).unwrap();
        assert_eq!(control(&db, "status").unwrap()["expired"], true);
        let event = json!({"id":id(),"request":probe["request"],"marker":probe["marker"],"origin":ORIGIN,"version":1});
        assert_eq!(
            tick(&mut db, &key, &device, &event).unwrap()["reject"],
            event["id"]
        );
        assert!(control(&db, "status").unwrap()["verified"].is_null());
    }

    #[test]
    fn identity_pause_replay_order_and_expiry() {
        let (mut db, key) = fixture();
        let device = id();
        let context = tick(&mut db, &key, &device, &Value::Null).unwrap();
        let mut e = json!({"id":id(),"type":"identity","device":device,"scope":context["scope"],
            "observed":now()*1000-100,"platform":"xiaohongshu","uid":"12345","nickname":"A",
            "origin":ORIGIN,"pageOrigin":"https://creator.xiaohongshu.com","version":1});
        let first = e.clone();
        db.execute("UPDATE app_settings SET value='two'", [])
            .unwrap();
        assert_eq!(tick(&mut db, &key, &device, &e).unwrap()["paused"], e["id"]);
        assert!(control(&db, "status").unwrap()["identity"].is_null());
        db.execute("UPDATE app_settings SET value='one'", [])
            .unwrap();
        assert_eq!(tick(&mut db, &key, &device, &e).unwrap()["ack"], e["id"]);
        e["id"] = json!(id());
        e["uid"] = json!("67890");
        e["observed"] = json!(now() * 1000);
        assert_eq!(tick(&mut db, &key, &device, &e).unwrap()["ack"], e["id"]);
        confirm(&db).unwrap();
        assert_eq!(
            tick(&mut db, &key, &device, &first).unwrap()["ack"],
            first["id"]
        );
        let mut late = first.clone();
        late["id"] = json!(id());
        assert_eq!(
            tick(&mut db, &key, &device, &late).unwrap()["reason"],
            "identity_stale"
        );
        let current = control(&db, "status").unwrap();
        assert_eq!(current["identity"]["uid"], "67890");
        assert_eq!(current["identity"]["confirmed"], true);
        db.execute("UPDATE bridge_identity SET confirmed=0,seen=0", [])
            .unwrap();
        assert!(confirm(&db).is_err());
        assert!(
            !db.query_row("SELECT confirmed FROM bridge_identity", [], |r| r
                .get::<_, bool>(0))
                .unwrap()
        );
    }

    #[test]
    fn identity_events_require_page_origin_and_account_confirmation() {
        let (mut db, key) = fixture();
        let device = id();
        let context = tick(&mut db, &key, &device, &Value::Null).unwrap();
        let mut event = json!({
            "scope":context["scope"],"device":device,"observed":now()*1000-100,
            "id": id(), "type": "identity", "platform": "xiaohongshu",
            "uid": "11569759933", "nickname": "AlkaidSTART",
            "origin": ORIGIN, "pageOrigin": "https://creator.xiaohongshu.com",
            "version": 1
        });
        assert_eq!(
            tick(&mut db, &key, &device, &event).unwrap()["ack"],
            event["id"]
        );
        assert_eq!(
            control(&db, "status").unwrap()["identity"]["confirmed"],
            false
        );
        event["id"] = json!(id());
        event["observed"] = json!(event["observed"].as_i64().unwrap() + 1);
        tick(&mut db, &key, &device, &event).unwrap();
        assert_eq!(
            control(&db, "status").unwrap()["identity"]["confirmed"],
            false
        );
        confirm(&db).unwrap();
        assert_eq!(
            control(&db, "status").unwrap()["identity"]["confirmed"],
            true
        );

        event["id"] = json!(id());
        event["observed"] = json!(event["observed"].as_i64().unwrap() + 1);
        tick(&mut db, &key, &device, &event).unwrap();
        assert_eq!(
            control(&db, "status").unwrap()["identity"]["confirmed"],
            true
        );

        event["id"] = json!(id());
        event["observed"] = json!(event["observed"].as_i64().unwrap() + 1);
        event["uid"] = json!("98765432109");
        tick(&mut db, &key, &device, &event).unwrap();
        assert_eq!(
            control(&db, "status").unwrap()["identity"]["confirmed"],
            false
        );

        event["id"] = json!(id());
        event["observed"] = json!(event["observed"].as_i64().unwrap() + 1);
        event["pageOrigin"] = json!("https://example.com");
        let rejected = tick(&mut db, &key, &device, &event).unwrap();
        assert_eq!(rejected["reject"], event["id"]);
        assert_eq!(rejected["reason"], "identity_invalid");
    }

    #[test]
    fn binding_identity_requires_confirmed_xiaohongshu_account() {
        let (mut db, key) = fixture();
        db.execute_batch("CREATE TABLE platform_accounts(id TEXT PRIMARY KEY,platform_id TEXT,alias TEXT,nickname TEXT DEFAULT '',uid TEXT DEFAULT '',updated_at TEXT); CREATE TABLE account_audit_logs(account_id TEXT,platform_id TEXT,account_alias TEXT,action TEXT,detail TEXT,created_at TEXT); INSERT INTO platform_accounts(id,platform_id,alias) VALUES('account-1','xiaohongshu','主账号');")
            .unwrap();
        let device = id();
        let context = tick(&mut db, &key, &device, &Value::Null).unwrap();
        let event = json!({
            "scope":context["scope"],"device":device,"observed":now()*1000-100,
            "id": id(), "type": "identity", "platform": "xiaohongshu",
            "uid": "11569759933", "nickname": "AlkaidSTART",
            "origin": ORIGIN, "pageOrigin": "https://creator.xiaohongshu.com", "version": 1
        });
        tick(&mut db, &key, &device, &event).unwrap();
        assert!(control(&db, "bind_identity:11569759933:account-1").is_err());
        confirm(&db).unwrap();
        control(&db, "bind_identity:11569759933:account-1").unwrap();
        let (uid, nickname): (String, String) = db
            .query_row(
                "SELECT uid,nickname FROM platform_accounts WHERE id='account-1'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!(uid, "11569759933");
        assert_eq!(nickname, "AlkaidSTART");
        assert_eq!(
            db.query_row("SELECT count(*) FROM account_audit_logs", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }

    #[test]
    #[ignore = "requires an isolated Chromium executable with unpacked extension support"]
    fn browser_roundtrip() {
        exercise_browser(false);
    }

    #[test]
    #[ignore = "requires an isolated Chromium executable with unpacked extension support"]
    fn browser_restart() {
        exercise_browser(true);
    }

    fn exercise_browser(restart: bool) {
        use std::{
            fs,
            process::{Command, Stdio},
            sync::Mutex,
        };
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let (db, code) = fixture();
        let db = Arc::new(Mutex::new(db));
        let dir = tempfile::tempdir().unwrap();
        let browser = std::env::var("BRIDGE_BROWSER").unwrap();
        let edge_restart = restart
            && std::path::Path::new(&browser)
                .file_name()
                .is_some_and(|name| name.to_string_lossy().to_ascii_lowercase().contains("edge"));
        if edge_restart {
            // Edge disables unpacked extensions on restart without developer mode.
            assert!(
                Command::new("node")
                    .arg("tests/edge_profile.mjs")
                    .arg(dir.path().join("profile"))
                    .status()
                    .unwrap()
                    .success()
            );
        }
        let ext = dir.path().canonicalize().unwrap().join("extension");
        fs::create_dir(&ext).unwrap();
        for file in fs::read_dir("../browser-extension").unwrap().flatten() {
            if file.path().is_file() {
                fs::copy(file.path(), ext.join(file.file_name())).unwrap();
            }
        }
        let worker = ext.join("worker.js");
        let script = fs::read_to_string(&worker).unwrap().replace(
            "127.0.0.1:47631",
            &listener.local_addr().unwrap().to_string(),
        );
        if restart {
            fs::write(worker, script).unwrap();
        } else {
            // Send the same marker from a second tab before letting the target reply.
            let probe = ext.join("probe.js");
            let source = fs::read_to_string(&probe).unwrap();
            let original = source.trim_end().strip_suffix("check();").unwrap();
            let duplicate_test = r#"
async function compareTabs() {
  const tab = await chrome.tabs.getCurrent();
  const marker = location.hash.slice(1);
  const store = chrome.storage.local;
  for (let attempt = 0; attempt < 50; attempt++) {
    const data = await store.get(null);
    const entry = Object.entries(data).find(([k,v]) => k.startsWith("tab:") && v.marker === marker);
    if (entry) {
      if (entry[1].tab !== tab.id) {
        const accepted = await chrome.runtime.sendMessage({marker});
        const queued = await store.get("event:" + entry[1].request);
        await store.set({duplicateRejected: accepted === false && !Object.keys(queued).length});
        return;
      }
      if (data.duplicateRejected === true) return check();
      if (!data.copyOpened) {
        await store.set({copyOpened:true});
        await chrome.tabs.create({url:location.href,active:false});
      }
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}
compareTabs();
"#;
            fs::write(probe, format!("{original}\n{duplicate_test}")).unwrap();
            fs::write(
                worker,
                script.replace(
                    "JSON.stringify({ event })",
                    "JSON.stringify({ event, duplicateRejected: data.duplicateRejected })",
                ),
            )
            .unwrap();
        }
        // Instrument only the temporary copy. Pair through the popup and
        // drive a dropped ACK through the normal reconnect path.
        use std::io::Write;
        let append = |name: &str, js: &str| {
            let mut file = fs::OpenOptions::new()
                .append(true)
                .open(ext.join(name))
                .unwrap();
            writeln!(file, "\n{js}").unwrap();
        };
        let replacement = id();
        assert!(control(&db.lock().unwrap(), "probe").is_err());
        append(
            "popup.js",
            &format!(
                r#"
async function pairWhenReady(label, code) {{
  await refresh();
  const data = await chrome.storage.local.get(null);
  if (statusText.textContent !== label || connectButton.disabled || data.secret || data.device) return;
  codeInput.value = code;
  connectButton.click();
}}
chrome.storage.onChanged.addListener(changes => {{
  if (changes.revoked?.newValue) pairWhenReady("配对已撤销", "{replacement}");
}});
pairWhenReady("尚未配对", "{code}");
"#
            ),
        );
        append(
            "worker.js",
            r#"
        chrome.storage.local.get(null).then(d=>{
          if (d.device || d.revoked) return;
          chrome.tabs.create({url:chrome.runtime.getURL('popup.html')});
        });
        "#,
        );
        let launch = |url: &str| {
            let mut command = Command::new(&browser);
            if edge_restart {
                // Match Playwright's temporary profile keychain on both launches.
                command.args(["--use-mock-keychain", "--password-store=basic"]);
            }
            command
                .args([
                    "--headless=new",
                    "--disable-logging",
                    "--log-level=3",
                    "--no-first-run",
                    "--no-default-browser-check",
                    &format!("--user-data-dir={}", dir.path().join("profile").display()),
                    &format!("--load-extension={}", ext.display()),
                    url,
                ])
                .stdout(Stdio::null())
                .stderr(Stdio::null());
            #[cfg(unix)]
            {
                use std::os::unix::process::CommandExt;
                command.process_group(0);
            }
            command.spawn().unwrap()
        };
        let mut child = launch("about:blank");
        let trace = Arc::new(DeliveryTrace::default());
        let connections = Arc::new(AtomicUsize::new(0));
        let mut requested = false;
        let mut verified = false;
        let mut restarted = false;
        let mut switched_back = false;
        let mut original = None;
        let mut revoked = false;
        for _ in 0..450 {
            if restart && !restarted && trace.acknowledgments.load(Ordering::SeqCst) == 1 {
                // Allow Chromium to flush the profile and release its singleton lock.
                #[cfg(unix)]
                unsafe {
                    kill(child.id() as i32, 15);
                    for _ in 0..100 {
                        if child.try_wait().unwrap().is_some() {
                            break;
                        }
                        thread::sleep(Duration::from_millis(50));
                    }
                }
                if child.try_wait().unwrap().is_none() {
                    stop_browser(&mut child);
                }
                while listener.accept().is_ok() {}
                // Exercise the real heartbeat timeout with the browser closed.
                for _ in 0..200 {
                    if control(&db.lock().unwrap(), "status").unwrap()["online"] == false {
                        break;
                    }
                    thread::sleep(Duration::from_millis(100));
                }
                let lock = db.lock().unwrap();
                let offline = control(&lock, "status").unwrap();
                assert_eq!(offline["online"], false);
                assert_eq!(offline["paired"], true);
                assert!(control(&lock, "probe").is_err());
                original = Some(offline["verified"].clone());
                lock.execute("UPDATE app_settings SET value='two'", [])
                    .unwrap();
                drop(lock);
                child = launch("about:blank");
                restarted = true;
            }
            if let Ok((socket, _)) = listener.accept() {
                connections.fetch_add(1, Ordering::SeqCst);
                let conn = db.clone();
                let delivery = trace.clone();
                thread::spawn(move || {
                    if let Err(e) = serve(Some(&delivery), &conn, socket) {
                        eprintln!("{e}")
                    }
                });
            }
            let lock = db.lock().unwrap();
            let status = control(&lock, "status").unwrap();
            if !requested && status["online"] == true {
                control(&lock, "probe").unwrap();
                requested = true;
            }
            if restarted && !switched_back && trace.pauses.load(Ordering::SeqCst) > 0 {
                assert!(status["verified"].is_null());
                assert_eq!(trace.acknowledgments.load(Ordering::SeqCst), 1);
                lock.execute("UPDATE app_settings SET value='one'", [])
                    .unwrap();
                switched_back = true;
            }
            if revoked && status["online"] == true {
                assert!(status["verified"].is_null());
                verified = true;
                break;
            }
            if (!restart || switched_back)
                && status["verified"].is_number()
                && (restart || trace.duplicate_rejected.load(Ordering::SeqCst))
                && trace.empty_after_ack.load(Ordering::SeqCst)
                && connections.load(Ordering::SeqCst) >= 2
            {
                if let Some(ref timestamp) = original {
                    assert_eq!(timestamp, &status["verified"]);
                }
                if restart {
                    verified = true;
                    break;
                }
                let unpaired = control(&lock, "revoke").unwrap();
                assert_eq!(unpaired["paired"], false);
                assert!(control(&lock, "probe").is_err());
                // Prearrange the second code so the temporary popup can exercise re-pairing.
                control(&lock, "pair").unwrap();
                lock.execute("UPDATE bridge_pair SET secret=?", [&replacement])
                    .unwrap();
                revoked = true;
            }
            drop(lock);
            thread::sleep(Duration::from_millis(100));
        }
        stop_browser(&mut child);
        assert!(
            verified && trace.acknowledgments.load(Ordering::SeqCst) == 2,
            "connected={requested}, revoked={revoked}, restarted={restarted}, switched_back={switched_back}, connections={}, ack attempts={}",
            connections.load(Ordering::SeqCst),
            trace.acknowledgments.load(Ordering::SeqCst)
        );
    }
}
