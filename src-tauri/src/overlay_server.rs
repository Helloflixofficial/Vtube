// ============================================================
// overlay_server.rs — Local HTTP + SSE Browser Source Overlay
// Zero extra dependencies: uses tokio (already in Cargo.toml)
// ============================================================

use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{broadcast, watch};

/// Snapshot pushed to OBS Browser Source clients and returned by `/api/state`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayState {
    pub expression: String,
    pub speaking: bool,
    pub mic_level: u8,
    pub background: String,
    pub avatar_scale: f64,
}

impl Default for OverlayState {
    fn default() -> Self {
        Self {
            expression: "normal".to_string(),
            speaking: false,
            mic_level: 0,
            background: "transparent".to_string(),
            avatar_scale: 1.0,
        }
    }
}

/// Public status reported to the Tauri frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayServerStatus {
    pub running: bool,
    pub port: u16,
    pub url: String,
}

struct ServerHandle {
    port: u16,
    shutdown_tx: watch::Sender<bool>,
}

/// Manages the lifecycle and live broadcast state of the local browser-source server.
pub struct OverlayServer {
    handle: Mutex<Option<ServerHandle>>,
    state: Arc<Mutex<OverlayState>>,
    tx: broadcast::Sender<OverlayState>,
}

impl Default for OverlayServer {
    fn default() -> Self {
        let (tx, _) = broadcast::channel(32);
        Self {
            handle: Mutex::new(None),
            state: Arc::new(Mutex::new(OverlayState::default())),
            tx,
        }
    }
}

impl OverlayServer {
    /// Return the current status of the overlay server.
    pub fn status(&self) -> OverlayServerStatus {
        match self.handle.lock().ok().and_then(|h| h.as_ref().map(|s| s.port)) {
            Some(port) => OverlayServerStatus {
                running: true,
                port,
                url: format!("http://127.0.0.1:{port}/"),
            },
            None => OverlayServerStatus {
                running: false,
                port: 0,
                url: String::new(),
            },
        }
    }

    /// Update the live state and notify all connected browser-source clients.
    pub fn publish_state(&self, next: OverlayState) {
        if let Ok(mut guard) = self.state.lock() {
            *guard = next.clone();
        }
        // Ignore SendError when no browser-source clients are currently connected.
        let _ = self.tx.send(next);
    }

    /// Start listening on `127.0.0.1:port`. Returns `Err` if already running or bind fails.
    pub async fn start(&self, port: u16) -> Result<OverlayServerStatus, String> {
        {
            let guard = self.handle.lock().map_err(|e| format!("lock poisoned: {e}"))?;
            if let Some(existing) = guard.as_ref() {
                return Ok(OverlayServerStatus {
                    running: true,
                    port: existing.port,
                    url: format!("http://127.0.0.1:{}/", existing.port),
                });
            }
        }

        let addr = SocketAddr::from(([127, 0, 0, 1], port));
        let listener = TcpListener::bind(addr)
            .await
            .map_err(|e| format!("failed to bind overlay server on {addr}: {e}"))?;
        let bound_port = listener
            .local_addr()
            .map_err(|e| format!("failed to read local addr: {e}"))?
            .port();

        let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
        let state = Arc::clone(&self.state);
        let tx = self.tx.clone();

        tokio::spawn(async move {
            log::info!("Overlay browser-source server listening on http://127.0.0.1:{bound_port}/");
            loop {
                tokio::select! {
                    changed = shutdown_rx.changed() => {
                        if changed.is_err() || *shutdown_rx.borrow() {
                            log::info!("Overlay browser-source server stopping");
                            break;
                        }
                    }
                    accepted = listener.accept() => {
                        match accepted {
                            Ok((stream, _peer)) => {
                                let state = Arc::clone(&state);
                                let tx = tx.clone();
                                tokio::spawn(async move {
                                    if let Err(err) = handle_connection(stream, state, tx).await {
                                        log::debug!("overlay client error: {err}");
                                    }
                                });
                            }
                            Err(err) => {
                                log::warn!("overlay accept error: {err}");
                            }
                        }
                    }
                }
            }
        });

        let mut guard = self.handle.lock().map_err(|e| format!("lock poisoned: {e}"))?;
        *guard = Some(ServerHandle {
            port: bound_port,
            shutdown_tx,
        });

        Ok(OverlayServerStatus {
            running: true,
            port: bound_port,
            url: format!("http://127.0.0.1:{bound_port}/"),
        })
    }

