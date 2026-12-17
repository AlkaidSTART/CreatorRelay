mod live;
mod profile;

pub(super) const PLATFORM: super::Platform = super::Platform {
    profile: profile::profile,
    live: live::RULES,
    stage_url: super::default_stage_url,
    format_tags: super::default_tags,
};
