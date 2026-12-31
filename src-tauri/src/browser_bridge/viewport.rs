// Interactive display for the desktop user only. No arbitrary CDP or script IPC.
use super::{
    BrowserBridge, CdpTarget,
    cdp::Session,
    tabs::{ensure_local_debugger_target, get_json, url_matches_platform_id},
};
use crate::app::AppState;
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::State;
use url::Url;

impl BrowserBridge {
    pub(super) fn present(&self, id: &str) -> Result<(), String> {
        self.state.lock().map_err(|e| e.to_string())?.presentation =
            Some((uuid::Uuid::new_v4().to_string(), id.to_owned()));
        Ok(())
    }
    fn display_tabs(&self) -> Result<Vec<CdpTarget>, String> {
        let port = self
            .state
            .lock()
            .map_err(|e| e.to_string())?
            .devtools_port
            .ok_or("浏览器已关闭")?;
        let list = get_json(&format!("http://127.0.0.1:{port}/json/list"))?;
        Ok(list
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|t| serde_json::from_value::<CdpTarget>(t.clone()).ok())
            .filter(|t| {
                t.target_type == "page"
                    && ensure_local_debugger_target(t, port).is_ok()
                    && Url::parse(&t.url).is_ok_and(|u| u.scheme() == "https")
            })
            .collect())
    }
}

#[tauri::command(async)]
pub(crate) fn browser_link(
    state: State<'_, AppState>,
    platform_id: String,
    url: String,
) -> Result<(), String> {
    let official_source = crate::ecosystem::platform_admission(&platform_id)?
        .is_some_and(|a| a.official_sources.iter().any(|source| source.url == url));
    let configured = if official_source {
        url.clone()
    } else {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        crate::creator_centers::list(&db, Some(&platform_id))?
            .into_iter()
            .next()
            .ok_or("未配置平台")?
            .url
    };
    let allowed = Url::parse(&configured).map_err(|_| "平台配置无效")?;
    let dest = Url::parse(&url).map_err(|_| "无效链接")?;
    if !url_matches_platform_id(&platform_id, &allowed, &url)
        || !dest.username().is_empty()
        || dest.password().is_some()
        || dest.port().is_some()
    {
        return Err("只能在平台内打开对应站点的 HTTPS 链接".into());
    }
    let b = &state.browser_bridge;
    let _guard = b.operations.lock().map_err(|e| e.to_string())?;
    b.start_internal()?;
    let port = b
        .state
        .lock()
        .map_err(|e| e.to_string())?
        .devtools_port
        .ok_or("浏览器未启动")?;
    let target = super::tabs::new_tab(port, &url)?;
    b.present(&target.id)
}

fn call(c: &mut Session, method: &str, args: Value) -> Result<Value, String> {
    let response = c.call(method, args)?;
    if response.get("error").is_some() {
        return Err(format!("浏览器操作失败：{method}"));
    }
    Ok(response["result"].clone())
}
fn frame(tab: &CdpTarget) -> Result<Value, String> {
    let mut c = Session::connect(&tab.websocket_url)?;
    let size = call(&mut c, "Page.getLayoutMetrics", json!({}))?;
    let shot = call(
        &mut c,
        "Page.captureScreenshot",
        json!({"format":"jpeg","quality":78,"captureBeyondViewport":false,"optimizeForSpeed":true}),
    )?;
    Ok(
        json!({"id":tab.id,"data":shot["data"],"width":size["cssVisualViewport"]["clientWidth"],"height":size["cssVisualViewport"]["clientHeight"]}),
    )
}

