use super::provider::{normalize_base_url, provider_record, secret_reference};
use super::{
    API_STYLE_OPENAI_COMPATIBLE, AiGenerateRequest, AiMediaMetadata, AiProviderInput,
    audit_database_for_secret, build_prompt, delete_provider_with_vault, generate_with_vault,
    keyring_vault, list_providers, save_provider_with_vault, set_default_provider,
    test_provider_with_vault,
};
use crate::content::ContentKind;
use crate::database;
use crate::platforms::CredentialVault;
use rusqlite::Connection;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::Path;
use std::sync::Mutex;
use uuid::Uuid;

#[derive(Default)]
struct MemoryVault {
    secrets: Mutex<std::collections::HashMap<String, String>>,
}

impl CredentialVault for MemoryVault {
    fn set(&self, reference: &str, secret: &str) -> Result<(), String> {
        self.secrets
            .lock()
            .unwrap()
            .insert(reference.to_string(), secret.to_string());
        Ok(())
    }

    fn get(&self, reference: &str) -> Result<Option<String>, String> {
        Ok(self.secrets.lock().unwrap().get(reference).cloned())
    }

    fn delete(&self, reference: &str) -> Result<(), String> {
        self.secrets.lock().unwrap().remove(reference);
        Ok(())
    }
}

fn db() -> Connection {
    let mut connection = Connection::open_in_memory().unwrap();
    database::migrate(&mut connection).unwrap();
    connection
}

fn fixture_server(body: &'static str) -> (String, std::thread::JoinHandle<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let handle = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut collected = Vec::new();
        let mut buffer = [0_u8; 8192];
        loop {
            let count = stream.read(&mut buffer).unwrap();
            if count == 0 {
                break;
            }
            collected.extend_from_slice(&buffer[..count]);
            if let Some(header_end) = collected
                .windows(4)
                .position(|window| window == b"\r\n\r\n")
            {
                let headers =
                    String::from_utf8_lossy(&collected[..header_end + 4]).to_ascii_lowercase();
                let content_length = headers
                    .lines()
                    .find_map(|line| line.strip_prefix("content-length:"))
                    .and_then(|value| value.trim().parse::<usize>().ok())
                    .unwrap_or(0);
                if collected.len() >= header_end + 4 + content_length {
                    break;
                }
            }
        }
        let request = String::from_utf8_lossy(&collected).to_string();
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            body.len(),
            body
        );
        stream.write_all(response.as_bytes()).unwrap();
        request
    });
    (format!("http://{address}"), handle)
}

fn input(base_url: &str, secret: &str) -> AiProviderInput {
    AiProviderInput {
        id: None,
        name: "测试供应商".to_string(),
        base_url: base_url.to_string(),
        model: "fixture-model".to_string(),
        api_style: Some(API_STYLE_OPENAI_COMPATIBLE.to_string()),
        api_key: Some(secret.to_string()),
        is_default: Some(true),
    }
}

