use super::source::{digest, source_snapshot};
use crate::{content, operations::{PublishSourceType,types::SourceSnapshot}};
use rusqlite::{Connection,OptionalExtension,params};
use std::path::Path;
use uuid::Uuid;

pub(crate) fn workspace_key(workspace:&Path)->Result<String,String>{
 let path=workspace.canonicalize().map_err(|e|e.to_string())?;
 Ok(digest(path.to_str().ok_or("工作区路径无法编码")?))
}

pub(super) fn register(conn:&Connection,key:&str,s:&SourceSnapshot)->Result<String,String>{
 let now=chrono::Utc::now().to_rfc3339();
 let owner:String=conn.query_row("INSERT INTO contents(id,workspace_key,content_id,created_at)
 VALUES(?1,?2,?3,?4) ON CONFLICT(workspace_key,content_id) DO UPDATE SET archived_at=NULL RETURNING id",
 params![Uuid::new_v4().to_string(),key,s.content_id,now],|r|r.get(0)).map_err(|e|e.to_string())?;
 let base:Option<String>=conn.query_row("SELECT id FROM content_versions WHERE owner_id=?1 AND source_type='content' AND content_version=?2",
 params![owner,s.base_hash],|r|r.get(0)).optional().map_err(|e|e.to_string())?;
 let json=serde_json::json!({"kind":s.content_kind,"title":s.title,"summary":s.summary,"body":s.body,"tags":s.tags,"cover":s.cover,"media":s.media,"baseHash":s.base_hash}).to_string();
 let id=Uuid::new_v4().to_string();
 conn.execute("INSERT INTO content_versions(id,owner_id,source_type,source_id,content_version,platform_id,base_id,snapshot_json,created_at)
 VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT DO NOTHING",
 params![id,owner,s.source_type.as_str(),s.source_id,s.content_version,s.platform_id,base,json,now]).map_err(|e|e.to_string())?;
 conn.query_row("SELECT id FROM content_versions WHERE owner_id=?1 AND source_type=?2 AND source_id=?3
 AND content_version=?4 AND platform_id IS ?5 AND base_id IS ?6 AND snapshot_json=?7",
 params![owner,s.source_type.as_str(),s.source_id,s.content_version,s.platform_id,base,json],|r|r.get(0))
 .map_err(|e|format!("版本快照冲突或读取失败：{e}"))
}

pub(crate) fn index_source(conn:&Connection,workspace:&Path,kind:PublishSourceType,id:&str)->Result<(),String>{
 let s=source_snapshot(workspace,kind,id)?;
 let key=workspace_key(workspace)?;
 let tx=conn.unchecked_transaction().map_err(|e|e.to_string())?;
 register_source(&tx,workspace,&key,&s)?;
 tx.commit().map_err(|e|e.to_string())
}

pub(super) fn register_source(conn:&Connection,workspace:&Path,key:&str,s:&SourceSnapshot)->Result<String,String>{
 if s.base_hash.is_some(){
 let original=source_snapshot(workspace,PublishSourceType::Content,&s.content_id)?;
 register(conn,key,&original)?;
 }
 register(conn,key,s)
}

// A workspace preference alone cannot establish ownership of a historical task.
// Compare the original source hash AND the entire stored publish payload.
pub(crate) fn backfill_versions(conn:&Connection)->Result<(),String>{
 if !conn.table_exists(None,"app_settings").map_err(|e|e.to_string())?{return Ok(())}
 let Some(workspace)=crate::workspace::settings::active_workspace(conn)? else{return Ok(())};
 if !workspace.is_dir(){return Ok(())}
 let key=workspace_key(&workspace)?;
 for package in content::list_content_packages(&workspace).unwrap_or_default(){
 if let Ok(s)=source_snapshot(&workspace,PublishSourceType::Content,&package.id){register(conn,&key,&s)?;}
 }
 for draft in content::list_platform_drafts(&workspace,None).unwrap_or_default(){
 if let Ok(s)=source_snapshot(&workspace,PublishSourceType::PlatformDraft,&draft.id){register(conn,&key,&s)?;}
 }
 let mut stmt=conn.prepare("SELECT id FROM publish_tasks WHERE version_id IS NULL").map_err(|e|e.to_string())?;
 let ids=stmt.query_map([],|r|r.get::<_,String>(0)).map_err(|e|e.to_string())?.collect::<Result<Vec<_>,_>>().map_err(|e|e.to_string())?;
 for id in ids {
 let Ok(t)=super::task_record(conn,&id) else{continue};
 let Ok(s)=super::validate_source_unchanged(&workspace,&t) else{continue};
 if s.content_id!=t.content_id || s.source_id!=t.source_id || s.platform_id.as_ref().is_some_and(|p|p!=&t.platform_id){continue}
 let version=register(conn,&key,&s)?;
 conn.execute("UPDATE publish_tasks SET version_id=?1 WHERE id=?2",params![version,id]).map_err(|e|e.to_string())?;
 }
 Ok(())
}

pub(crate) fn archive_content(conn:&Connection,workspace:&Path,id:&str)->Result<(),String>{
 conn.execute("UPDATE contents SET archived_at=?1 WHERE workspace_key=?2 AND content_id=?3",
 params![chrono::Utc::now().to_rfc3339(),workspace_key(workspace)?,id]).map_err(|e|e.to_string())?;
 Ok(())
}