// Keep frame reads independent of the automation lock so users see pending operations.
#[tauri::command(async)]
pub(crate) fn browser_view(
    state: State<'_, AppState>,
    selected: Option<String>,
    visible: bool,
) -> Result<Value, String> {
    let b = &state.browser_bridge;
    let (generation, preferred) = {
        let mut s = b.state.lock().map_err(|e| e.to_string())?;
        if s.child
            .as_mut()
            .is_none_or(|p| !matches!(p.try_wait(), Ok(None)))
            || s.devtools_port.is_none()
        {
            return Ok(Value::Null);
        }
        let Some(pair) = s.presentation.clone() else {
            return Ok(Value::Null);
        };
        pair
    };
    let mut out = json!({"generation":generation,"preferred":preferred});
    if visible {
        let tabs = b.display_tabs()?;
        out["tabs"]=Value::Array(tabs.iter().map(|t|json!({"id":t.id,"title":t.title,"origin":Url::parse(&t.url).unwrap().origin().ascii_serialization()})).collect());
        if let Some(tab) = tabs
            .iter()
            .find(|t| Some(&t.id) == selected.as_ref())
            .or_else(|| tabs.iter().find(|t| t.id == preferred))
            .or_else(|| tabs.first())
        {
            out["frame"] = frame(tab)?;
        }
    }
    Ok(out)
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub(crate) enum Input {
    Mouse {
        x: f64,
        y: f64,
        phase: String,
        buttons: u8,
        count: u8,
    },
    Wheel {
        x: f64,
        y: f64,
        dx: f64,
        dy: f64,
    },
    Key {
        key: String,
        code: String,
        vk: u16,
        modifiers: u8,
        down: bool,
    },
    Text {
        text: String,
    },
    Reload,
    Back,
    Forward,
    Activate,
    Close,
}
fn dispatch(tab: &CdpTarget, input: Input) -> Result<(), String> {
    let mut c = Session::connect(&tab.websocket_url)?;
    match input {
        Input::Mouse {
            x,
            y,
            phase,
            buttons,
            count,
        } => {
            if !matches!(
                phase.as_str(),
                "mousePressed" | "mouseReleased" | "mouseMoved"
            ) {
                return Err("无效指针操作".into());
            }
            call(
                &mut c,
                "Input.dispatchMouseEvent",
                json!({"type":phase,"x":x,"y":y,"buttons":buttons,"button":if phase=="mouseMoved" && buttons==0{"none"}else{"left"},"clickCount":count}),
            )?;
        }
        Input::Wheel { x, y, dx, dy } => {
            call(
                &mut c,
                "Input.dispatchMouseEvent",
                json!({"type":"mouseWheel","x":x,"y":y,"deltaX":dx,"deltaY":dy}),
            )?;
        }
        Input::Key {
            key,
            code,
            vk,
            modifiers,
            down,
        } => {
            let text = if key == "Enter" && down { "\r" } else { "" };
            call(
                &mut c,
                "Input.dispatchKeyEvent",
                json!({"type":if down{"keyDown"}else{"keyUp"},"key":key,"code":code,"windowsVirtualKeyCode":vk,"modifiers":modifiers,"text":text}),
            )?;
        }
        Input::Text { text } => {
            if text.len() > 65536 {
                return Err("单次输入过长".into());
            }
            call(&mut c, "Input.insertText", json!({"text":text}))?;
        }
        Input::Reload => {
            call(&mut c, "Page.reload", json!({}))?;
        }
        Input::Activate => {
            call(&mut c, "Page.bringToFront", json!({}))?;
        }
        Input::Close => {
            call(&mut c, "Target.closeTarget", json!({"targetId":tab.id}))?;
        }
        Input::Back | Input::Forward => {
            let h = call(&mut c, "Page.getNavigationHistory", json!({}))?;
            let i = h["currentIndex"].as_i64().ok_or("无历史记录")?
                + if matches!(input, Input::Back) { -1 } else { 1 };
            let entry = &h["entries"][i as usize];
            if entry["url"]
                .as_str()
                .is_some_and(|u| u.starts_with("https://"))
            {
                call(
                    &mut c,
                    "Page.navigateToHistoryEntry",
                    json!({"entryId":entry["id"]}),
                )?;
            }
        }
    }
    Ok(())
}
#[tauri::command(async)]
pub(crate) fn browser_input(
    state: State<'_, AppState>,
    id: String,
    origin: String,
    input: Input,
) -> Result<(), String> {
    let b = &state.browser_bridge;
    let tab = b
        .display_tabs()?
        .into_iter()
        .find(|t| {
            t.id == id
                && Url::parse(&t.url).is_ok_and(|u| u.origin().ascii_serialization() == origin)
        })
        .ok_or("页面已切换，请重新操作")?;
    dispatch(&tab, input)
}

// Resolve the node before opening the picker. A navigation invalidates the node
// instead of delivering the chosen files to a different document.
#[tauri::command(async)]
pub(crate) fn browser_pick_files(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    origin: String,
) -> Result<(), String> {
    use tauri_plugin_dialog::DialogExt;
    let tab = state
        .browser_bridge
        .display_tabs()?
        .into_iter()
        .find(|t| {
            t.id == id
                && Url::parse(&t.url).is_ok_and(|u| u.origin().ascii_serialization() == origin)
        })
        .ok_or("页面已切换")?;
    let mut c = Session::connect(&tab.websocket_url)?;
    let root = call(&mut c, "DOM.getDocument", json!({"depth":0}))?;
    let fields = call(
        &mut c,
        "DOM.querySelectorAll",
        json!({"nodeId":root["root"]["nodeId"],"selector":"input[type=file]:not([disabled])"}),
    )?;
    let nodes = fields["nodeIds"].as_array().ok_or("找不到上传控件")?;
    if nodes.len() != 1 {
        return Err("请先进入只有一个可用上传控件的编辑页面".into());
    }
    let Some(chosen) = app
        .dialog()
        .file()
        .set_title(format!("上传到 {origin}"))
        .blocking_pick_files()
    else {
        return Ok(());
    };
    let files = chosen
        .into_iter()
        .map(|f| f.into_path().map_err(|e| e.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    call(
        &mut c,
        "DOM.setFileInputFiles",
        json!({"nodeId":nodes[0],"files":files}),
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "requires Moltskin kernel, local blank page only"]
    fn local_viewport_input() {
        let tmp = tempfile::tempdir().unwrap();
        let b = BrowserBridge::new(tmp.path().to_owned()).unwrap();
        b.start().unwrap();
        let port = b.state.lock().unwrap().devtools_port.unwrap();
        let list = get_json(&format!("http://127.0.0.1:{port}/json/list")).unwrap();
        let tab: CdpTarget = serde_json::from_value(
            list.as_array()
                .unwrap()
                .iter()
                .find(|v| v["url"] == "about:blank")
                .unwrap()
                .clone(),
        )
        .unwrap();
        let mut c = Session::connect(&tab.websocket_url).unwrap();
        call(&mut c,"Runtime.evaluate",json!({"expression":"document.body.innerHTML='<input style=\"position:absolute;top:0;left:0;width:300px;height:70px\"><div style=\"height:3000px\"></div>';true"})).unwrap();
        let shot = frame(&tab).unwrap();
        assert!(shot["width"].as_f64().unwrap() > 600.);
        assert!(shot["data"].as_str().unwrap().starts_with("/9j/"));
        for (phase, buttons) in [("mousePressed", 1), ("mouseReleased", 0)] {
            dispatch(
                &tab,
                Input::Mouse {
                    x: 40.,
                    y: 20.,
                    phase: phase.into(),
                    buttons,
                    count: 1,
                },
            )
            .unwrap();
        }
        dispatch(
            &tab,
            Input::Text {
                text: "内部测试A".into(),
            },
        )
        .unwrap();
        dispatch(
            &tab,
            Input::Key {
                key: "Backspace".into(),
                code: "Backspace".into(),
                vk: 8,
                modifiers: 0,
                down: true,
            },
        )
        .unwrap();
        dispatch(
            &tab,
            Input::Wheel {
                x: 400.,
                y: 200.,
                dx: 0.,
                dy: 250.,
            },
        )
        .unwrap();
        std::thread::sleep(std::time::Duration::from_millis(300));
        let check=call(&mut c,"Runtime.evaluate",json!({"expression":"[document.querySelector('input').value,scrollY>0]","returnByValue":true})).unwrap();
        assert_eq!(check["result"]["value"], json!(["内部测试", true]));
        b.stop().unwrap();
    }
}