#[test]
fn ai_provider_secret_never_enters_sqlite_and_success_audit_is_metadata_only() {
    let conn = db();
    let vault = MemoryVault::default();
    let (base_url, server) =
        fixture_server(r#"{"choices":[{"message":{"content":"生成的标题"}}]}"#);
    let provider =
        save_provider_with_vault(&conn, &input(&base_url, "sk-secret-do-not-store"), &vault)
            .unwrap();
    assert!(provider.configured);
    let secret = "sk-secret-do-not-store";
    assert!(!audit_database_for_secret(&conn, secret).unwrap());
    let result = generate_with_vault(
        &conn,
        &AiGenerateRequest {
            provider_id: provider.id.clone(),
            operation: "title".to_string(),
            content_kind: ContentKind::Article,
            title: "原标题".to_string(),
            context: "# 正文".to_string(),
            media_metadata: vec![],
            instruction: None,
        },
        &vault,
    )
    .unwrap();
    assert_eq!(result.content, "生成的标题");
    let request = server.join().unwrap();
    assert!(request.starts_with("POST /chat/completions"));
    let request_lower = request.to_ascii_lowercase();
    assert!(request_lower.contains("authorization: bearer sk-secret-do-not-store"));
    assert!(request.contains("fixture-model"));
    assert!(!audit_database_for_secret(&conn, secret).unwrap());
}

#[test]
fn provider_key_is_absent_from_persisted_sqlite_bytes() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("creatorrelay.sqlite3");
    let mut conn = Connection::open(&path).unwrap();
    database::migrate(&mut conn).unwrap();
    let vault = MemoryVault::default();
    let secret = "sk-persisted-file-secret-3948";
    save_provider_with_vault(
        &conn,
        &AiProviderInput {
            id: None,
            name: "文件检查".to_string(),
            base_url: "https://api.example.com/v1".to_string(),
            model: "fixture-model".to_string(),
            api_style: Some(API_STYLE_OPENAI_COMPATIBLE.to_string()),
            api_key: Some(secret.to_string()),
            is_default: Some(true),
        },
        &vault,
    )
    .unwrap();
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
        .unwrap();
    drop(conn);
    let bytes = fs::read(&path).unwrap();
    assert!(!String::from_utf8_lossy(&bytes).contains(secret));
    for suffix in ["-wal", "-shm"] {
        let sidecar = Path::new(&format!("{}{suffix}", path.to_string_lossy())).to_path_buf();
        if sidecar.exists() {
            let bytes = fs::read(sidecar).unwrap();
            assert!(!String::from_utf8_lossy(&bytes).contains(secret));
        }
    }
}

#[test]
fn test_connection_distinguishes_auth_failure_and_updates_status() {
    let conn = db();
    let vault = MemoryVault::default();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let server = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut buffer = [0_u8; 4096];
        let _ = stream.read(&mut buffer);
        stream
            .write_all(
                b"HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
            )
            .unwrap();
    });
    let provider = save_provider_with_vault(
        &conn,
        &input(&format!("http://{address}"), "bad-key"),
        &vault,
    )
    .unwrap();
    let result = test_provider_with_vault(&conn, &provider.id, &vault).unwrap();
    assert!(!result.ok);
    assert!(result.message.contains("认证"));
    assert!(!result.message.contains("bad-key"));
    let refreshed = provider_record(&conn, &provider.id).unwrap();
    assert_eq!(refreshed.last_test_status.as_deref(), Some("failed"));
    server.join().unwrap();
}

#[test]
fn system_keyring_provider_smoke_is_explicitly_opt_in() {
    if std::env::var("CREATORRELAY_TEST_KEYCHAIN").as_deref() != Ok("1") {
        return;
    }
    let conn = db();
    let vault = keyring_vault();
    let secret = format!("sk-keyring-smoke-{}", Uuid::new_v4());
    let provider = save_provider_with_vault(
        &conn,
        &AiProviderInput {
            id: None,
            name: "钥匙串烟测".to_string(),
            base_url: "https://api.example.com/v1".to_string(),
            model: "fixture-model".to_string(),
            api_style: Some(API_STYLE_OPENAI_COMPATIBLE.to_string()),
            api_key: Some(secret.clone()),
            is_default: Some(true),
        },
        &vault,
    )
    .unwrap();
    assert!(provider.configured);
    assert_eq!(
        vault
            .get(&secret_reference(&provider.id))
            .unwrap()
            .as_deref(),
        Some(secret.as_str())
    );
    assert!(!audit_database_for_secret(&conn, &secret).unwrap());
    delete_provider_with_vault(&conn, &provider.id, &vault).unwrap();
    assert_eq!(vault.get(&secret_reference(&provider.id)).unwrap(), None);
}

