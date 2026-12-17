use super::CdpTarget;
use super::cdp::cdp_command;
use serde_json::Value;
use std::path::PathBuf;

pub(super) fn query_file_inputs(target: &CdpTarget) -> Result<Vec<u64>, String> {
    file_nodes(&mut super::cdp::Session::connect(&target.websocket_url)?)
}
fn file_nodes(session: &mut super::cdp::Session) -> Result<Vec<u64>, String> {
    let document = session.call(
        "DOM.getDocument",
        serde_json::json!({ "depth": 0, "pierce": true }),
    )?;
    if let Some(error) = document.get("error") {
        return Err(format!("读取页面 DOM 失败：{error}"));
    }
    let root = document
        .pointer("/result/root/nodeId")
        .and_then(Value::as_u64)
        .ok_or_else(|| "Chrome 未返回 DOM 根节点".to_string())?;
    let result = session.call(
        "DOM.querySelectorAll",
        serde_json::json!({ "nodeId": root, "selector": "input[type=file]" }),
    )?;
    if let Some(error) = result.get("error") {
        return Err(format!("定位文件上传控件失败：{error}"));
    }
    Ok(result
        .pointer("/result/nodeIds")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_u64)
        .collect())
}

pub(super) fn set_file_input_files(
    target: &CdpTarget,
    index: usize,
    files: &[PathBuf],
) -> Result<(), String> {
    let mut session = super::cdp::Session::connect(&target.websocket_url)?;
    let node_id = *file_nodes(&mut session)?
        .get(index)
        .ok_or("上传控件已变化")?;
    let paths = files
        .iter()
        .map(|path| path.to_string_lossy().to_string())
        .collect::<Vec<_>>();
    let result = session.call(
        "DOM.setFileInputFiles",
        serde_json::json!({ "nodeId": node_id, "files": paths }),
    )?;
    if let Some(error) = result.get("error") {
        return Err(format!("设置上传文件失败：{error}"));
    }
    Ok(())
}

pub(super) fn click_upload_trigger(target: &CdpTarget) -> Result<(), String> {
    let expression = r#"(() => {
      const visible = (el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      };
      const candidates = [...document.querySelectorAll('button, [role="button"], label')]
        .filter(visible)
        .filter((el) => /上传|选择文件|添加视频|添加图片|上传视频|上传图文/.test((el.innerText || el.textContent || '').trim()));
      if (candidates.length !== 1) return JSON.stringify({ clicked: false, count: candidates.length });
      const el = candidates[0];
      const disabled = el.disabled || el.getAttribute('aria-disabled') === 'true';
      if (disabled) return JSON.stringify({ clicked: false, count: 1, disabled: true });
      el.click();
      return JSON.stringify({ clicked: true, count: 1 });
    })()"#;
    let result = cdp_command(
        &target.websocket_url,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": expression,
            "returnByValue": true,
            "awaitPromise": true,
            "userGesture": true
        }),
    )?;
    let raw = result
        .pointer("/result/result/value")
        .and_then(Value::as_str)
        .ok_or_else(|| "页面未返回上传入口状态".to_string())?;
    let value: Value = serde_json::from_str(raw).map_err(|error| error.to_string())?;
    if value.get("clicked").and_then(Value::as_bool) == Some(true) {
        Ok(())
    } else {
        Err("未找到唯一可用的上传入口".to_string())
    }
}

#[derive(serde::Serialize)]
pub(crate) struct Field<'a> {
    pub hints: &'static [&'static str],
    pub value: &'a str,
    pub multiline: bool,
}

pub(super) fn fill_fields<const N: usize>(
    target: &CdpTarget,
    fields: &[Field<'_>; N],
) -> Result<[bool; N], String> {
    let encoded = serde_json::to_string(fields.as_slice()).map_err(|e| e.to_string())?;
    let expression = format!("{}({encoded})", include_str!("fill_fields.js"));
    if expression.len() > 60_000 {
        return Err("表单数据超过浏览器请求上限".to_string());
    }
    let result = cdp_command(
        &target.websocket_url,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": expression,
            "returnByValue": true,
            "awaitPromise": true,
            "userGesture": true
        }),
    )?;
    let raw = result
        .pointer("/result/result/value")
        .and_then(Value::as_str)
        .ok_or_else(|| "页面未返回表单填充状态".to_string())?;
    let results: Vec<bool> = serde_json::from_str(raw).map_err(|e| e.to_string())?;
    results
        .try_into()
        .map_err(|_| "页面返回的字段数量不匹配".to_string())
}

pub(super) fn click_exact_button(target: &CdpTarget, button_label: &str) -> Result<String, String> {
    let encoded_label = serde_json::to_string(button_label).map_err(|error| error.to_string())?;
    let expression = format!(
        r#"(() => {{
          const label = {encoded_label}.trim();
          const visible = (el) => {{
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
          }};
          const candidates = [...document.querySelectorAll('button, [role="button"], input[type="submit"]')]
            .filter(visible)
            .filter((el) => {{
              const text = el instanceof HTMLInputElement ? (el.value || '') : (el.innerText || el.textContent || '');
              return text.trim() === label;
            }});
          if (candidates.length !== 1) return JSON.stringify({{ clicked: false, count: candidates.length, reason: 'exact_match_count' }});
          const el = candidates[0];
          const disabled = el.disabled || el.getAttribute('aria-disabled') === 'true' || el.className?.toString().includes('disabled');
          if (disabled) return JSON.stringify({{ clicked: false, count: 1, reason: 'disabled' }});
          el.focus();
          el.click();
          return JSON.stringify({{ clicked: true, count: 1, label }});
        }})()"#
    );
    let result = cdp_command(
        &target.websocket_url,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": expression,
            "returnByValue": true,
            "awaitPromise": true,
            "userGesture": true
        }),
    )?;
    let raw = result
        .pointer("/result/result/value")
        .and_then(Value::as_str)
        .ok_or_else(|| "页面未返回提交按钮状态".to_string())?;
    let value: Value = serde_json::from_str(raw).map_err(|error| error.to_string())?;
    if value.get("clicked").and_then(Value::as_bool) == Some(true) {
        Ok(button_label.to_string())
    } else if value.get("reason").and_then(Value::as_str) == Some("disabled") {
        Err(format!("按钮“{button_label}”当前不可用"))
    } else {
        Err(format!(
            "未找到唯一且精确匹配“{button_label}”的提交按钮；匹配数 {}，未点击",
            value.get("count").and_then(Value::as_u64).unwrap_or(0)
        ))
    }
}
