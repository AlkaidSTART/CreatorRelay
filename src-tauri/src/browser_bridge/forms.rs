use super::CdpTarget;
use super::cdp::cdp_command;
use serde_json::Value;
use std::path::PathBuf;

pub(super) fn query_file_inputs(target: &CdpTarget) -> Result<Vec<u64>, String> {
    let document = cdp_command(
        &target.websocket_url,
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
    let result = cdp_command(
        &target.websocket_url,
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
    node_id: u64,
    files: &[PathBuf],
) -> Result<(), String> {
    let paths = files
        .iter()
        .map(|path| path.to_string_lossy().to_string())
        .collect::<Vec<_>>();
    let result = cdp_command(
        &target.websocket_url,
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

pub(super) fn fill_publish_form(
    target: &CdpTarget,
    title: &str,
    body: &str,
    tags: &[String],
) -> Result<(bool, bool, usize), String> {
    let encoded_title = serde_json::to_string(title).map_err(|error| error.to_string())?;
    let encoded_body = serde_json::to_string(body).map_err(|error| error.to_string())?;
    let encoded_tags = serde_json::to_string(tags).map_err(|error| error.to_string())?;
    let expression = format!(
        r#"(() => {{
          const titleValue = {encoded_title};
          const bodyValue = {encoded_body};
          const tagValues = {encoded_tags};
          const visible = (el) => {{
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0 && !el.disabled;
          }};
          const descriptor = (el) => [
            el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('name'),
            el.getAttribute('id'), el.getAttribute('data-placeholder'), el.className
          ].filter(Boolean).join(' ');
          const setNativeValue = (el, value) => {{
            el.focus();
            if (el instanceof HTMLInputElement) {{
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
              setter?.call(el, value);
            }} else if (el instanceof HTMLTextAreaElement) {{
              const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
              setter?.call(el, value);
            }} else if (el.isContentEditable) {{
              el.textContent = value;
            }} else {{
              return false;
            }}
            el.dispatchEvent(new InputEvent('input', {{ bubbles: true, inputType: 'insertText', data: value }}));
            el.dispatchEvent(new Event('change', {{ bubbles: true }}));
            return true;
          }};
          const fields = [...document.querySelectorAll('input:not([type=file]), textarea, [contenteditable="true"]')].filter(visible);
          const titleEl = fields.find((el) => /标题|title/i.test(descriptor(el)));
          const titleFilled = titleEl ? setNativeValue(titleEl, titleValue) : false;
          const bodyCandidates = fields.filter((el) => el !== titleEl && (el instanceof HTMLTextAreaElement || el.isContentEditable));
          const bodyEl = bodyCandidates.find((el) => /正文|内容|描述|简介|body|content/i.test(descriptor(el))) || bodyCandidates[0];
          const bodyFilled = bodyValue && bodyEl ? setNativeValue(bodyEl, bodyValue) : false;
          const tagEl = fields.find((el) => el !== titleEl && el !== bodyEl && /标签|话题|tag|topic/i.test(descriptor(el)));
          const tagsFilled = tagValues.length && tagEl ? Number(setNativeValue(tagEl, tagValues.map((tag) => `#${{tag}}`).join(' '))) : 0;
          return JSON.stringify({{ titleFilled, bodyFilled, tagsFilled }});
        }})()"#
    );
    if expression.len() > 60_000 {
        return Err("标题与正文过大，浏览器暂存请求超过安全上限；请使用人工发布包".to_string());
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
    let value: Value = serde_json::from_str(raw).map_err(|error| error.to_string())?;
    Ok((
        value
            .get("titleFilled")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        value
            .get("bodyFilled")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        value.get("tagsFilled").and_then(Value::as_u64).unwrap_or(0) as usize,
    ))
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