#[test]
fn provider_connection_success_and_default_switch_are_persisted() {
    let conn = db();
    let vault = MemoryVault::default();
    let (base_url_one, server_one) =
        fixture_server(r#"{"choices":[{"message":{"content":"OK"}}]}"#);
    let base_url_two = "https://api.example.com/v1".to_string();
    let first = save_provider_with_vault(
        &conn,
        &AiProviderInput {
            id: None,
            name: "第一个供应商".to_string(),
            base_url: base_url_one,
            model: "fixture-one".to_string(),
            api_style: Some(API_STYLE_OPENAI_COMPATIBLE.to_string()),
            api_key: Some("first-secret".to_string()),
            is_default: Some(true),
        },
        &vault,
    )
    .unwrap();
    let second = save_provider_with_vault(
        &conn,
        &AiProviderInput {
            id: None,
            name: "第二个供应商".to_string(),
            base_url: base_url_two,
            model: "fixture-two".to_string(),
            api_style: Some(API_STYLE_OPENAI_COMPATIBLE.to_string()),
            api_key: Some("second-secret".to_string()),
            is_default: Some(false),
        },
        &vault,
    )
    .unwrap();
    let tested = test_provider_with_vault(&conn, &first.id, &vault).unwrap();
    assert!(tested.ok);
    assert_eq!(tested.status.as_deref(), Some("ok"));
    let switched = set_default_provider(&conn, &second.id).unwrap();
    assert!(switched.is_default);
    let providers = list_providers(&conn).unwrap();
    assert_eq!(
        providers
            .iter()
            .filter(|provider| provider.is_default)
            .count(),
        1
    );
    assert_eq!(
        providers
            .iter()
            .find(|provider| provider.is_default)
            .unwrap()
            .id,
        second.id
    );
    server_one.join().unwrap();
}

#[test]
fn prompt_contains_only_explicit_context_and_media_metadata() {
    let request = AiGenerateRequest {
        provider_id: "p".to_string(),
        operation: "shortCopy".to_string(),
        content_kind: ContentKind::ImageText,
        title: "图集标题".to_string(),
        context: "用户选中的短文案".to_string(),
        media_metadata: vec![AiMediaMetadata {
            kind: "image".to_string(),
            file_name: "a.png".to_string(),
            mime_type: "image/png".to_string(),
            byte_size: 128,
            caption: "第一张说明".to_string(),
            order: 1,
        }],
        instruction: None,
    };
    let prompt = build_prompt(&request).unwrap();
    assert!(prompt.contains("用户选中的短文案"));
    assert!(prompt.contains("a.png"));
    assert!(prompt.contains("第一张说明"));
    assert!(!prompt.contains("workspace"));
    assert!(!prompt.contains("Cookies"));
}

#[test]
fn rejects_non_local_plain_http_endpoints() {
    let error = normalize_base_url("http://example.com/v1").unwrap_err();
    assert!(error.contains("HTTPS"));
    assert!(normalize_base_url("https://api.example.com/v1/").is_ok());
}

#[test]
fn engagement_generates_from_note_without_account_data() {
    let conn = db();
    let vault = MemoryVault::default();
    let (base_url, server) =
        fixture_server(r#"{"choices":[{"message":{"content":"海边骑行的路线很实用。"}}]}"#);
    save_provider_with_vault(&conn, &input(&base_url, "fixture-key"), &vault).unwrap();
    let note = serde_json::json!({"title":"夏日路线","text":"沿海骑行","owner":"private-account","author":"private-author"});
    let comment = crate::browser_bridge::engagement::generate(&conn, &note, &vault).unwrap();
    assert_eq!(comment, "海边骑行的路线很实用。");
    let request = server.join().unwrap();
    assert!(request.contains("夏日路线") && request.contains("沿海骑行"));
    assert!(!request.contains("private-account") && !request.contains("private-author"));
}

#[test]
fn draft_discovery_uses_bound_secret_without_mutating_saved_config() {
    let conn = db();
    let vault = MemoryVault::default();
    let (url, server) = fixture_server(r#"{"data":[{"id":"b"},{"id":"a"},{"id":"a"},{}]}"#);
    let saved = save_provider_with_vault(&conn, &input(&url, "fixture-key"), &vault).unwrap();
    let mut draft = input(&url, "");
    draft.id = Some(saved.id);
    draft.model.clear();
    let key = super::draft_key(&conn, &draft, &vault).unwrap();
    assert_eq!(super::discover_models(&url, &key).unwrap(), ["a", "b"]);
    let req = server.join().unwrap().to_lowercase();
    assert!(req.starts_with("get /models ") && req.contains("authorization: bearer fixture-key"));
    draft.base_url = "https://other.example".into();
    assert!(super::draft_key(&conn, &draft, &vault).is_err());
    draft.model = "new".into();
    assert!(save_provider_with_vault(&conn, &draft, &vault).is_err());
    assert_eq!(list_providers(&conn).unwrap()[0].model, "fixture-model");
}
