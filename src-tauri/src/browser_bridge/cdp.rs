use super::MAX_DEBUGGER_JSON;
use base64::Engine as _;
use serde_json::Value;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::time::Duration;
use url::Url;
use uuid::Uuid;

pub(super) fn cdp_command(
    websocket_url: &str,
    method: &str,
    params: Value,
) -> Result<Value, String> {
    let mut session = Session::connect(websocket_url)?;
    if method == "Page.navigate" || method == "Page.enable" {
        session.set_timeout(20)?;
    }
    session
        .call(method, params)
        .map_err(|e| format!("{method}: {e}"))
}

pub(super) struct Session {
    stream: TcpStream,
    id: u64,
}
impl Session {
    pub(super) fn connect(websocket_url: &str) -> Result<Self, String> {
        let url = Url::parse(websocket_url).map_err(|error| error.to_string())?;
        let host = url
            .host_str()
            .ok_or_else(|| "WebSocket 地址无主机".to_string())?;
        if host != "127.0.0.1" && host != "localhost" {
            return Err("仅允许本机 Chrome DevTools WebSocket".to_string());
        }
        let port = url
            .port()
            .ok_or_else(|| "WebSocket 地址缺少端口".to_string())?;
        let path = format!(
            "{}{}",
            url.path(),
            url.query()
                .map(|query| format!("?{query}"))
                .unwrap_or_default()
        );
        let mut stream = TcpStream::connect((host, port))
            .map_err(|error| format!("连接 Chrome DevTools 失败：{error}"))?;
        stream
            .set_read_timeout(Some(Duration::from_secs(6)))
            .map_err(|error| error.to_string())?;
        stream
            .set_write_timeout(Some(Duration::from_secs(6)))
            .map_err(|error| error.to_string())?;
        let key = base64::engine::general_purpose::STANDARD.encode(Uuid::new_v4().as_bytes());
        write!(stream, "GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").map_err(|error| error.to_string())?;
        stream.flush().map_err(|error| error.to_string())?;
        let mut reader = BufReader::new(stream);
        let mut response = String::new();
        loop {
            response.clear();
            reader
                .read_line(&mut response)
                .map_err(|error| error.to_string())?;
            if response == "\r\n" || response.is_empty() {
                break;
            }
            if response.starts_with("HTTP/") && !response.contains("101") {
                return Err(format!(
                    "Chrome DevTools WebSocket 握手失败：{}",
                    response.trim()
                ));
            }
        }
        Ok(Self {
            stream: reader.into_inner(),
            id: 0,
        })
    }
    pub(super) fn socket(&self) -> Result<TcpStream, String> {
        self.stream.try_clone().map_err(|e| e.to_string())
    }
    pub(super) fn cast(&mut self, mut deliver: impl FnMut(String) -> bool) -> Result<(), String> {
        self.stream
            .set_read_timeout(None)
            .map_err(|e| e.to_string())?;
        self.stream.set_nodelay(true).map_err(|e| e.to_string())?;
        // Read the initial frame even if Chromium sends it before the command response.
        self.id += 1;
        let start = self.id;
        let msg = serde_json::json!({"id":start,"method":"Page.startScreencast","params":{"format":"jpeg","quality":77,"everyNthFrame":1}});
        send_ws_text(&mut self.stream, msg.to_string().as_bytes())?;
        let mut last = None;
        while let Some((op, data)) = read_ws_frame(&mut self.stream)? {
            if op == 8 {
                break;
            }
            if op != 1 {
                continue;
            }
            let mut event: Value = serde_json::from_slice(&data).map_err(|e| e.to_string())?;
            if event["id"] == start && event.get("error").is_some() {
                return Err("启动实时画面失败".into());
            }
            if event["method"] != "Page.screencastFrame" {
                continue;
            }
            self.id += 1;
            let ack = serde_json::json!({"id":self.id,"method":"Page.screencastFrameAck","params":{"sessionId":event["params"]["sessionId"]}});
            send_ws_text(&mut self.stream, ack.to_string().as_bytes())?;
            if let Value::String(jpeg) = event["params"]["data"].take() {
                if let Some(t) = last {
                    let elapsed = std::time::Instant::now().duration_since(t);
                    if elapsed < std::time::Duration::from_millis(25) {
                        std::thread::sleep(std::time::Duration::from_millis(25) - elapsed)
                    }
                }
                last = Some(std::time::Instant::now());
                if !deliver(jpeg) {
                    break;
                }
            }
        }
        Ok(())
    }
    pub(super) fn set_timeout(&self, seconds: u64) -> Result<(), String> {
        self.stream
            .set_read_timeout(Some(Duration::from_secs(seconds)))
            .map_err(|e| e.to_string())
    }
    pub(super) fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        self.id += 1;
        let id = self.id;
        let request = serde_json::json!({"id":id,"method":method,"params":params}).to_string();
        send_ws_text(&mut self.stream, request.as_bytes())?;
        loop {
            let Some((opcode, payload)) = read_ws_frame(&mut self.stream)? else {
                return Err("浏览器连接已结束".into());
            };
            if opcode == 8 {
                return Err("Chrome DevTools WebSocket 已关闭".to_string());
            }
            if opcode != 1 {
                continue;
            }
            let value: Value =
                serde_json::from_slice(&payload).map_err(|error| error.to_string())?;
            if value.get("id").and_then(Value::as_u64) == Some(id) {
                return Ok(value);
            }
        }
    }
}
fn send_ws_text(stream: &mut TcpStream, payload: &[u8]) -> Result<(), String> {
    let mut frame = vec![0x81];
    if payload.len() < 126 {
        frame.push(0x80 | payload.len() as u8);
    } else if payload.len() <= u16::MAX as usize {
        frame.push(0x80 | 126);
        frame.extend_from_slice(&(payload.len() as u16).to_be_bytes());
    } else if payload.len() <= 96 * 1024 * 1024 {
        frame.push(0x80 | 127);
        frame.extend_from_slice(&(payload.len() as u64).to_be_bytes());
    } else {
        return Err("CDP 请求超过 WebSocket 帧限制".to_string());
    }
    let mask = Uuid::new_v4().as_bytes()[..4].to_vec();
    frame.extend_from_slice(&mask);
    frame.extend(
        payload
            .iter()
            .enumerate()
            .map(|(index, byte)| byte ^ mask[index % 4]),
    );
    stream
        .write_all(&frame)
        .map_err(|error| error.to_string())?;
    stream.flush().map_err(|error| error.to_string())
}

