use serde::{Deserialize, Serialize};

pub const DEFAULT_RUNTIME_TIMEOUT_MS: u64 = 5_000;

pub const CONTENT_KINDS: [ContentKind; 4] = [
    ContentKind::Video,
    ContentKind::ImageText,
    ContentKind::ImageArticle,
    ContentKind::Article,
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ContentKind {
    Video,
    ImageText,
    ImageArticle,
    Article,
}

impl ContentKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Video => "video",
            Self::ImageText => "imageText",
            Self::ImageArticle => "imageArticle",
            Self::Article => "article",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "video" => Some(Self::Video),
            "imageText" => Some(Self::ImageText),
            "imageArticle" => Some(Self::ImageArticle),
            "article" => Some(Self::Article),
            _ => None,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Video => "视频",
            Self::ImageText => "图文",
            Self::ImageArticle => "图文文章",
            Self::Article => "纯文章",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CapabilityLevel {
    Supported,
    Unsupported,
    Restricted,
    Experimental,
    Unavailable,
}

impl CapabilityLevel {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Supported => "supported",
            Self::Unsupported => "unsupported",
            Self::Restricted => "restricted",
            Self::Experimental => "experimental",
            Self::Unavailable => "unavailable",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "supported" => Some(Self::Supported),
            "unsupported" => Some(Self::Unsupported),
            "restricted" => Some(Self::Restricted),
            "experimental" => Some(Self::Experimental),
            "unavailable" => Some(Self::Unavailable),
            _ => None,
        }
    }

    pub fn is_declarable(self) -> bool {
        !matches!(self, Self::Unavailable)
    }

    pub fn can_publish(self) -> bool {
        matches!(self, Self::Supported | Self::Experimental)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginType {
    Adapter,
}

impl PluginType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Adapter => "adapter",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RuntimeKind {
    CoreTestRunner,
    Executable,
}

impl RuntimeKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::CoreTestRunner => "coreTestRunner",
            Self::Executable => "executable",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AdapterRuntimeManifest {
    pub kind: RuntimeKind,
    #[serde(default)]
    pub profile: Option<String>,
    #[serde(default = "default_timeout_ms")]
    pub timeout_ms: u64,
}

fn default_timeout_ms() -> u64 {
    DEFAULT_RUNTIME_TIMEOUT_MS
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CapabilityDeclaration {
    pub kind: ContentKind,
    pub read: CapabilityLevel,
    pub publish: CapabilityLevel,
    #[serde(default)]
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct McpManifest {
    pub transport: String,
    #[serde(default)]
    pub command: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
}
