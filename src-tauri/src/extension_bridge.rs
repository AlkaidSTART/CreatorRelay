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
    db.execute_batch("CREATE TABLE IF NOT EXISTS bridge_runtime(slot INTEGER PRIMARY KEY,device TEXT,capable INTEGER,request TEXT,stage TEXT);")?;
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
        if !db.query_row("SELECT EXISTS(SELECT 1 FROM bridge_runtime r JOIN bridge_pair p ON p.device=r.device WHERE r.capable=1 AND p.seen>?)",[t-15],|r|r.get::<_,bool>(0))? {
            return Err("请连接并重新加载 CreatorRelay Bridge 0.2.1 或兼容新版，使用 Mac Chrome 或 Edge".into());
        }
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
    let mut q=db.prepare("SELECT j.task,j.request,j.created,j.outcome,r.stage FROM bridge_jobs j LEFT JOIN bridge_runtime r ON r.device=j.device AND r.request=j.request WHERE j.workspace=? AND j.device=? AND j.operation='compose' AND j.rowid=(SELECT max(b.rowid) FROM bridge_jobs b WHERE b.task=j.task AND b.workspace=j.workspace AND b.operation='compose') ORDER BY j.rowid DESC")?;
    let uploads=q.query_map(params![ws,device],|r|{
        let expired=r.get::<_,i64>(2)?+300<=t;
        let state=r.get::<_,String>(3)?;
        Ok(json!({"task":r.get::<_,String>(0)?,"request":r.get::<_,String>(1)?,"state":if state=="waiting" && expired {"timeout"} else {&state},"stage":r.get::<_,Option<String>>(4)?}))
    })?.collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(
        json!({"uploads":uploads,"operations":if identity.is_some(){jobs::status(db).ok()}else{None},"online":online,"paired":!device.is_empty(),"verified":verified,"pending":pending,"expired":expired,"identity":identity}),
    )
}

#[cfg(test)]
fn tick(db: &mut Connection, secret: &str, device: &str, event: &Value) -> rusqlite::Result<Value> {
    heartbeat(db, secret, device, &json!({"event":event}))
}
fn heartbeat(
    db: &mut Connection,
    secret: &str,
    device: &str,
    msg: &Value,
) -> rusqlite::Result<Value> {
    let event = &msg["event"];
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
    let progress = &msg["progress"];
    tx.execute(
        "INSERT OR REPLACE INTO bridge_runtime VALUES(1,?,?,?,?)",
        params![
            device,
            msg["composeProtocol"] == 1,
            progress["request"].as_str().filter(|x| x.len() == 36),
            progress["stage"].as_str().filter(|x| x.len() <= 180)
        ],
    )?;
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
        let result = heartbeat(&mut *db.lock().map_err(|_| "db")?, &secret, &device, &msg)?;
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
mod tests;
