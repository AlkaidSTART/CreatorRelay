mod live;
mod profile;
mod publishing;

pub(super) const PLATFORM: super::Platform = super::Platform {
    profile: profile::profile,
    live: live::RULES,
    stage_url: publishing::stage_url,
    format_tags: |tags| tags.join(","),
};
