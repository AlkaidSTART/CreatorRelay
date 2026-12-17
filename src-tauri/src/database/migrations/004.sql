CREATE TABLE IF NOT EXISTS ai_providers(
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                base_url TEXT NOT NULL,
                model TEXT NOT NULL,
                api_style TEXT NOT NULL,
                is_default INTEGER NOT NULL DEFAULT 0,
                has_secret INTEGER NOT NULL DEFAULT 0,
                last_test_status TEXT,
                last_test_error TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS ai_providers_one_default
                ON ai_providers(is_default) WHERE is_default = 1;
            CREATE TABLE IF NOT EXISTS ai_call_audit(
                id TEXT PRIMARY KEY,
                provider_id TEXT NOT NULL,
                operation TEXT NOT NULL,
                content_kind TEXT NOT NULL,
                status TEXT NOT NULL,
                error_code TEXT,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS ai_call_audit_provider_id ON ai_call_audit(provider_id, created_at);