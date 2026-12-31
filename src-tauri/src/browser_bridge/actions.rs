use super::{BrowserBridge, CdpTarget, cdp::cdp_command};
use serde_json::{Value, json};
use std::time::{Duration, Instant};

fn evaluate(target: &CdpTarget, expression: &str) -> Result<Value, String> {
    let result = cdp_command(
        &target.websocket_url,
        "Runtime.evaluate",
        json!({"expression":expression,"returnByValue":true}),
    )?;
    result
        .pointer("/result/result/value")
        .cloned()
        .ok_or("页面操作未返回结果".into())
}

pub(super) fn wait(target: &CdpTarget, element: &str) -> Result<Value, String> {
    let selector = match element {
        "file" => "input[type=file]",
        "editor" => "input[type=text],input:not([type]),textarea,[contenteditable=true]",
        "button" => "button,[role=button]",
        "video" => "video",
        _ => return Err("不支持的元素类型".into()),
    };
    let expression = format!(
        "Array.from(document.querySelectorAll('{selector}')).some(e=>!e.disabled && (e.type==='file'||e.getClientRects().length>0))"
    );
    let start = Instant::now();
    loop {
        if evaluate(target, &expression)? == true {
            return Ok(json!({"element":element,"ready":true}));
        }
        if start.elapsed() >= Duration::from_secs(5) {
            return Err(format!("等待 {element} 超时"));
        }
        std::thread::sleep(Duration::from_millis(200));
    }
}

fn screenshot(target: &CdpTarget) -> Result<Value, String> {
    for quality in [65, 30] {
        let result = cdp_command(
            &target.websocket_url,
            "Page.captureScreenshot",
            json!({"format":"jpeg","quality":quality,"captureBeyondViewport":false}),
        )?;
        let data = result
            .pointer("/result/data")
            .and_then(Value::as_str)
            .ok_or("截图失败")?;
        if data.len() < 190000 {
            return Ok(json!({"mimeType":"image/jpeg","base64":data}));
        }
    }
    Err("截图超过 MCP 返回上限，请缩小浏览器窗口".into())
}

fn scroll(target: &CdpTarget, pixels: i64) -> Result<Value, String> {
    if !(-2000..=2000).contains(&pixels) {
        return Err("滚动距离超过限制".into());
    }
    evaluate(
        target,
        &format!(
            "(()=>{{window.scrollBy({{top:{pixels},behavior:'instant'}});return {{scrollY:window.scrollY,atEnd:window.scrollY+innerHeight>=document.documentElement.scrollHeight}}}})()"
        ),
    )
}

fn visible_links(target: &CdpTarget) -> Result<Value, String> {
    evaluate(
        target,
        r#"({origin:location.origin,links:Array.from(document.links)
 .filter(a=>a.getClientRects().length && getComputedStyle(a).visibility==='visible' && a.innerText.trim())
 .slice(0,250).map(a=>({url:(a.origin+a.pathname).slice(0,512),videoId:a.pathname==="/watch" ? new URLSearchParams(a.search).get("v")?.slice(0,12) : undefined,title:a.innerText.trim().slice(0,200)}))})"#,
    )
}

impl BrowserBridge {
    pub(crate) fn links(&self, id: &str) -> Result<Value, String> {
        self.with_current(id, |page, _| visible_links(page))
    }

    pub(crate) fn screenshot(&self, id: &str) -> Result<Value, String> {
        self.with_current(id, |page, _| screenshot(page))
    }
    pub(crate) fn scroll(&self, id: &str, pixels: i64) -> Result<Value, String> {
        self.with_current(id, |page, _| scroll(page, pixels))
    }
    pub(crate) fn wait_for(&self, id: &str, element: &str) -> Result<Value, String> {
        self.with_current(id, |page, _| wait(page, element))
    }
}

#[test]
#[ignore = "requires installed Moltskin and a temporary isolated profile"]
fn isolated_chrome_fixture() {
    use super::tabs::get_json;
    let tmp = tempfile::tempdir().unwrap();
    let bridge = BrowserBridge::new(tmp.path().into()).unwrap();
    bridge.start().unwrap();
    let port = bridge.state.lock().unwrap().devtools_port.unwrap();
    let pages = get_json(&format!("http://127.0.0.1:{port}/json/list")).unwrap();
    let page = pages
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|v| serde_json::from_value::<CdpTarget>(v.clone()).ok())
        .find(|p| p.target_type == "page" && p.url == "about:blank")
        .unwrap();
    evaluate(&page,r#"(()=>{document.body.innerHTML='<input type=file><input placeholder="标题"><textarea></textarea><a href="https://example.com/test?private=1">Example</a><button>预览</button><div style="height:5000px"></div>';return true})()"#).unwrap();
    assert_eq!(
        visible_links(&page).unwrap()["links"][0]["url"],
        "https://example.com/test"
    );
    wait(&page, "file").unwrap();
    wait(&page, "editor").unwrap();
    assert!(wait(&page, "arbitrary").is_err());
    let path = tmp.path().join("sample.txt");
    std::fs::write(&path, "fixture").unwrap();
    super::forms::set_file_input_files(&page, 0, &[path]).unwrap();
    assert_eq!(
        evaluate(&page, "document.querySelector('input').files[0].name").unwrap(),
        "sample.txt"
    );
    assert_eq!(
        super::forms::fill_fields(
            &page,
            &[
                super::Field {
                    hints: &["标题"],
                    value: "测试",
                    multiline: false
                },
                super::Field {
                    hints: &["正文"],
                    value: "内容",
                    multiline: true
                }
            ]
        )
        .unwrap(),
        [true, true]
    );
    assert_eq!(
        evaluate(&page, "document.querySelector('textarea').value").unwrap(),
        "内容"
    );
    assert_eq!(scroll(&page, 300).unwrap()["scrollY"], 300);
    assert!(scroll(&page, 3000).is_err());
    assert!(
        screenshot(&page).unwrap()["base64"]
            .as_str()
            .unwrap()
            .starts_with("/9j/")
    );
    bridge.stop().unwrap();
}