    /// Stop the overlay server if running.
    pub fn stop(&self) -> OverlayServerStatus {
        if let Ok(mut guard) = self.handle.lock() {
            if let Some(handle) = guard.take() {
                let _ = handle.shutdown_tx.send(true);
            }
        }
        OverlayServerStatus {
            running: false,
            port: 0,
            url: String::new(),
        }
    }
}

const MAX_REQUEST_BYTES: usize = 64 * 1024;

fn parse_content_length(headers: &str) -> usize {
    headers
        .lines()
        .find_map(|line| {
            let (name, value) = line.split_once(':')?;
            if name.trim().eq_ignore_ascii_case("content-length") {
                value.trim().parse::<usize>().ok()
            } else {
                None
            }
        })
        .unwrap_or(0)
}

async fn read_http_request(stream: &mut TcpStream) -> Result<Option<(String, String)>, String> {
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 2048];
    let mut header_end: Option<usize> = None;
    let mut content_length: usize = 0;

    loop {
        let n = stream
            .read(&mut chunk)
            .await
            .map_err(|e| format!("read error: {e}"))?;
        if n == 0 {
            if buf.is_empty() {
                return Ok(None);
            }
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
        if buf.len() > MAX_REQUEST_BYTES {
            return Err("request exceeds maximum allowed size".to_string());
        }

        if header_end.is_none() {
            if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                header_end = Some(pos + 4);
                let headers_str = String::from_utf8_lossy(&buf[..pos]);
                content_length = parse_content_length(&headers_str);
            }
        }

        if let Some(end) = header_end {
            if buf.len() >= end.saturating_add(content_length) {
                break;
            }
        }
    }

    let end = match header_end {
        Some(pos) => pos,
        None => return Ok(Some((String::from_utf8_lossy(&buf).into_owned(), String::new()))),
    };
    let headers = String::from_utf8_lossy(&buf[..end - 4]).into_owned();
    let body_end = buf.len().min(end.saturating_add(content_length));
    let body = String::from_utf8_lossy(&buf[end..body_end]).into_owned();
    Ok(Some((headers, body)))
}

