CREATE TABLE IF NOT EXISTS platform_accounts(
                id TEXT PRIMARY KEY,
                platform_id TEXT NOT NULL,
                alias TEXT NOT NULL,
                nickname TEXT NOT NULL DEFAULT '',
                uid TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                is_default INTEGER NOT NULL DEFAULT 0,
                profile_id TEXT NOT NULL UNIQUE,
                credential_ref TEXT NOT NULL UNIQUE,
                last_checked_at TEXT,
                last_error TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS platform_accounts_one_default
                ON platform_accounts(platform_id) WHERE is_default = 1;
            CREATE TABLE IF NOT EXISTS platform_sessions(
                id TEXT PRIMARY KEY,
                account_id TEXT NOT NULL UNIQUE REFERENCES platform_accounts(id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL UNIQUE,
                auth_mode TEXT NOT NULL,
                state TEXT NOT NULL,
                credential_ref TEXT NOT NULL,
                challenge_id TEXT,
                expires_at TEXT,
                last_verified_at TEXT,
                last_error TEXT,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS platform_works(
                id TEXT PRIMARY KEY,
                account_id TEXT REFERENCES platform_accounts(id) ON DELETE SET NULL,
                title TEXT NOT NULL,
                external_id TEXT,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS platform_works_account_id ON platform_works(account_id);
            CREATE TABLE IF NOT EXISTS account_audit_logs(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id TEXT REFERENCES platform_accounts(id) ON DELETE SET NULL,
                platform_id TEXT NOT NULL,
                account_alias TEXT NOT NULL,
                action TEXT NOT NULL,
                detail TEXT NOT NULL,
                created_at TEXT NOT NULL
            );