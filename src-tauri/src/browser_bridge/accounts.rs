use super::BrowserBridge;
use crate::app::AppState;
use rusqlite::Connection;
use std::{collections::BTreeMap, path::Path, sync::Mutex};

#[derive(Clone)]
pub(crate) struct Environment {
    pub id: String,
    pub label: String,
    pub platform: String,
    pub bridge: BrowserBridge,
}

#[derive(Default)]
pub(crate) struct Environments {
    entries: Mutex<BTreeMap<String, Environment>>,
    active: Mutex<Option<String>>,
}

impl Environments {
    #[cfg(target_os = "macos")]
    pub(crate) fn restore(
        &self,
        db: &Connection,
        root: &Path,
        db_path: &Path,
    ) -> Result<(), String> {
        let mut stmt = db
            .prepare("SELECT id,platform_id,profile_id FROM platform_accounts WHERE enabled=1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        let accounts = rows
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        drop(stmt);
        for (id, platform, profile) in accounts {
            if !profile
                .strip_prefix("profile-")
                .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
                || !root
                    .join(profile)
                    .join(super::MCP_PROFILE)
                    .join("SingletonLock")
                    .is_symlink()
            {
                continue;
            }
            let result = self
                .account(db, root, db_path, &platform, &id)
                .and_then(|bridge| bridge.restore_account(db, &platform));
            if let Err(e) = result {
                eprintln!("Moltskin 恢复跳过 {platform}: {e}");
            }
        }
        Ok(())
    }

    pub fn account(
        &self,
        db: &Connection,
        root: &Path,
        db_path: &Path,
        platform: &str,
        id: &str,
    ) -> Result<BrowserBridge, String> {
        let (platform_id,alias,profile):(String,String,String)=db.query_row(
            "SELECT platform_id, alias, profile_id FROM platform_accounts WHERE id=?1 AND enabled=1",[id],
            |r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).map_err(|_|"账号已停用或不存在")?;
        if !platform.is_empty() && platform_id != platform {
            return Err("账号与目标平台不匹配".into());
        }
        let uuid = profile
            .strip_prefix("profile-")
            .and_then(|s| uuid::Uuid::parse_str(s).ok())
            .ok_or("无效的账号环境标识")?;
        let path = root.join(&profile);
        if !path.is_dir() || path.is_symlink() || path.join(super::MCP_PROFILE).is_symlink() {
            return Err("账号环境目录不可用".into());
        }
        let mut entries = self.entries.lock().map_err(|e| e.to_string())?;
        if let Some(entry) = entries.get_mut(id) {
            if entry
                .bridge
                .state
                .lock()
                .map_err(|e| e.to_string())?
                .profile_directory
                != path.join(super::MCP_PROFILE)
            {
                return Err("账号环境已变更，请关闭后重开".into());
            }
            entry.label = alias;
            return Ok(entry.bridge.clone());
        }
        let mut bridge = BrowserBridge::new_with_database(path, db_path.to_owned())?;
        bridge.hardware_seed = Some(uuid.as_fields().0.max(1));
        entries.insert(
            id.into(),
            Environment {
                id: id.into(),
                platform: platform_id,
                label: alias,
                bridge: bridge.clone(),
            },
        );
        Ok(bridge)
    }
    pub fn update(&self, id: &str, alias: &str, enabled: bool) -> Result<(), String> {
        if !enabled {
            return self.remove(id);
        }
        if let Some(e) = self.entries.lock().map_err(|e| e.to_string())?.get_mut(id) {
            e.label = alias.into()
        }
        Ok(())
    }
    pub fn remove(&self, id: &str) -> Result<(), String> {
        let entry = self.entries.lock().map_err(|e| e.to_string())?.remove(id);
        if let Some(env) = entry {
            env.bridge.stop()?;
        }
        let mut active = self.active.lock().map_err(|e| e.to_string())?;
        if active.as_deref() == Some(id) {
            *active = None;
        }
        Ok(())
    }
    pub fn activate(&self, id: Option<&str>) -> Result<(), String> {
        *self.active.lock().map_err(|e| e.to_string())? =
            id.filter(|s| !s.is_empty()).map(str::to_owned);
        Ok(())
    }
    pub fn selected(&self) -> Option<String> {
        self.active.lock().ok()?.clone()
    }
}

impl AppState {
    pub(crate) fn browser_for(
        &self,
        db: &Connection,
        platform: &str,
        id: Option<&str>,
    ) -> Result<BrowserBridge, String> {
        match id {
            None => Ok(self.browser_bridge.clone()),
            Some(id) => self.environments.account(
                db,
                &self.platform_session_root,
                &self.database_path,
                platform,
                id,
            ),
        }
    }
    pub(crate) fn running_browser(&self, id: Option<&str>) -> Result<BrowserBridge, String> {
        match id.filter(|s| !s.is_empty()) {
            None => Ok(self.browser_bridge.clone()),
            Some(id) => self
                .environments
                .entries
                .lock()
                .map_err(|e| e.to_string())?
                .get(id)
                .map(|e| e.bridge.clone())
                .ok_or("账号环境已关闭".into()),
        }
    }
    pub(crate) fn browsers(&self) -> Result<Vec<Environment>, String> {
        let mut envs = vec![Environment {
            id: String::new(),
            label: "访客".into(),
            platform: String::new(),
            bridge: self.browser_bridge.clone(),
        }];
        envs.extend(
            self.environments
                .entries
                .lock()
                .map_err(|e| e.to_string())?
                .values()
                .cloned(),
        );
        Ok(envs)
    }
}
