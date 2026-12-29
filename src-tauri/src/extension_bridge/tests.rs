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
                "JSON.stringify({ event: event || pull })",
                "JSON.stringify({ event: event || pull, duplicateRejected: data.duplicateRejected })",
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
