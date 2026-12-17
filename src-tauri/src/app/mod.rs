mod setup;
mod state;
use crate::logging;

pub(crate) use setup::initialize;
pub(crate) use state::AppState;

pub(crate) fn log_command_outcome<T>(
    state: &AppState,
    stage: &str,
    context: &str,
    result: &Result<T, String>,
) {
    let message = match result {
        Ok(_) => format!("成功 context={context}"),
        Err(error) => format!("失败 context={context} error={error}"),
    };
    let level = if result.is_ok() { "info" } else { "error" };
    let _ = logging::append_log(&state.log_path, level, stage, &message);
}
