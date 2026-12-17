use super::assets::list_document_assets;
use super::types::Document;
use chrono::Utc;
use sha2::Digest;
use sha2::Sha256;
use std::fs;
use std::path::Path;

pub(crate) fn parse_frontmatter(content: &str) -> (String, Vec<String>) {
    let mut title = String::new();
    let mut tags = Vec::new();
    if !content.starts_with("---\n") {
        return (title, tags);
    }
    if let Some(end) = content[4..].find("\n---") {
        let mut in_tags = false;
        for line in content[4..4 + end].lines() {
            if let Some(value) = line.strip_prefix("title:") {
                title = value.trim().trim_matches(['"', '\'']).to_string();
                in_tags = false;
            } else if line.trim() == "tags:" {
                in_tags = true;
            } else if in_tags {
                if let Some(tag) = line.trim().strip_prefix("- ") {
                    tags.push(tag.trim().trim_matches(['"', '\'']).to_string());
                } else if !line.starts_with(' ') && !line.starts_with('\t') {
                    in_tags = false;
                }
            }
        }
    }
    (title, tags)
}

pub(crate) fn title_for(content: &str, path: &Path) -> String {
    let (frontmatter_title, _) = parse_frontmatter(content);
    if !frontmatter_title.is_empty() {
        return frontmatter_title;
    }
    content
        .lines()
        .find_map(|line| line.trim().strip_prefix("# "))
        .map(str::trim)
        .filter(|title| !title.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| {
            path.file_stem()
                .and_then(|name| name.to_str())
                .unwrap_or("未命名文档")
                .replace('-', " ")
        })
}

pub(crate) fn document_matches_query(
    document: &Document,
    path: &Path,
    query: &str,
) -> Result<bool, String> {
    if query.is_empty() {
        return Ok(true);
    }
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let needle = query.to_lowercase();
    let body = body_for_word_count(&content).to_lowercase();
    Ok(document.title.to_lowercase().contains(&needle)
        || document.preview.to_lowercase().contains(&needle)
        || body.contains(&needle)
        || document
            .tags
            .iter()
            .any(|tag| tag.to_lowercase().contains(&needle)))
}

pub(crate) fn body_for_word_count(content: &str) -> &str {
    if let Some(stripped) = content.strip_prefix("---\n")
        && let Some(end) = stripped.find("\n---")
    {
        return &stripped[end + 5..];
    }
    content
}

pub(crate) fn document_from_file(
    id: String,
    path: &Path,
    workspace: &Path,
) -> Result<Document, String> {
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let relative = path
        .strip_prefix(workspace)
        .map_err(|e| e.to_string())?
        .to_string_lossy()
        .replace('\\', "/");
    let (frontmatter_title, tags) = parse_frontmatter(&content);
    let title = if frontmatter_title.is_empty() {
        title_for(&content, path)
    } else {
        frontmatter_title
    };
    let body = body_for_word_count(&content);
    let preview = body
        .lines()
        .filter(|line| !line.trim().is_empty() && !line.trim().starts_with('#'))
        .take(2)
        .collect::<Vec<_>>()
        .join(" ");
    let metadata = fs::metadata(path).map_err(|e| e.to_string())?;
    let updated_at = metadata
        .modified()
        .ok()
        .map(chrono::DateTime::<Utc>::from)
        .map(|time| time.to_rfc3339())
        .unwrap_or_else(|| Utc::now().to_rfc3339());
    let assets = list_document_assets(workspace, &relative, &content)?;
    Ok(Document {
        id,
        title,
        path: relative,
        updated_at,
        preview,
        word_count: body.split_whitespace().count(),
        char_count: body
            .chars()
            .filter(|character| !character.is_whitespace())
            .count(),
        tags,
        content_hash: digest(&content),
        assets,
    })
}

pub(crate) fn digest(content: &str) -> String {
    format!("{:x}", Sha256::digest(content.as_bytes()))
}

pub(crate) fn ensure_base_hash(content: &str, base_hash: Option<&str>) -> Result<(), String> {
    if base_hash.is_some_and(|expected| expected != digest(content)) {
        return Err("此文档已在其他位置修改。为避免覆盖，请重新载入后再操作。".to_string());
    }
    Ok(())
}
