CREATE TABLE IF NOT EXISTS plugins(
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                version TEXT NOT NULL,
                adapter_contract_version INTEGER NOT NULL,
                runtime_kind TEXT NOT NULL,
                runtime_profile TEXT,
                entry TEXT NOT NULL,
                source TEXT NOT NULL,
                trust_level TEXT NOT NULL,
                status TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 0,
                manifest_json TEXT NOT NULL,
                manifest_hash TEXT NOT NULL,
                previous_manifest_json TEXT,
                previous_manifest_hash TEXT,
                installed_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                last_error TEXT,
                install_path TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS plugin_grants(
                plugin_id TEXT NOT NULL REFERENCES plugins(id) ON DELETE CASCADE,
                permission TEXT NOT NULL,
                granted INTEGER NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY(plugin_id, permission)
            );
            CREATE TABLE IF NOT EXISTS plugin_capability_checks(
                plugin_id TEXT NOT NULL REFERENCES plugins(id) ON DELETE CASCADE,
                account_ref TEXT NOT NULL,
                content_kind TEXT NOT NULL,
                read_state TEXT NOT NULL,
                publish_state TEXT NOT NULL,
                reason TEXT,
                checked_at TEXT NOT NULL,
                PRIMARY KEY(plugin_id, account_ref, content_kind)
            );
            CREATE TABLE IF NOT EXISTS plugin_events(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plugin_id TEXT NOT NULL,
                plugin_version TEXT NOT NULL,
                action TEXT NOT NULL,
                detail TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS plugin_events_plugin_id ON plugin_events(plugin_id, id);
            CREATE INDEX IF NOT EXISTS plugin_capability_checks_plugin_id ON plugin_capability_checks(plugin_id);