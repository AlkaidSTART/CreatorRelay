CREATE TABLE contents(
 id TEXT PRIMARY KEY NOT NULL, workspace_key TEXT NOT NULL, content_id TEXT NOT NULL,
 created_at TEXT NOT NULL, archived_at TEXT, UNIQUE(workspace_key,content_id)
);
CREATE TABLE content_versions(
 id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL REFERENCES contents(id),
 source_type TEXT NOT NULL CHECK(source_type IN ('content','platformDraft')),
 source_id TEXT NOT NULL, content_version TEXT NOT NULL,
 platform_id TEXT, base_id TEXT, revision_id INTEGER REFERENCES revisions(id) ON DELETE SET NULL,
 snapshot_json TEXT NOT NULL CHECK(json_type(snapshot_json)='object'),
 created_at TEXT NOT NULL,
 CHECK((source_type='content' AND platform_id IS NULL AND base_id IS NULL)
    OR (source_type='platformDraft' AND platform_id IS NOT NULL)),
 UNIQUE(owner_id,id), FOREIGN KEY(owner_id,base_id) REFERENCES content_versions(owner_id,id)
);
CREATE UNIQUE INDEX version_identity ON content_versions(owner_id,source_type,source_id,
 ifnull(platform_id,''),content_version,ifnull(base_id,''));
CREATE TRIGGER validate_version BEFORE INSERT ON content_versions BEGIN
 SELECT CASE WHEN NEW.source_type='content' AND NOT EXISTS(
 SELECT 1 FROM contents WHERE id=NEW.owner_id AND content_id=NEW.source_id)
 OR NEW.base_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM content_versions WHERE id=NEW.base_id AND source_type='content')
 THEN RAISE(ABORT,'invalid source or base') END;
END;
CREATE TRIGGER freeze_version BEFORE UPDATE OF id,owner_id,source_type,source_id,
 content_version,platform_id,base_id,snapshot_json,created_at ON content_versions
 BEGIN SELECT RAISE(ABORT,'create a new version'); END;
ALTER TABLE publish_tasks ADD COLUMN version_id TEXT REFERENCES content_versions(id);
CREATE INDEX tasks_version ON publish_tasks(version_id,created_at);
CREATE VIEW valid_task_sources AS
 SELECT v.id AS version_id,c.content_id,v.source_type,v.source_id,v.content_version,v.platform_id
 FROM content_versions v JOIN contents c ON c.id=v.owner_id;
CREATE TRIGGER task_source_insert BEFORE INSERT ON publish_tasks
 WHEN NEW.version_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM valid_task_sources v WHERE v.version_id=NEW.version_id AND v.content_id=NEW.content_id
 AND v.source_type=NEW.source_type AND v.source_id=NEW.source_id AND v.content_version=NEW.content_version
 AND (v.platform_id IS NULL OR v.platform_id=NEW.platform_id))
 BEGIN SELECT RAISE(ABORT,'task source mismatch'); END;
CREATE TRIGGER task_source_update BEFORE UPDATE OF version_id,content_id,source_type,source_id,content_version,platform_id ON publish_tasks
 WHEN NEW.version_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM valid_task_sources v WHERE v.version_id=NEW.version_id AND v.content_id=NEW.content_id
 AND v.source_type=NEW.source_type AND v.source_id=NEW.source_id AND v.content_version=NEW.content_version
 AND (v.platform_id IS NULL OR v.platform_id=NEW.platform_id))
 BEGIN SELECT RAISE(ABORT,'task source mismatch'); END;
CREATE TRIGGER keep_task_version BEFORE UPDATE OF version_id ON publish_tasks
 WHEN OLD.version_id IS NOT NULL AND OLD.version_id IS NOT NEW.version_id
 BEGIN SELECT RAISE(ABORT,'task already attributed'); END;
CREATE TRIGGER freeze_content_key BEFORE UPDATE OF id,workspace_key,content_id ON contents
 BEGIN SELECT RAISE(ABORT,'stable content identity required'); END;
