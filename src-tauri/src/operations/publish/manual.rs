use super::repository::insert_or_update_task_work;
use super::{insert_task_event, publish_task, task_record};
use crate::operations::{ManualCompletionInput, PublishTask, PublishTaskStatus};
use chrono::Utc;
use rusqlite::{Connection, params};

pub fn complete_manual_publish_task(
    conn: &mut Connection,
    task_id: &str,
    input: &ManualCompletionInput,
) -> Result<PublishTask, String> {
    if task_record(conn, task_id)?.next_action.as_deref() == Some("verify_browser_submission") {
        return Err("请先核对浏览器提交结果".into());
    }
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let result = finish(&tx, task_id, input, "manual")?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(result)
}

pub(crate) fn finish(
    conn: &Connection,
    task_id: &str,
    input: &ManualCompletionInput,
    source: &str,
) -> Result<PublishTask, String> {
    let task = task_record(conn, task_id)?;
    if task.status != PublishTaskStatus::NeedsManualAction {
        return Err("只有待人工发布的任务可以标记完成".to_string());
    }
    let supplied = input
        .external_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let external_id = supplied
        .map(str::to_string)
        .unwrap_or_else(|| format!("manual-{}", task.id));
    let now = Utc::now().to_rfc3339();
    insert_or_update_task_work(
        conn,
        &task,
        &external_id,
        input.external_url.as_deref(),
        source,
        &now,
    )?;
    conn.execute(
        "UPDATE publish_tasks
         SET status=?1, external_id=?2, external_url=?3, error_code=NULL, error_message=NULL,
             next_action=NULL, is_paused=0, pause_reason=NULL, updated_at=?4
         WHERE id=?5",
        params![
            PublishTaskStatus::Success.as_str(),
            if source == "browser" {
                supplied
            } else {
                Some(external_id.as_str())
            },
            input.external_url,
            now,
            task.id
        ],
    )
    .map_err(|error| format!("人工发布完成状态保存失败：{error}"))?;
    insert_task_event(
        conn,
        task_id,
        if source == "browser" {
            "BROWSER_COMPLETED"
        } else {
            "MANUAL_COMPLETED"
        },
        &format!("externalId={external_id}"),
    )?;
    publish_task(conn, task_id)
}

// Commit the uncertainty marker before dispatch. A crash or lost CDP reply must not
// turn a possibly submitted post back into a retryable task.
pub(crate) fn claim_browser_submission(
    conn: &mut Connection,
    id: &str,
    version: &str,
    account: &str,
    uid: &str,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let task = task_record(&tx, id)?;
    if !crate::operations::browser_kind(&task.platform_id, task.content_kind.as_str()) {
        return Err("不支持此发布形态".into());
    }
    let n=tx.execute("UPDATE publish_tasks SET error_code='RESULT_UNCERTAIN',
        error_message='提交结果待核对，请先查看平台作品管理，切勿重复发布',
        next_action='verify_browser_submission', attempt_count=attempt_count+1,updated_at=?1
        WHERE id=?2 AND content_version=?3 AND account_id=?4 AND status='NEEDS_MANUAL_ACTION'
        AND execution_mode='manual'
        AND next_action='browser_publish' AND confirmed_at IS NOT NULL
        AND scheduled_at IS NULL AND is_paused=0 AND error_code IS NULL AND coalesce(external_id,'')=''
        AND EXISTS(SELECT 1 FROM platform_accounts WHERE id=?4 AND uid=?5 AND uid<>'' AND enabled=1 AND platform_id=publish_tasks.platform_id)",
        params![Utc::now().to_rfc3339(),id,version,account,uid]).map_err(|e|e.to_string())?;
    if n != 1 {
        return Err("任务或账号已变化，或已经提交，请核对结果".into());
    }
    insert_task_event(
        &tx,
        id,
        "BROWSER_SUBMIT_CONFIRMED",
        "已确认浏览器提交，等待平台回执",
    )?;
    tx.commit().map_err(|e| e.to_string())
}

pub(crate) fn record_browser_receipt(
    conn: &mut Connection,
    id: &str,
    note: &str,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let task = task_record(&tx, id)?;
    let (external_id, url) = if task.platform_id == "xiaohongshu" {
        if note.len() != 24 || !note.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("无效的小红书作品 ID".into());
        }
        (
            note.to_owned(),
            format!("https://www.xiaohongshu.com/explore/{note}"),
        )
    } else {
        crate::mcp::platform_mcp::published_link(&task.platform_id, note)
            .ok_or("无法验证平台作品链接")?
    };
    if task.error_code.as_deref() != Some("RESULT_UNCERTAIN")
        || task.next_action.as_deref() != Some("verify_browser_submission")
    {
        return Err("任务状态变化，请人工核对结果".into());
    }
    finish(
        &tx,
        id,
        &ManualCompletionInput {
            external_id: Some(external_id),
            external_url: Some(url),
        },
        "browser",
    )?;
    tx.commit().map_err(|e| e.to_string())
}

