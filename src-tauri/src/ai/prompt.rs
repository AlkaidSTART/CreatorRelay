use super::{AiGenerateRequest, MAX_CONTEXT_CHARS};
use crate::content::ContentKind;

fn operation_instruction(operation: &str, kind: ContentKind) -> Result<&'static str, String> {
    match (operation, kind) {
        (
            "title",
            ContentKind::Video
            | ContentKind::ImageText
            | ContentKind::ImageArticle
            | ContentKind::Article,
        ) => Ok("只生成一个可直接使用的中文标题，不要解释，不要引号。"),
        (
            "summary",
            ContentKind::ImageArticle
            | ContentKind::Article
            | ContentKind::Video
            | ContentKind::ImageText,
        ) => Ok("生成一段简洁的中文摘要或短文案，不要添加标题，不要解释。"),
        ("description", ContentKind::Video) => {
            Ok("生成一段视频简介，保留原意，不要使用 Markdown 标题。")
        }
        ("shortCopy", ContentKind::ImageText) => {
            Ok("生成适合图集发布的短文案，可包含少量 emoji，不要编造素材。")
        }
        ("polish", _) => Ok("在不改变事实与结构的前提下润色文本，只返回润色后的正文。"),
        ("structure", ContentKind::ImageArticle | ContentKind::Article) => {
            Ok("重组文章结构并返回完整 Markdown 正文，保留事实与图片引用。")
        }
        ("tone", _) => Ok("按用户要求转换语气，只返回转换后的正文。"),
        ("contentCheck", _) => Ok("检查内容的事实一致性、表达与平台适配问题，输出简明问题列表。"),
        ("custom", _) => Ok("遵循用户的自定义指令，只返回可直接使用的结果。"),
        _ => Err("当前内容形态不支持该 AI 操作".to_string()),
    }
}

fn kind_label(kind: ContentKind) -> &'static str {
    match kind {
        ContentKind::Video => "视频",
        ContentKind::ImageText => "图文",
        ContentKind::ImageArticle => "图文文章",
        ContentKind::Article => "纯文章",
    }
}

pub fn build_prompt(request: &AiGenerateRequest) -> Result<String, String> {
    let instruction = operation_instruction(&request.operation, request.content_kind)?;
    if request.context.chars().count() > MAX_CONTEXT_CHARS {
        return Err(format!(
            "发送给模型的正文不能超过 {MAX_CONTEXT_CHARS} 个字符"
        ));
    }
    let media = request
        .media_metadata
        .iter()
        .map(|item| {
            format!(
                "- 类型：{}；原始文件名：{}；MIME：{}；大小：{} bytes；顺序：{}；说明：{}",
                item.kind,
                if item.file_name.is_empty() {
                    "未命名"
                } else {
                    &item.file_name
                },
                item.mime_type,
                item.byte_size,
                item.order,
                if item.caption.is_empty() {
                    "无"
                } else {
                    &item.caption
                }
            )
        })
        .collect::<Vec<_>>()
        .join("\n");
    let extra = request
        .instruction
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| format!("\n用户附加要求：{value}"))
        .unwrap_or_default();
    Ok(format!(
        "你是 CreatorRelay 的{}写作助手。\n任务：{instruction}\n内容形态：{}\n当前标题：{}\n{extra}\n\n仅基于以下用户确认发送的文本与素材元数据工作，不得编造未提供的素材：\n<context>\n{}\n</context>\n\n<media_metadata>\n{}\n</media_metadata>",
        kind_label(request.content_kind),
        kind_label(request.content_kind),
        if request.title.trim().is_empty() {
            "（无）"
        } else {
            request.title.trim()
        },
        request.context,
        if media.is_empty() {
            "（无素材）"
        } else {
            &media
        }
    ))
}
