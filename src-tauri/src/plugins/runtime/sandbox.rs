use super::{AdapterManifest, PluginRuntime};
use std::{
    collections::HashSet,
    path::{Component, Path, PathBuf},
};

impl PluginRuntime {
    pub(super) fn sandbox_profile(
        &self,
        manifest: &AdapterManifest,
        plugin_dir: &Path,
        data_dir: &Path,
        grants: &HashSet<String>,
    ) -> String {
        let exe_parent = self
            .runner_executable
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("/"));
        // 网络授权只开放 Core 主机代理，不向插件进程开放原始 socket。
        let network = "(deny network*)\n";
        let _ = (manifest, grants);
        format!(
            r#"(version 1)
(deny default)
(allow process*)
(allow signal (target self))
(allow sysctl-read)
(allow mach-lookup)
(allow file-read-metadata (subpath "/"))
(allow file-read*
  (literal "/")
  (subpath "/System")
  (subpath "/usr")
  (subpath "/bin")
  (subpath "/sbin")
  (subpath "/Library/Apple")
  (subpath "/Library/Frameworks")
  (subpath "/private/var/db/dyld")
  (literal "/dev/null")
  (literal "/dev/urandom")
  (literal "/dev/random")
  {exe_parent_literal}
  {plugin_dir_literal}
  {data_dir_literal})
(allow file-write* {data_dir_literal})
{network}"#,
            exe_parent_literal = sandbox_subpath(&exe_parent),
            plugin_dir_literal = sandbox_subpath(plugin_dir),
            data_dir_literal = sandbox_subpath(data_dir),
        )
    }
}

pub(super) fn validate_plugin_identifier(plugin_id: &str) -> Result<(), String> {
    if plugin_id.is_empty()
        || plugin_id.len() > 128
        || plugin_id.contains('/')
        || plugin_id.contains('\\')
        || plugin_id.contains("..")
        || !plugin_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '.' | '-'))
    {
        return Err("插件 ID 不合法".to_string());
    }
    Ok(())
}

pub(super) fn safe_entry_path(plugin_dir: &Path, entry: &str) -> Result<PathBuf, String> {
    let entry_path = Path::new(entry);
    if entry_path.is_absolute()
        || entry_path
            .components()
            .any(|component| matches!(component, Component::ParentDir))
    {
        return Err("插件入口必须是插件目录内的相对路径".to_string());
    }
    let candidate = plugin_dir.join(entry_path);
    let canonical_plugin = plugin_dir
        .canonicalize()
        .map_err(|error| format!("无法解析插件目录：{error}"))?;
    let canonical_entry = candidate
        .canonicalize()
        .map_err(|error| format!("无法解析插件入口：{error}"))?;
    if !canonical_entry.starts_with(&canonical_plugin) {
        return Err("插件入口不能逃逸插件目录".to_string());
    }
    Ok(canonical_entry)
}

fn sandbox_subpath(path: &Path) -> String {
    format!(
        "(subpath \"{}\")",
        path.to_string_lossy()
            .replace('\\', "\\\\")
            .replace('"', "\\\"")
    )
}
