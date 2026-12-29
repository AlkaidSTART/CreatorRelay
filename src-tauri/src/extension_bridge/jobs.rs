//! Single-use, user-approved observations. No navigation, script or submit primitive.
use super::{id, now, proof, workspace};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashSet};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
pub(super) fn init(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS bridge_binding(
        workspace TEXT NOT NULL,device TEXT NOT NULL,account TEXT NOT NULL,uid TEXT NOT NULL,
        PRIMARY KEY(workspace,device));
        CREATE TABLE IF NOT EXISTS bridge_jobs(
        request TEXT PRIMARY KEY, workspace TEXT NOT NULL, device TEXT NOT NULL, uid TEXT NOT NULL,
        account TEXT NOT NULL, operation TEXT NOT NULL, task TEXT NOT NULL, version TEXT NOT NULL,
        note TEXT NOT NULL, page INTEGER NOT NULL, created INTEGER NOT NULL,
        event TEXT UNIQUE, outcome TEXT NOT NULL DEFAULT 'waiting', next_page INTEGER);
        CREATE INDEX IF NOT EXISTS bridge_jobs_owner ON bridge_jobs(workspace,device,account,created);")
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Input {
    target: String,
    account_id: String,
    operation: String,
    #[serde(default)]
    task_id: String,
    #[serde(default)]
    version: String,
    #[serde(default)]
    note_id: String,
    #[serde(default)]
    page: i64,
}

struct Owner {
    ws: String,
    device: String,
    uid: String,
    account: String,
    alias: String,
    target: String,
}
fn owner(db: &Connection) -> Result<Owner> {
    bound_owner(db, false)
}

// Desktop uploads require a confirmed binding. The extension re-reads the live
// UID before fetching images, before upload and before accepting a receipt.
fn bound_owner(db: &Connection, compose: bool) -> Result<Owner> {
    // It does not grant platform API access or change platform session status.
    let ws = workspace(db)?;
    if ws.is_empty() {
        return Err("请先选择工作区".into());
    }
    let (secret, device, uid, account, alias): (String, String, String, String, String) = db
        .query_row(
            "SELECT p.secret,p.device,i.uid,a.id,a.alias FROM bridge_pair p
         JOIN bridge_identity i ON i.device=p.device AND i.workspace=?1
         JOIN platform_accounts a ON a.uid=i.uid AND a.platform_id='xiaohongshu'
         JOIN bridge_binding grant_row ON grant_row.workspace=i.workspace AND grant_row.device=i.device AND grant_row.uid=i.uid AND grant_row.account=a.id
         WHERE p.seen>?2-15 AND (?3 OR i.seen>?2-300) AND i.confirmed=1 AND a.enabled=1
         AND a.status<>'DISABLED' AND EXISTS(SELECT 1 FROM bridge_probe b WHERE b.workspace=?1
         AND b.device=p.device AND b.verified IS NOT NULL)",
            params![ws, now(),compose],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .optional()?
        .ok_or("请验证测试页，并在五分钟内识别、确认和绑定已启用的有效小红书账号")?;
    let target = proof(
        &secret,
        &json!(["target", ws, device, uid, account]).to_string(),
    );
    Ok(Owner {
        ws,
        device,
        uid,
        account,
        alias,
        target,
    })
}

const MANUAL: &str = "platform_id='xiaohongshu' AND account_id=?1 AND status='NEEDS_MANUAL_ACTION' AND is_paused=0 AND execution_mode='manual'";
fn valid_id(s: &str) -> bool {
    s.len() == 24
        && s.bytes()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}

pub(crate) fn status(db: &Connection) -> Result<Value> {
    let o = owner(db)?;
    let mut tasks=db.prepare(&format!("SELECT id,content_version,external_id,title FROM publish_tasks WHERE {MANUAL} ORDER BY updated_at DESC"))?;
    let tasks=tasks.query_map([&o.account],|r|Ok(json!({"id":r.get::<_,String>(0)?,"version":r.get::<_,String>(1)?,"noteId":r.get::<_,Option<String>>(2)?,"title":r.get::<_,String>(3)?})))?.collect::<rusqlite::Result<Vec<_>>>()?;
    let mut stmt=db.prepare("SELECT request,operation,task,page,CASE WHEN outcome='waiting' AND created<=?4-300 THEN 'unknown' ELSE outcome END,next_page FROM bridge_jobs WHERE workspace=?1 AND device=?2 AND account=?3 ORDER BY rowid DESC LIMIT 10")?;
    let recent=stmt.query_map(params![o.ws,o.device,o.account,now()],|r|Ok(json!({"request":r.get::<_,String>(0)?,"operation":r.get::<_,String>(1)?,"taskId":r.get::<_,String>(2)?,"page":r.get::<_,i64>(3)?,"outcome":r.get::<_,String>(4)?,"nextPage":r.get::<_,Option<i64>>(5)?})))?.collect::<rusqlite::Result<Vec<_>>>()?;
    let next:Option<i64>=db.query_row("SELECT coalesce(next_page,1) FROM bridge_jobs WHERE workspace=? AND account=? AND outcome='synced' ORDER BY rowid DESC LIMIT 1",params![o.ws,o.account],|r|r.get(0)).optional()?;
    Ok(
        json!({"target":o.target,"accountId":o.account,"alias":o.alias,"tasks":tasks,"recent":recent,"page":next.unwrap_or(1)}),
    )
}

fn verify_task(db: &Connection, o: &Owner, task: &str, version: &str, note: &str) -> Result<()> {
    let current:bool=db.query_row(&format!("SELECT EXISTS(SELECT 1 FROM publish_tasks WHERE {MANUAL}
        AND id=?2 AND content_version=?3 AND (external_id IS NULL OR external_id='' OR external_id=?4)
        AND NOT EXISTS(SELECT 1 FROM publish_tasks other WHERE other.account_id=?1 AND other.id<>?2 AND other.external_id=?4 AND ?4<>''))"),
        params![o.account,task,version,note],|r|r.get(0))?;
    if !current {
        return Err("任务、作品 ID、账号或稿件版本不匹配".into());
    }
    crate::operations::check_manual_snapshot(db, o.ws.as_ref(), task)?;
    Ok(())
}

pub(super) fn compose(db: &Connection, args: &Value) -> Result<Value> {
    let o = bound_owner(db, true)?;
    let task = args["taskId"].as_str().ok_or("task")?;
    let version = args["version"].as_str().ok_or("version")?;
    verify_task(db, &o, task, version, "")?;
    crate::operations::image_post(db, o.ws.as_ref(), task, None)?;
    let tx = db.unchecked_transaction()?;
    if tx.query_row("SELECT EXISTS(SELECT 1 FROM bridge_jobs WHERE workspace=? AND device=? AND outcome='waiting' AND created>?)",params![o.ws,o.device,now()-300],|r|r.get::<_,bool>(0))?{
        return Err("扩展已有进行中的请求，请勿重复上传".into())
    }
    if let Some(previous) = args["retryAfterCheck"].as_str() {
        if tx.execute("UPDATE bridge_jobs SET outcome='superseded' WHERE request=? AND workspace=? AND device=? AND account=? AND task=? AND version=? AND operation='compose' AND outcome='waiting' AND created<=? AND event IS NULL",params![previous,o.ws,o.device,o.account,task,version,now()-300])? != 1 {
            return Err("请求状态已变化，请重新核对".into());
        }
    }
    if tx.query_row("SELECT EXISTS(SELECT 1 FROM bridge_jobs WHERE workspace=? AND task=? AND operation='compose' AND outcome IN ('review','unknown','rejected','waiting'))",params![o.ws,task],|r|r.get::<_,bool>(0))?{
        return Err("上次发布结果尚未核实，请先核对小红书作品，避免重复上传".into())
    }
    let req = id();
    tx.execute("INSERT INTO bridge_jobs(request,workspace,device,uid,account,operation,task,version,note,page,created) VALUES(?,?,?,?,?,'compose',?,?,'',0,?)",params![req,o.ws,o.device,o.uid,o.account,task,version,now()])?;
    update_task(
        &tx,
        task,
        "compose",
        "等待扩展接收图文请求，五分钟内未收到结果请核对小红书",
        &chrono::Utc::now().to_rfc3339(),
    )?;
    tx.commit()?;
    Ok(json!({"request":req}))
}

pub(super) fn image(db: &Connection, req: &str, index: usize) -> Result<Value> {
    let o = bound_owner(db, true)?;
    let (task,version):(String,String)=db.query_row("SELECT task,version FROM bridge_jobs WHERE request=? AND workspace=? AND device=? AND account=? AND uid=? AND operation='compose' AND outcome='waiting' AND created>?",params![req,o.ws,o.device,o.account,o.uid,now()-300],|r|Ok((r.get(0)?,r.get(1)?)))?;
    verify_task(db, &o, &task, &version, "")?;
    Ok(crate::operations::image_post(
        db,
        o.ws.as_ref(),
        &task,
        Some(index),
    )?)
}

pub(crate) fn request(db: &Connection, args: &Value, commit: bool) -> Result<Value> {
    let input: Input = serde_json::from_value(args.clone())?;
    let o = owner(db)?;
    if input.target != o.target || input.account_id != o.account {
        return Err("账号或工作区已变化，请重新预览".into());
    }
    let op = input.operation.as_str();
    match op {
        "sync"
            if (1..=10000).contains(&input.page)
                && input.task_id.is_empty()
                && input.version.is_empty()
                && input.note_id.is_empty() => {}
        "fill" | "draft" | "reconcile"
            if input.page == 0
                && !input.task_id.is_empty()
                && !input.version.is_empty()
                && (if op == "reconcile" {
                    valid_id(&input.note_id)
                } else {
                    input.note_id.is_empty()
                }) =>
        {
            verify_task(db, &o, &input.task_id, &input.version, &input.note_id)?;
        }
        _ => return Err("请选择作品页码或人工任务，核对提交结果需要准确的 24 位作品 ID".into()),
    }
    let mut details = json!({"account":o.alias,"operation":op,"page":input.page,"taskId":input.task_id,"noteId":input.note_id,"version":input.version});
    if !commit {
        return Ok(details);
    }
    if op == "fill" {
        let (title, body): (String, String) = db.query_row(
            "SELECT title,body FROM publish_tasks WHERE id=? AND account_id=? AND content_version=? AND status='NEEDS_MANUAL_ACTION' AND is_paused=0",
            params![input.task_id,o.account,input.version],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        if title.trim().is_empty() || body.trim().is_empty() {
            return Err("任务标题或正文为空，未创建填稿请求".into());
        }
        if title.len() + body.len() > 50_000 {
            return Err("任务内容过长，未创建填稿请求".into());
        }
    }
    let tx = db.unchecked_transaction()?;
    let request = id();
    if tx.query_row("SELECT EXISTS(SELECT 1 FROM bridge_jobs WHERE workspace=? AND device=? AND operation='compose' AND outcome='waiting' AND created>?)", params![o.ws,o.device,now()-300],|r|r.get::<_,bool>(0))?{
        return Err("小红书发布回传进行中，请稍后再试".into())
    }
    tx.execute("UPDATE bridge_jobs SET outcome='unknown' WHERE workspace=? AND device=? AND outcome='waiting'",params![o.ws,o.device])?;
    tx.execute("INSERT INTO bridge_jobs(request,workspace,device,uid,account,operation,task,version,note,page,created)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)",params![request,o.ws,o.device,o.uid,o.account,op,input.task_id,input.version,input.note_id,input.page,now()])?;
    let stamp = chrono::Utc::now().to_rfc3339();
    if op == "reconcile" && !tx.query_row("SELECT EXISTS(SELECT 1 FROM bridge_jobs WHERE task=? AND outcome IN ('submitted','review','public'))",[&input.task_id],|r|r.get::<_,bool>(0))? {
        update_task(
            &tx,
            &input.task_id,
            "unknown",
            "浏览器结果未知，请按作品 ID 核对或转人工，勿重复发布",
            &stamp,
        )?;
    }
    tx.execute("INSERT INTO account_audit_logs(account_id,platform_id,account_alias,action,detail,created_at)
        VALUES(?,'xiaohongshu',?,'BROWSER_REQUEST',?,?)",params![o.account,o.alias,format!("{op} {request}"),stamp])?;
    tx.commit()?;
    details["request"] = json!(request);
    details["outcome"] = json!("waiting");
    Ok(details)
}

fn update_task(
    db: &Connection,
    task: &str,
    outcome: &str,
    message: &str,
    stamp: &str,
) -> Result<()> {
    db.execute(
        "UPDATE publish_tasks SET next_action=?,updated_at=? WHERE id=?",
        params![message, stamp, task],
    )?;
    db.execute(
        "INSERT INTO publish_task_events(task_id,action,detail,created_at) VALUES(?,?,?,?)",
        params![
            task,
            format!("BROWSER_{}", outcome.to_uppercase()),
            message,
            stamp
        ],
    )?;
    Ok(())
}

pub(super) fn pending(db: &Connection, ws: &str, device: &str) -> rusqlite::Result<Option<Value>> {
    let row: Option<(String, String, String, String, i64, i64, String, String, String)> = db
        .query_row(
            "SELECT request,operation,uid,note,page,created,task,version,account FROM bridge_jobs
             WHERE workspace=? AND device=? AND outcome='waiting' AND created>? ORDER BY rowid DESC LIMIT 1",
            params![ws,device,now()-300],
            |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?,r.get(6)?,r.get(7)?,r.get(8)?)),
        )
        .optional()?;
    let Some((request, operation, uid, note, page, created, task, version, account)) = row else {
        return Ok(None);
    };
    let mut job = json!({"request":request,"operation":operation,"uid":uid,"noteId":note,"page":page,"expires":created+300});
    if operation == "compose" {
        let post = (|| -> Result<Value> {
            let o = bound_owner(db, true)?;
            if o.account != account || o.uid != uid || o.device != device || o.ws != ws {
                return Err("账号变化".into());
            }
            verify_task(db, &o, &task, &version, "")?;
            Ok(crate::operations::image_post(db, ws.as_ref(), &task, None)?)
        })();
        let Ok(post) = post else {
            db.execute(
                "UPDATE bridge_jobs SET outcome='unknown' WHERE request=?",
                [request],
            )?;
            return Ok(None);
        };
        job["post"] = post;
    }
    if operation == "fill" {
        let current: Option<(String, String)> = db
            .query_row(
                "SELECT title,body FROM publish_tasks WHERE id=? AND content_version=? AND account_id=?
                 AND status='NEEDS_MANUAL_ACTION' AND is_paused=0",
                params![task,version,account],
                |r| Ok((r.get(0)?,r.get(1)?)),
            )
            .optional()?;
        let Some((title, body)) = current else {
            db.execute(
                "UPDATE bridge_jobs SET outcome='unknown' WHERE request=? AND workspace=? AND device=? AND outcome='waiting'",
                params![request,ws,device],
            )?;
            return Ok(None);
        };
        job["title"] = json!(title);
        job["body"] = json!(body);
    }
    Ok(Some(job))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Work {
    id: String,
    title: String,
    kind: String,
    published_at: String,
    metrics: BTreeMap<String, u64>,
}

fn sync(db: &Connection, o: &Owner, items: &Value, stamp: &str) -> Result<()> {
    let rows: Vec<Work> = serde_json::from_value(items.clone())?;
    let mut ids = HashSet::new();
    if rows.len() > 50 {
        return Err("过多作品".into());
    }
    for w in rows {
        let published = chrono::DateTime::parse_from_rfc3339(&w.published_at)?;
        if !valid_id(&w.id)
            || !ids.insert(w.id.clone())
            || w.title.trim().is_empty()
            || w.title.chars().count() > 120
            || !matches!(w.kind.as_str(), "imageText" | "video")
            || published.timestamp() > now() + 60
            || published.timestamp() < 0
        {
            return Err("作品信息不完整".into());
        }
        let url = format!("https://www.xiaohongshu.com/explore/{}", w.id);
        let key = format!("sync:xiaohongshu:{}:{}", o.account, w.id);
        let work:String=db.query_row("INSERT INTO external_works(id,source_key,account_id,platform_id,platform_name,account_alias,external_id,title,content_kind,original_content_type,url,published_at,source,synced_at,created_at,updated_at)
            VALUES(?1,?2,?3,'xiaohongshu','小红书',?4,?5,?6,?7,?7,?8,?9,'browser',?10,?10,?10)
            ON CONFLICT(platform_id,account_id,external_id) DO UPDATE SET title=excluded.title,content_kind=excluded.content_kind,
            url=excluded.url,published_at=excluded.published_at,source='browser',synced_at=excluded.synced_at,updated_at=excluded.updated_at
            WHERE julianday(excluded.synced_at)>=julianday(external_works.synced_at) RETURNING id",
            params![id(),key,o.account,o.alias,w.id,w.title,w.kind,url,published.to_rfc3339(),stamp],|r|r.get(0))?;
        for (name, count) in w.metrics {
            if !matches!(
                name.as_str(),
                "view_count" | "liked_count" | "comment_count" | "collected_count" | "share_count"
            ) || count > 9_007_199_254_740_991
            {
                return Err("指标无效".into());
            }
            db.execute("INSERT INTO metric_snapshots(id,work_id,metric_name,metric_definition,unit,value,captured_at,snapshot_day,source)
                VALUES(?1,?2,?3,'小红书笔记管理可见累计值','次',?4,?5,substr(?5,1,10),'browser')
                ON CONFLICT(work_id,metric_name,snapshot_day) DO UPDATE SET value=excluded.value,captured_at=excluded.captured_at,
                source=excluded.source,metric_definition=excluded.metric_definition,unit=excluded.unit,canonical_key=NULL,comparable=0
                WHERE julianday(excluded.captured_at)>=julianday(metric_snapshots.captured_at)",params![id(),work,name,count as i64,stamp])?;
        }
    }
    Ok(())
}

fn apply(db: &Connection, ws: &str, device: &str, e: &Value) -> Result<()> {
    let req = e["request"].as_str().ok_or("request")?;
    let compose: bool = db.query_row(
        "SELECT EXISTS(SELECT 1 FROM bridge_jobs WHERE request=? AND operation='compose')",
        [req],
        |r| r.get(0),
    )?;
    let o = bound_owner(db, compose)?;
    let eid = e["id"].as_str().ok_or("event")?;
    let observed = e["observed"].as_i64().ok_or("time")?;
    if o.ws != ws
        || o.device != device
        || e["uid"] != o.uid
        || e["platform"] != "xiaohongshu"
        || e["pageOrigin"] != "https://creator.xiaohongshu.com"
        || observed > chrono::Utc::now().timestamp_millis() + 1000
        || !matches!(e["client"].as_str(), Some("mac-chrome" | "mac-edge"))
        || !cfg!(any(target_os = "macos", test))
    {
        return Err("来源或身份不匹配".into());
    }
    let (op,task,version,note,page):(String,String,String,String,i64)=db.query_row(
        "SELECT operation,task,version,note,page FROM bridge_jobs WHERE request=? AND workspace=? AND device=? AND account=? AND uid=?
         AND outcome='waiting' AND created>? AND created*1000<=?",
        params![req,ws,device,o.account,o.uid,now()-300,observed],
        |r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?)))?;
    let stamp = chrono::DateTime::from_timestamp_millis(observed)
        .ok_or("time")?
        .to_rfc3339();
    let result = &e["result"];
    let outcome = result["state"].as_str().ok_or("state")?;
    let path = e["path"].as_str().ok_or("path")?;
    let mut next = None;
    if op == "compose" {
        if !matches!(
            path,
            "/publish/publish" | "/publish/publish/" | "/publish/success" | "/publish/success/"
        ) || !matches!(outcome, "success" | "review" | "unknown" | "failed")
        {
            return Err("发布回执无效".into());
        }
    } else if matches!(op.as_str(), "draft" | "fill") {
        if !matches!(path, "/publish/publish" | "/publish/publish/")
            || !matches!(outcome, "filled" | "edited")
        {
            return Err("填写状态无效".into());
        }
    } else if !matches!(path, "/new/note-manager" | "/creator/notemanage") {
        return Err("非笔记管理页".into());
    }
    if op == "sync" {
        if outcome != "synced"
            || result["page"] != page
            || (result["items"] == json!([])
                && (result["empty"] != true || page != 1 || result["more"] != false))
        {
            return Err("分页无效".into());
        }
        if result["more"].as_bool().ok_or("page")? {
            next = Some(page + 1)
        }
        sync(db, &o, &result["items"], &stamp)?;
    } else {
        verify_task(db, &o, &task, &version, &note)?;
        if op == "reconcile" {
            if result["noteId"] != note
                || !matches!(outcome, "submitted" | "review" | "public" | "unknown")
            {
                return Err("作品不匹配".into());
            }
            let prior:Option<String>=db.query_row("SELECT outcome FROM bridge_jobs WHERE task=? AND event IS NOT NULL AND outcome IN ('submitted','review','public') ORDER BY rowid DESC LIMIT 1",[&task],|r|r.get(0)).optional()?;
            if matches!(
                (prior.as_deref(), outcome),
                (Some("review"), "submitted" | "unknown")
                    | (Some("submitted"), "unknown")
                    | (Some("public"), _)
            ) {
                return Err("拒绝状态回退".into());
            }
            if outcome != "unknown" {
                db.execute(
                    "UPDATE publish_tasks SET external_id=?1,external_url=?2 WHERE id=?3",
                    params![
                        note,
                        format!("https://www.xiaohongshu.com/explore/{note}"),
                        task
                    ],
                )?;
            }
        }
        let label = match outcome {
            "filled" => "已检测到填写，尚未核实提交",
            "edited" => "检测到人工修改，尚未核实提交",
            "submitted" => "平台显示已提交，请勿重复发布",
            "review" => "平台显示审核中，请勿重复发布",
            "public" => "平台显示已公开，请核对作品后手动完成任务",
            _ => "结果未知，请人工核对，勿重复发布",
        };
        if op == "compose" && matches!(outcome, "success" | "review") {
            if result["userClick"] != true
                || result["title"]
                    != db.query_row(
                        "SELECT trim(title) FROM publish_tasks WHERE id=?",
                        [&task],
                        |r| r.get::<_, String>(0),
                    )?
            {
                return Err("未核实提交".into());
            }
            let external = result["noteId"].as_str().unwrap_or("");
            if !external.is_empty() {
                if !valid_id(external) {
                    return Err("作品 ID 无效".into());
                }
                verify_task(db, &o, &task, &version, external)?;
            }
            let url = (!external.is_empty())
                .then(|| format!("https://www.xiaohongshu.com/explore/{external}"));
            if outcome == "success" {
                crate::operations::finish(
                    db,
                    &task,
                    &crate::operations::ManualCompletionInput {
                        external_id: Some(external.to_string()),
                        external_url: url,
                    },
                    "browser",
                )?;
            } else {
                db.execute(
                    "UPDATE publish_tasks SET external_id=NULLIF(?,''),external_url=? WHERE id=?",
                    params![external, url, task],
                )?;
                update_task(db, &task, outcome, label, &stamp)?;
            }
        } else {
            update_task(
                db,
                &task,
                outcome,
                if outcome == "failed" {
                    result["reason"]
                        .as_str()
                        .filter(|s| !s.is_empty() && s.len() <= 180)
                        .unwrap_or("小红书图文准备失败，请核对登录账号、已有草稿和图片")
                } else {
                    label
                },
                &stamp,
            )?;
        }
    }
    db.execute(
        "UPDATE bridge_jobs SET outcome=?,event=?,next_page=? WHERE request=?",
        params![outcome, eid, next, req],
    )?;
    db.execute("INSERT INTO account_audit_logs(account_id,platform_id,account_alias,action,detail,created_at)
        VALUES(?,'xiaohongshu',?,'BROWSER_RESULT',?,?)",params![o.account,o.alias,format!("{req} {outcome}"),stamp])?;
    Ok(())
}

pub(super) fn receive(
    db: &Connection,
    ws: &str,
    device: &str,
    e: &Value,
    out: &mut Value,
) -> rusqlite::Result<()> {
    let eid = e["id"].as_str().unwrap_or_default();
    if e["device"]!=device || !e["scope"].is_string(){
        out["reject"]=json!(eid);
    }else if e["scope"]!=out["scope"] {
        out["paused"]=json!(eid);
    }else if db.query_row("SELECT EXISTS(SELECT 1 FROM bridge_jobs WHERE request=? AND event=? AND workspace=? AND device=?)",
        params![e["request"].as_str(),eid,ws,device],|r|r.get::<_,bool>(0))?{
        out["ack"]=json!(eid);
    }else{
        db.execute_batch("SAVEPOINT observation")?;
        match apply(db,ws,device,e){
            Ok(())=>out["ack"]=json!(eid),
            Err(error)=>{
                db.execute_batch("ROLLBACK TO observation")?;
                if let Some(sqlite)=error.downcast_ref::<rusqlite::Error>() {
                    if matches!(sqlite.sqlite_error_code(), Some(rusqlite::ErrorCode::DatabaseBusy|rusqlite::ErrorCode::DatabaseLocked|rusqlite::ErrorCode::DiskFull|rusqlite::ErrorCode::SystemIoFailure)){
                        return Err(*error.downcast::<rusqlite::Error>().unwrap())
                    }
                }
                db.execute("UPDATE bridge_jobs SET outcome='rejected' WHERE request=? AND workspace=? AND device=? AND outcome='waiting'",params![e["request"].as_str(),ws,device])?;
                out["reject"]=json!(eid);
                out["reason"]=json!("observation_invalid");
            }
        }
        db.execute_batch("RELEASE observation")?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
