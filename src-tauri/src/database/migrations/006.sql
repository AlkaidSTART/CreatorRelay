CREATE TABLE IF NOT EXISTS assistant_threads(
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                provider_id TEXT,
                provider_name TEXT NOT NULL,
                model TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS assistant_messages(
                id TEXT PRIMARY KEY,
                thread_id TEXT NOT NULL REFERENCES assistant_threads(id) ON DELETE CASCADE,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                provider_name TEXT,
                model TEXT,
                tool_call_json TEXT,
                result_status TEXT,
                error_message TEXT,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS assistant_messages_thread
                ON assistant_messages(thread_id, created_at, id);
            CREATE TABLE IF NOT EXISTS mcp_tool_audit(
                id TEXT PRIMARY KEY,
                thread_id TEXT REFERENCES assistant_threads(id) ON DELETE SET NULL,
                call_id TEXT NOT NULL UNIQUE,
                server_id TEXT NOT NULL,
                tool_name TEXT NOT NULL,
                permission TEXT NOT NULL,
                content_kind TEXT,
                target_summary TEXT NOT NULL DEFAULT '',
                parameter_summary TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL,
                error_code TEXT,
                error_message TEXT,
                started_at TEXT NOT NULL,
                completed_at TEXT
            );
            CREATE INDEX IF NOT EXISTS mcp_tool_audit_thread
                ON mcp_tool_audit(thread_id, started_at DESC);
            CREATE INDEX IF NOT EXISTS mcp_tool_audit_status
                ON mcp_tool_audit(status, started_at DESC);
            CREATE TABLE IF NOT EXISTS mcp_authorization_tokens(
                token TEXT PRIMARY KEY,
                call_id TEXT NOT NULL,
                tool_name TEXT NOT NULL,
                payload_hash TEXT NOT NULL,
                permission TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used_at TEXT,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS mcp_settings(
                id INTEGER PRIMARY KEY CHECK(id = 1),
                read_enabled INTEGER NOT NULL DEFAULT 1,
                write_policy TEXT NOT NULL DEFAULT 'confirm',
                external_policy TEXT NOT NULL DEFAULT 'confirm_each_time',
                auto_restart INTEGER NOT NULL DEFAULT 1,
                max_restarts INTEGER NOT NULL DEFAULT 3,
                default_context_scope TEXT NOT NULL DEFAULT 'title_summary_media',
                updated_at TEXT NOT NULL
            );
            INSERT OR IGNORE INTO mcp_settings(
                id, read_enabled, write_policy, external_policy, auto_restart,
                max_restarts, default_context_scope, updated_at
            ) VALUES(1, 1, 'confirm', 'confirm_each_time', 1, 3, 'title_summary_media', '2026-11-25T00:00:00Z');