CREATE UNIQUE INDEX task_target ON publish_tasks(id,platform_id,account_id);
CREATE UNIQUE INDEX work_target ON external_works(id,platform_id,account_id);
CREATE TABLE publication_links(
 task_id TEXT PRIMARY KEY NOT NULL, work_id TEXT NOT NULL UNIQUE,
 platform_id TEXT NOT NULL, account_id TEXT NOT NULL, method TEXT NOT NULL CHECK(method IN ('externalId','manual')),
 linked_at TEXT NOT NULL,
 FOREIGN KEY(task_id,platform_id,account_id) REFERENCES publish_tasks(id,platform_id,account_id),
 FOREIGN KEY(work_id,platform_id,account_id) REFERENCES external_works(id,platform_id,account_id)
);
CREATE TRIGGER verify_receipt BEFORE INSERT ON publication_links
 WHEN NOT EXISTS(SELECT 1 FROM publish_tasks t JOIN external_works w ON w.id=NEW.work_id
 WHERE t.id=NEW.task_id AND t.status='SUCCESS' AND (t.external_id=w.external_id AND length(trim(w.external_id))>0
 OR (NEW.method='manual' AND (nullif(trim(t.external_id),'') IS NULL OR t.external_id='manual-'||t.id))))
 BEGIN SELECT RAISE(ABORT,'receipt mismatch'); END;
CREATE TRIGGER relink_explicitly BEFORE UPDATE ON publication_links
 BEGIN SELECT RAISE(ABORT,'unlink before correcting attribution'); END;
CREATE TRIGGER protect_receipt BEFORE UPDATE OF external_id ON publish_tasks
 WHEN EXISTS(SELECT 1 FROM publication_links l JOIN external_works w ON w.id=l.work_id
 WHERE l.task_id=OLD.id AND NEW.external_id IS NOT OLD.external_id AND NEW.external_id IS NOT w.external_id)
 BEGIN SELECT RAISE(ABORT,'receipt mismatch'); END;
CREATE TRIGGER protect_work BEFORE UPDATE OF external_id ON external_works
 WHEN NEW.external_id IS NOT OLD.external_id AND EXISTS(SELECT 1 FROM publication_links WHERE work_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'linked work'); END;
CREATE VIEW content_performance AS
 SELECT c.workspace_key,c.content_id,v.id version_id,t.id task_id,t.platform_id,t.account_id,
 w.id work_id,w.external_id,w.published_at,m.snapshot_day,m.metric_name,m.metric_definition,
 m.canonical_key,m.comparable,m.unit,m.value,m.captured_at
 FROM contents c JOIN content_versions v ON v.owner_id=c.id
 JOIN publish_tasks t ON t.version_id=v.id JOIN publication_links l ON l.task_id=t.id
 JOIN external_works w ON w.id=l.work_id JOIN metric_snapshots m ON m.work_id=w.id;

-- Only unambiguous, confirmed receipts are eligible. Never match on title or URL.
CREATE INDEX task_receipts ON publish_tasks(platform_id,account_id,external_id) WHERE status='SUCCESS';
CREATE VIEW pending_publications AS
 SELECT t.id task_id,w.id work_id,t.platform_id,t.account_id,'externalId' method,
        strftime('%Y-%m-%dT%H:%M:%fZ','now') linked_at
 FROM publish_tasks t JOIN external_works w
   ON (t.platform_id,t.account_id,t.external_id)=(w.platform_id,w.account_id,w.external_id)
 WHERE t.status='SUCCESS' AND trim(t.external_id)<>'' AND t.external_id<>'manual-'||t.id
 AND trim(t.platform_id)<>'' AND trim(t.account_id)<>''
 AND NOT EXISTS(SELECT 1 FROM publish_tasks other
   WHERE other.status='SUCCESS' AND other.id<>t.id
   AND (other.platform_id,other.account_id,other.external_id)=(t.platform_id,t.account_id,t.external_id))
 AND NOT EXISTS(SELECT 1 FROM publication_links WHERE task_id=t.id OR work_id=w.id);
INSERT INTO publication_links SELECT * FROM pending_publications;
CREATE TRIGGER link_task_receipt AFTER UPDATE OF status,external_id ON publish_tasks
 WHEN NEW.status='SUCCESS' BEGIN
 INSERT INTO publication_links SELECT * FROM pending_publications WHERE task_id=NEW.id;
END;
CREATE TRIGGER link_synced_work AFTER INSERT ON external_works BEGIN
 INSERT INTO publication_links SELECT * FROM pending_publications WHERE work_id=NEW.id;
END;
CREATE TRIGGER link_imported_task AFTER INSERT ON publish_tasks WHEN NEW.status='SUCCESS' BEGIN
 INSERT INTO publication_links SELECT * FROM pending_publications WHERE task_id=NEW.id;
END;