async fn handle_connection(
    mut stream: TcpStream,
    state: Arc<Mutex<OverlayState>>,
    tx: broadcast::Sender<OverlayState>,
) -> Result<(), String> {
    let Some((headers, body)) = read_http_request(&mut stream).await? else {
        return Ok(());
    };

    let request_line = headers.lines().next().unwrap_or("");
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("/");

    match (method, path) {
        ("GET", "/") | ("GET", "/index.html") => {
            write_response(&mut stream, "200 OK", "text/html; charset=utf-8", OVERLAY_HTML).await
        }
        ("GET", "/health") => {
            let body = r#"{"ok":true,"service":"png-vtuber-overlay"}"#;
            write_response(&mut stream, "200 OK", "application/json", body).await
        }
        ("GET", "/api/state") => {
            let snapshot = state.lock().map(|s| s.clone()).unwrap_or_default();
            let body = serde_json::to_string(&snapshot)
                .map_err(|e| format!("serialize error: {e}"))?;
            write_response(&mut stream, "200 OK", "application/json", &body).await
        }
        ("POST", "/api/state") => {
            match serde_json::from_str::<OverlayState>(&body) {
                Ok(next) => {
                    if let Ok(mut guard) = state.lock() {
                        *guard = next.clone();
                    }
                    let _ = tx.send(next);
                    write_response(&mut stream, "200 OK", "application/json", r#"{"ok":true}"#).await
                }
                Err(err) => {
                    let msg = format!(r#"{{"ok":false,"error":"{}"}}"#, err.to_string().replace('"', "'"));
                    write_response(&mut stream, "400 Bad Request", "application/json", &msg).await
                }
            }
        }
        ("GET", "/events") => {
            let headers = concat!(
                "HTTP/1.1 200 OK\r\n",
                "Content-Type: text/event-stream\r\n",
                "Cache-Control: no-cache\r\n",
                "Connection: keep-alive\r\n",
                "Access-Control-Allow-Origin: *\r\n\r\n"
            );
            stream
                .write_all(headers.as_bytes())
                .await
                .map_err(|e| format!("write headers error: {e}"))?;

            // Send initial state immediately.
            let initial = state.lock().map(|s| s.clone()).unwrap_or_default();
            if let Ok(json) = serde_json::to_string(&initial) {
                let frame = format!("data: {json}\n\n");
                let _ = stream.write_all(frame.as_bytes()).await;
            }

            let mut rx = tx.subscribe();
            loop {
                match rx.recv().await {
                    Ok(update) => {
                        if let Ok(json) = serde_json::to_string(&update) {
                            let frame = format!("data: {json}\n\n");
                            if stream.write_all(frame.as_bytes()).await.is_err() {
                                break;
                            }
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }
            Ok(())
        }
        ("OPTIONS", _) => {
            let resp = concat!(
                "HTTP/1.1 204 No Content\r\n",
                "Access-Control-Allow-Origin: *\r\n",
                "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n",
                "Access-Control-Allow-Headers: Content-Type\r\n\r\n"
            );
            stream
                .write_all(resp.as_bytes())
                .await
                .map_err(|e| format!("write options error: {e}"))
        }
        _ => write_response(&mut stream, "404 Not Found", "application/json", r#"{"error":"not found"}"#).await,
    }
}

async fn write_response(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    body: &str,
) -> Result<(), String> {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream
        .write_all(header.as_bytes())
        .await
        .map_err(|e| format!("write header error: {e}"))?;
    stream
        .write_all(body.as_bytes())
        .await
        .map_err(|e| format!("write body error: {e}"))
}

const OVERLAY_HTML: &str = r#"<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PNG VTuber Browser Source</title>
  <style>
    html, body {
      margin: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: system-ui, sans-serif;
    }
    #stage {
      transition: transform 90ms ease-out;
      display: flex;
      flex-direction: column;
      align-items: center;
      color: #fff;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
    }
    #stage.speaking {
      transform: translateY(-10px) scale(1.04, 0.98);
    }
    #badge {
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(15, 18, 28, 0.68);
      font-size: 13px;
      letter-spacing: 0.02em;
    }
  </style>
</head>
<body>
  <div id="stage">
    <div id="badge">Waiting for state…</div>
  </div>
  <script>
    const stage = document.getElementById('stage');
    const badge = document.getElementById('badge');
    const es = new EventSource('/events');
    es.onmessage = (ev) => {
      try {
        const s = JSON.parse(ev.data);
        document.body.style.background = s.background || 'transparent';
        stage.classList.toggle('speaking', Boolean(s.speaking));
        badge.textContent = `${s.expression} · ${s.speaking ? 'speaking' : 'idle'} · mic ${s.micLevel}`;
      } catch (_) {}
    };
  </script>
</body>
</html>
"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_overlay_state_is_transparent_idle() {
        let state = OverlayState::default();
        assert_eq!(state.expression, "normal");
        assert!(!state.speaking);
        assert_eq!(state.background, "transparent");
    }

    #[test]
    fn server_status_reports_stopped_initially() {
        let server = OverlayServer::default();
        let status = server.status();
        assert!(!status.running);
        assert_eq!(status.port, 0);
    }

    #[test]
    fn parse_content_length_is_case_insensitive() {
        let headers = "POST /api/state HTTP/1.1\r\nHost: 127.0.0.1\r\ncOnTeNt-LeNgTh: 42\r\n";
        assert_eq!(parse_content_length(headers), 42);
        assert_eq!(parse_content_length("GET / HTTP/1.1\r\n"), 0);
    }

    #[test]
    fn publish_state_broadcasts_to_subscribers() {
        let server = OverlayServer::default();
        let mut rx = server.tx.subscribe();
        let next = OverlayState {
            expression: "happy".to_string(),
            speaking: true,
            mic_level: 65,
            background: "#00ff00".to_string(),
            avatar_scale: 1.2,
        };
        server.publish_state(next);
        let received = rx.try_recv().expect("expected broadcast state");
        assert_eq!(received.expression, "happy");
        assert!(received.speaking);
        assert_eq!(received.mic_level, 65);
    }
}
