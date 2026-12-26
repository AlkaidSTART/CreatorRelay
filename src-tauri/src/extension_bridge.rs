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
    db.execute_batch("CREATE TABLE IF NOT EXISTS bridge_pair(slot INTEGER PRIMARY KEY CHECK(slot=1),secret TEXT,expires INTEGER,device TEXT,seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS bridge_probe(request TEXT PRIMARY KEY,workspace TEXT,device TEXT,marker TEXT,created INTEGER,event TEXT UNIQUE,verified INTEGER);")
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
    Ok(
        json!({"online":online,"paired":!device.is_empty(),"verified":verified,"pending":pending,"expired":expired}),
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
    let mut out = json!({});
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
        } else if other_workspace {
            out["paused"] = json!(eid);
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
fn serve(
    #[cfg(test)] acknowledgments: Option<&AtomicUsize>,
    db: &std::sync::Mutex<Connection>,
    s: TcpStream,
) -> Result<(), Box<dyn std::error::Error>> {
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_secs(12)))?;
    s.set_write_timeout(Some(Duration::from_secs(3)))?;
    let config = tungstenite::protocol::WebSocketConfig::default()
        .max_message_size(Some(4096))
        .max_frame_size(Some(4096));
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
        if let Some(count) = acknowledgments {
            if result["ack"].is_string() && count.fetch_add(1, Ordering::SeqCst) == 0 {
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
    #[ignore = "requires an isolated Chromium executable with unpacked extension support"]
    fn browser_roundtrip() {
        use std::{fs, process::Command, sync::Mutex};
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        listener.set_nonblocking(true).unwrap();
        let (db, code) = fixture();
        let db = Arc::new(Mutex::new(db));
        let dir = tempfile::tempdir().unwrap();
        let ext = dir.path().join("extension");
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
        fs::write(worker, script).unwrap();
        // Instrument only the temporary copy. Pair through the popup and
        // restart the worker once an event has reached persistent storage.
        use std::io::Write;
        let append = |name: &str, js: &str| {
            let mut file = fs::OpenOptions::new()
                .append(true)
                .open(ext.join(name))
                .unwrap();
            writeln!(file, "\n{js}").unwrap();
        };
        append(
            "popup.js",
            &format!(
                "if (!location.hash) {{document.querySelector('input').value='{code}';document.querySelector('button').click();}}"
            ),
        );
        append(
            "worker.js",
            r#"
        chrome.storage.local.get(null).then(d=>{
          console.log("BRIDGE boot paired="+!!d.device+" events="+Object.keys(d).filter(k=>k.startsWith("event:")).length);
          if(!d.device) chrome.tabs.create({url:chrome.runtime.getURL('popup.html')});
        });
        "#,
        );
        let launch = |url: &str| {
            Command::new(std::env::var("BRIDGE_BROWSER").unwrap())
                .args([
                    "--headless=new",
                    "--enable-logging=stderr",
                    "--no-first-run",
                    "--no-default-browser-check",
                    &format!("--user-data-dir={}", dir.path().join("profile").display()),
                    &format!("--load-extension={}", ext.display()),
                    url,
                ])
                .spawn()
                .unwrap()
        };
        let mut child = launch("about:blank");
        let mut restarted = false;
        let acks = Arc::new(AtomicUsize::new(0));
        let mut requested = false;
        let mut verified = false;
        for _ in 0..600 {
            if !restarted && acks.load(Ordering::SeqCst) == 1 {
                child.kill().unwrap();
                child.wait().unwrap();
                thread::sleep(Duration::from_millis(500));
                child = launch(&format!("{ORIGIN}/popup.html#resume"));
                restarted = true;
            }
            if let Ok((socket, _)) = listener.accept() {
                let conn = db.clone();
                let count = acks.clone();
                thread::spawn(move || {
                    if let Err(e) = serve(Some(&count), &conn, socket) {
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
            if status["verified"].is_number() && acks.load(Ordering::SeqCst) >= 2 {
                verified = true;
                break;
            }
            drop(lock);
            thread::sleep(Duration::from_millis(100));
        }
        let _ = child.kill();
        let _ = child.wait();
        assert!(
            verified && restarted,
            "connected={requested}, ack attempts={acks:?}"
        );
    }
}