#[test]
fn browser_receipt_requires_single_matching_confirmed_attempt() {
    let mut db = Connection::open_in_memory().unwrap();
    crate::database::migrate(&mut db).unwrap();
    db.execute_batch("INSERT INTO platform_accounts(id,platform_id,alias,uid,status,profile_id,credential_ref,created_at,updated_at)
      VALUES('a','xiaohongshu','测试','123456','UNAUTHORIZED','p','r','now','now');
      INSERT INTO publish_tasks(id,source_type,source_id,content_id,content_version,content_kind,platform_id,platform_name,account_id,account_alias,title,status,idempotency_key,created_at,updated_at)
      VALUES('t','content','s','c','v','imageText','xiaohongshu','小红书','a','测试','测试','NEEDS_MANUAL_ACTION','k','now','now');").unwrap();
    let claim = |db: &mut Connection| claim_browser_submission(db, "t", "v", "a", "123456");
    assert!(claim(&mut db).is_err());
    db.execute(
        "UPDATE publish_tasks SET confirmed_at='now',next_action='browser_publish'",
        [],
    )
    .unwrap();
    assert!(claim_browser_submission(&mut db, "t", "v", "a", "222222").is_err());
    assert!(claim_browser_submission(&mut db, "t", "old", "a", "123456").is_err());
    claim(&mut db).unwrap();
    assert!(claim(&mut db).is_err());
    assert!(record_browser_receipt(&mut db, "t", "bad").is_err());
    assert_eq!(
        publish_task(&db, "t").unwrap().error_code.as_deref(),
        Some("RESULT_UNCERTAIN")
    );
    let note = "0123456789abcdef01234567";
    record_browser_receipt(&mut db, "t", note).unwrap();
    assert_eq!(
        publish_task(&db, "t").unwrap().status,
        PublishTaskStatus::Success
    );
    assert!(record_browser_receipt(&mut db, "t", note).is_err());
    assert_eq!(
        db.query_row(
            "SELECT count(*) FROM external_works WHERE source='browser' AND external_id=?",
            [note],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        1
    );
}

#[test]
fn platform_receipts_reject_other_sites_and_replays() {
    for (platform, kind, url, expected) in [
        (
            "juejin",
            "article",
            "https://juejin.cn/post/12345678",
            "12345678",
        ),
        (
            "csdn",
            "article",
            "https://blog.csdn.net/author/article/details/12345678",
            "12345678",
        ),
        (
            "zhihu",
            "article",
            "https://zhuanlan.zhihu.com/p/12345678",
            "12345678",
        ),
        (
            "bilibili",
            "video",
            "https://www.bilibili.com/video/BV1234567890",
            "BV1234567890",
        ),
        (
            "youtube",
            "video",
            "https://www.youtube.com/watch?v=abcd1234567",
            "abcd1234567",
        ),
        (
            "wechat",
            "imageArticle",
            "https://mp.weixin.qq.com/s/abc123",
            "abc123",
        ),
        (
            "weibo",
            "imageText",
            "https://weibo.com/12345/abc123",
            "abc123",
        ),
        (
            "douyin",
            "imageText",
            "https://www.douyin.com/note/12345678",
            "12345678",
        ),
        (
            "kuaishou",
            "video",
            "https://www.kuaishou.com/short-video/abc123",
            "abc123",
        ),
    ] {
        let mut db = Connection::open_in_memory().unwrap();
        crate::database::migrate(&mut db).unwrap();
        db.execute("INSERT INTO platform_accounts(id,platform_id,alias,uid,status,profile_id,credential_ref,created_at,updated_at)
          VALUES('a',?,'测试','123456','UNAUTHORIZED','p','r','now','now')",[platform]).unwrap();
        db.execute("INSERT INTO publish_tasks(id,source_type,source_id,content_id,content_version,content_kind,platform_id,platform_name,account_id,account_alias,title,status,idempotency_key,created_at,updated_at,confirmed_at,next_action)
          VALUES('t','content','s','c','v',?1,?2,'测试','a','测试','测试','NEEDS_MANUAL_ACTION','k','now','now','now','browser_publish')",params![kind,platform]).unwrap();
        let claim = |db: &mut Connection| claim_browser_submission(db, "t", "v", "a", "123456");
        claim(&mut db).unwrap();
        assert!(claim(&mut db).is_err());
        assert!(record_browser_receipt(&mut db, "t", "https://example.org/post/12345678").is_err());
        record_browser_receipt(&mut db, "t", url).unwrap();
        let task = publish_task(&db, "t").unwrap();
        assert_eq!(task.external_id.as_deref(), Some(expected));
        assert_eq!(task.status, PublishTaskStatus::Success);
        assert!(record_browser_receipt(&mut db, "t", url).is_err());
    }
}