fn read_ws_frame(stream: &mut TcpStream) -> Result<Option<(u8, Vec<u8>)>, String> {
    let mut header = [0u8; 2];
    match stream.read_exact(&mut header) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(error) => return Err(format!("读取 Chrome DevTools WebSocket 失败：{error}")),
    }
    let opcode = header[0] & 0x0f;
    let masked = header[1] & 0x80 != 0;
    let mut length = (header[1] & 0x7f) as u64;
    if length == 126 {
        let mut bytes = [0u8; 2];
        stream
            .read_exact(&mut bytes)
            .map_err(|error| error.to_string())?;
        length = u16::from_be_bytes(bytes) as u64;
    } else if length == 127 {
        let mut bytes = [0u8; 8];
        stream
            .read_exact(&mut bytes)
            .map_err(|error| error.to_string())?;
        length = u64::from_be_bytes(bytes);
    }
    if length > MAX_DEBUGGER_JSON as u64 {
        return Err("CDP WebSocket 帧超过大小限制".to_string());
    }
    let mut mask = [0u8; 4];
    if masked {
        stream
            .read_exact(&mut mask)
            .map_err(|error| error.to_string())?;
    }
    let mut payload = vec![0u8; length as usize];
    stream
        .read_exact(&mut payload)
        .map_err(|error| error.to_string())?;
    if masked {
        for (index, byte) in payload.iter_mut().enumerate() {
            *byte ^= mask[index % 4];
        }
    }
    Ok(Some((opcode, payload)))
}
