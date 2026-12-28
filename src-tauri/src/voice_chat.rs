// ============================================================
// voice_chat.rs — In-memory WebRTC signaling server (axum + WS)
//   - Runs ONLY while a room is open; all state wiped on stop
//   - Max 6 peers including host, enforced server-side
//   - Password stored ONLY as Argon2id hash (never in URL)
//   - Per-IP rate limiting on wrong password attempts
//   - Validates peer names & avatar size/MIME, escapes text
// ============================================================

use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        ConnectInfo, State,
    },
    response::{Html, IntoResponse, Json},
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::sync::{mpsc, watch};

pub const MAX_PEERS: usize = 6;
const MAX_NAME_LEN: usize = 24;
const MAX_AVATAR_BYTES: usize = 120 * 1024; // ~120 KB data URL max for 128x128 avatar
const RATE_LIMIT_MAX_FAILS: usize = 5;
const RATE_LIMIT_WINDOW: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IceConfig {
    pub stun_url: String,
    pub turn_url: String,
    pub turn_username: String,
    pub turn_credential: String,
}

impl Default for IceConfig {
    fn default() -> Self {
        Self {
            stun_url: "stun:stun.l.google.com:19302".to_string(),
            turn_url: String::new(),
            turn_username: String::new(),
            turn_credential: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceRoomStatus {
    pub running: bool,
    pub port: u16,
    pub local_url: String,
    pub peer_count: usize,
    pub max_peers: usize,
    pub host_token: String,
}

impl Default for VoiceRoomStatus {
    fn default() -> Self {
        Self {
            running: false,
            port: 0,
            local_url: String::new(),
            peer_count: 0,
            max_peers: MAX_PEERS,
            host_token: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerInfo {
    pub id: String,
    pub name: String,
    pub avatar: String,
    pub is_host: bool,
    pub muted: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
enum ClientMsg {
    Join {
        #[serde(default)]
        password: String,
        #[serde(default, rename = "hostToken", alias = "host_token")]
        host_token: String,
        #[serde(default)]
        name: String,
        #[serde(default)]
        avatar: String,
    },
    Offer {
        to: String,
        sdp: serde_json::Value,
    },
    Answer {
        to: String,
        sdp: serde_json::Value,
    },
    Ice {
        to: String,
        candidate: serde_json::Value,
    },
    State {
        muted: bool,
    },
    Profile {
        #[serde(default)]
        name: String,
        #[serde(default)]
        avatar: String,
    },
    Kick {
        to: String,
    },
    HostMute {
        to: String,
        muted: bool,
    },
}

struct PeerEntry {
    info: PeerInfo,
    tx: mpsc::UnboundedSender<String>,
}

struct RoomInner {
    password_hash: String,
    host_token: String,
    ice: IceConfig,
    peers: HashMap<String, PeerEntry>,
    fail_log: HashMap<IpAddr, Vec<Instant>>,
}

struct ActiveServer {
    port: u16,
    shutdown_tx: watch::Sender<bool>,
    inner: Arc<Mutex<RoomInner>>,
}

#[derive(Default)]
pub struct VoiceChatManager {
    active: Mutex<Option<ActiveServer>>,
}

pub fn hash_password(password: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| format!("failed to hash password: {e}"))
}

pub fn verify_password(hash: &str, password: &str) -> bool {
    PasswordHash::new(hash)
        .ok()
        .map(|parsed| Argon2::default().verify_password(password.as_bytes(), &parsed).is_ok())
        .unwrap_or(false)
}

fn generate_token(prefix: &str) -> String {
    let mut bytes = [0u8; 16];
    OsRng.fill_bytes(&mut bytes);
    let hex: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    format!("{prefix}-{hex}")
}

pub fn sanitize_name(raw: &str) -> Result<String, String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_NAME_LEN)
        .collect();
    if cleaned.is_empty() {
        return Err("Name cannot be empty.".to_string());
    }
    Ok(cleaned)
}

pub fn validate_avatar(raw: &str) -> Result<String, String> {
    if raw.is_empty() {
        return Ok(String::new());
    }
    if raw.len() > MAX_AVATAR_BYTES {
        return Err("Profile picture is too large (max 128x128).".to_string());
    }
    let valid_prefix = raw.starts_with("data:image/png;base64,")
        || raw.starts_with("data:image/jpeg;base64,")
        || raw.starts_with("data:image/webp;base64,");
    if !valid_prefix {
        return Err("Invalid profile picture format.".to_string());
    }
    Ok(raw.to_string())
}

fn is_rate_limited(fail_log: &mut HashMap<IpAddr, Vec<Instant>>, ip: IpAddr, now: Instant) -> bool {
    let entry = fail_log.entry(ip).or_default();
    entry.retain(|t| now.duration_since(*t) < RATE_LIMIT_WINDOW);
    entry.len() >= RATE_LIMIT_MAX_FAILS
}

fn record_failure(fail_log: &mut HashMap<IpAddr, Vec<Instant>>, ip: IpAddr, now: Instant) {
    let entry = fail_log.entry(ip).or_default();
    entry.retain(|t| now.duration_since(*t) < RATE_LIMIT_WINDOW);
    entry.push(now);
}

fn send_json(tx: &mpsc::UnboundedSender<String>, value: &serde_json::Value) {
    if let Ok(text) = serde_json::to_string(value) {
        let _ = tx.send(text);
    }
}

fn broadcast(peers: &HashMap<String, PeerEntry>, except: Option<&str>, value: &serde_json::Value) {
    if let Ok(text) = serde_json::to_string(value) {
        for (id, peer) in peers.iter() {
            if except.is_some_and(|ex| ex == id) {
                continue;
            }
            let _ = peer.tx.send(text.clone());
        }
    }
}

impl VoiceChatManager {
    pub fn status(&self) -> VoiceRoomStatus {
        let guard = match self.active.lock() {
            Ok(g) => g,
            Err(_) => return VoiceRoomStatus::default(),
        };
        match guard.as_ref() {
            Some(srv) => {
                let (peer_count, host_token) = srv
                    .inner
                    .lock()
                    .map(|r| (r.peers.len(), r.host_token.clone()))
                    .unwrap_or((0, String::new()));
                VoiceRoomStatus {
                    running: true,
                    port: srv.port,
                    local_url: format!("http://127.0.0.1:{}/", srv.port),
                    peer_count,
                    max_peers: MAX_PEERS,
                    host_token,
                }
            }
            None => VoiceRoomStatus::default(),
        }
    }

    pub async fn start_room(
        &self,
        password: String,
        ice: IceConfig,
        requested_port: u16,
    ) -> Result<VoiceRoomStatus, String> {
        let trimmed_pw = password.trim();
        if trimmed_pw.len() < 4 {
            return Err("Password must be at least 4 characters.".to_string());
        }

        // Return existing room status if already running
        {
            let guard = self.active.lock().map_err(|e| format!("lock poisoned: {e}"))?;
            if let Some(existing) = guard.as_ref() {
                let (peer_count, host_token) = existing
                    .inner
                    .lock()
                    .map(|r| (r.peers.len(), r.host_token.clone()))
                    .unwrap_or((0, String::new()));
                return Ok(VoiceRoomStatus {
                    running: true,
                    port: existing.port,
                    local_url: format!("http://127.0.0.1:{}/", existing.port),
                    peer_count,
                    max_peers: MAX_PEERS,
                    host_token,
                });
            }
        }

        // Hash password immediately with Argon2id — plaintext is dropped right after
        let password_hash = hash_password(trimmed_pw)?;
        let host_token = generate_token("host");

        let bind_addr = SocketAddr::from(([127, 0, 0, 1], requested_port));
        let listener = tokio::net::TcpListener::bind(bind_addr)
            .await
            .map_err(|e| format!("Failed to start voice server on {bind_addr}: {e}"))?;
        let bound_port = listener
            .local_addr()
            .map_err(|e| format!("Failed to read port: {e}"))?
            .port();

        let inner = Arc::new(Mutex::new(RoomInner {
            password_hash,
            host_token: host_token.clone(),
            ice,
            peers: HashMap::new(),
            fail_log: HashMap::new(),
        }));

        let (shutdown_tx, mut shutdown_rx) = watch::channel(false);

        let app = Router::new()
            .route("/", get(serve_guest_page))
            .route("/health", get(serve_health))
            .route("/ws", get(ws_handler))
            .with_state(Arc::clone(&inner));

        tokio::spawn(async move {
            log::info!("Voice Chat signaling server listening on http://127.0.0.1:{bound_port}/");
            let server = axum::serve(
                listener,
                app.into_make_service_with_connect_info::<SocketAddr>(),
            )
            .with_graceful_shutdown(async move {
                let _ = shutdown_rx.changed().await;
            });
            if let Err(err) = server.await {
                log::warn!("Voice Chat server stopped with error: {err}");
            }
        });

        let mut guard = self.active.lock().map_err(|e| format!("lock poisoned: {e}"))?;
        *guard = Some(ActiveServer {
            port: bound_port,
            shutdown_tx,
            inner,
        });

        Ok(VoiceRoomStatus {
            running: true,
            port: bound_port,
            local_url: format!("http://127.0.0.1:{bound_port}/"),
            peer_count: 0,
            max_peers: MAX_PEERS,
            host_token,
        })
    }

    pub fn stop_room(&self) -> VoiceRoomStatus {
        let taken = self.active.lock().ok().and_then(|mut g| g.take());
        if let Some(srv) = taken {
            // Notify all connected peers and wipe in-memory room state completely
            if let Ok(mut room) = srv.inner.lock() {
                broadcast(
                    &room.peers,
                    None,
                    &serde_json::json!({ "type": "room-ended" }),
                );
                room.peers.clear();
                room.fail_log.clear();
                room.password_hash.clear();
                room.host_token.clear();
            }
            let _ = srv.shutdown_tx.send(true);
        }
        VoiceRoomStatus::default()
    }
}

async fn serve_guest_page() -> Html<&'static str> {
    Html(GUEST_PAGE_HTML)
}

async fn serve_health(State(inner): State<Arc<Mutex<RoomInner>>>) -> impl IntoResponse {
    let peer_count = inner.lock().map(|r| r.peers.len()).unwrap_or(0);
    Json(serde_json::json!({
        "ok": true,
        "roomOpen": true,
        "peerCount": peer_count,
        "maxPeers": MAX_PEERS,
    }))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    State(inner): State<Arc<Mutex<RoomInner>>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws(socket, addr.ip(), inner))
}

async fn handle_ws(socket: WebSocket, ip: IpAddr, inner: Arc<Mutex<RoomInner>>) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();

    let writer = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if ws_tx.send(Message::Text(msg.into())).await.is_err() {
                break;
            }
        }
    });

    let mut my_id: Option<String> = None;
    let mut am_host = false;

    while let Some(Ok(msg)) = ws_rx.next().await {
        let text = match msg {
            Message::Text(t) => t,
            Message::Close(_) => break,
            _ => continue,
        };

        let Ok(parsed) = serde_json::from_str::<ClientMsg>(&text) else {
            continue;
        };

        match parsed {
            ClientMsg::Join {
                password,
                host_token,
                name,
                avatar,
            } => {
                if my_id.is_some() {
                    continue;
                }

                // 1. Validate name & avatar first
                let clean_name = match sanitize_name(&name) {
                    Ok(n) => n,
                    Err(e) => {
                        send_json(&tx, &serde_json::json!({ "type": "error", "code": "bad-name", "message": e }));
                        continue;
                    }
                };
                let clean_avatar = match validate_avatar(&avatar) {
                    Ok(a) => a,
                    Err(e) => {
                        send_json(&tx, &serde_json::json!({ "type": "error", "code": "bad-avatar", "message": e }));
                        continue;
                    }
                };

                // 2. Check auth & capacity under lock
                let (is_host, password_hash, full, rate_limited) = {
                    let mut room = match inner.lock() {
                        Ok(r) => r,
                        Err(_) => break,
                    };
                    let now = Instant::now();
                    let is_host_join = !host_token.is_empty() && host_token == room.host_token;
                    let limited = !is_host_join && is_rate_limited(&mut room.fail_log, ip, now);
                    (
                        is_host_join,
                        room.password_hash.clone(),
                        room.peers.len() >= MAX_PEERS,
                        limited,
                    )
                };

                if rate_limited {
                    send_json(&tx, &serde_json::json!({
                        "type": "error",
                        "code": "rate-limited",
                        "message": "Too many wrong password attempts. Please wait a minute."
                    }));
                    break;
                }

                if full {
                    send_json(&tx, &serde_json::json!({
                        "type": "error",
                        "code": "room-full",
                        "message": "Room is full (max 6 people)."
                    }));
                    break;
                }

                // Verify Argon2 password hash outside the mutex so we don't block other peers
                if !is_host && !verify_password(&password_hash, password.trim()) {
                    if let Ok(mut room) = inner.lock() {
                        record_failure(&mut room.fail_log, ip, Instant::now());
                    }
                    send_json(&tx, &serde_json::json!({
                        "type": "error",
                        "code": "bad-password",
                        "message": "Incorrect room password."
                    }));
                    continue;
                }

                // 3. Register peer and notify room
                let peer_id = generate_token("p");
                let info = PeerInfo {
                    id: peer_id.clone(),
                    name: clean_name,
                    avatar: clean_avatar,
                    is_host,
                    muted: false,
                };

                if let Ok(mut room) = inner.lock() {
                    if room.peers.len() >= MAX_PEERS {
                        send_json(&tx, &serde_json::json!({
                            "type": "error",
                            "code": "room-full",
                            "message": "Room is full (max 6 people)."
                        }));
                        break;
                    }
                    let existing_peers: Vec<PeerInfo> =
                        room.peers.values().map(|p| p.info.clone()).collect();
                    let ice = room.ice.clone();

                    broadcast(
                        &room.peers,
                        None,
                        &serde_json::json!({ "type": "peer-joined", "peer": info }),
                    );
                    room.peers.insert(
                        peer_id.clone(),
                        PeerEntry {
                            info: info.clone(),
                            tx: tx.clone(),
                        },
                    );
                    send_json(
                        &tx,
                        &serde_json::json!({
                            "type": "joined",
                            "id": peer_id,
                            "peers": existing_peers,
                            "ice": ice,
                            "maxPeers": MAX_PEERS,
                        }),
                    );
                    my_id = Some(peer_id);
                    am_host = is_host;
                }
            }
            ClientMsg::Offer { to, sdp } => {
                if let Some(from) = my_id.as_deref() {
                    if let Ok(room) = inner.lock() {
                        if let Some(target) = room.peers.get(&to) {
                            send_json(&target.tx, &serde_json::json!({ "type": "offer", "from": from, "sdp": sdp }));
                        }
                    }
                }
            }
            ClientMsg::Answer { to, sdp } => {
                if let Some(from) = my_id.as_deref() {
                    if let Ok(room) = inner.lock() {
                        if let Some(target) = room.peers.get(&to) {
                            send_json(&target.tx, &serde_json::json!({ "type": "answer", "from": from, "sdp": sdp }));
                        }
                    }
                }
            }
            ClientMsg::Ice { to, candidate } => {
                if let Some(from) = my_id.as_deref() {
                    if let Ok(room) = inner.lock() {
                        if let Some(target) = room.peers.get(&to) {
                            send_json(&target.tx, &serde_json::json!({ "type": "ice", "from": from, "candidate": candidate }));
                        }
                    }
                }
            }
            ClientMsg::State { muted } => {
                if let Some(from) = my_id.as_deref() {
                    if let Ok(mut room) = inner.lock() {
                        if let Some(entry) = room.peers.get_mut(from) {
                            entry.info.muted = muted;
                        }
                        broadcast(
                            &room.peers,
                            Some(from),
                            &serde_json::json!({ "type": "peer-state", "id": from, "muted": muted }),
                        );
                    }
                }
            }
            ClientMsg::Profile { name, avatar } => {
                if let Some(from) = my_id.as_deref() {
                    let clean_name = sanitize_name(&name).ok();
                    let clean_avatar = validate_avatar(&avatar).ok();
                    if let Ok(mut room) = inner.lock() {
                        let mut updated = None;
                        if let Some(entry) = room.peers.get_mut(from) {
                            if let Some(n) = clean_name {
                                entry.info.name = n;
                            }
                            if let Some(a) = clean_avatar {
                                if !a.is_empty() {
                                    entry.info.avatar = a;
                                }
                            }
                            updated = Some((entry.info.name.clone(), entry.info.avatar.clone()));
                        }
                        if let Some((n, a)) = updated {
                            broadcast(
                                &room.peers,
                                None,
                                &serde_json::json!({
                                    "type": "peer-profile",
                                    "id": from,
                                    "name": n,
                                    "avatar": a,
                                }),
                            );
                        }
                    }
                }
            }
            ClientMsg::Kick { to } => {
                if am_host {
                    if let Ok(mut room) = inner.lock() {
                        if let Some(removed) = room.peers.remove(&to) {
                            send_json(&removed.tx, &serde_json::json!({ "type": "kicked" }));
                            broadcast(
                                &room.peers,
                                None,
                                &serde_json::json!({ "type": "peer-left", "id": to }),
                            );
                        }
                    }
                }
            }
            ClientMsg::HostMute { to, muted } => {
                if am_host {
                    if let Ok(mut room) = inner.lock() {
                        if let Some(target) = room.peers.get_mut(&to) {
                            target.info.muted = muted;
                            send_json(&target.tx, &serde_json::json!({ "type": "force-mute", "muted": muted }));
                        }
                        broadcast(
                            &room.peers,
                            None,
                            &serde_json::json!({ "type": "peer-state", "id": to, "muted": muted }),
                        );
                    }
                }
            }
        }
    }

    if let Some(id) = my_id {
        if let Ok(mut room) = inner.lock() {
            if room.peers.remove(&id).is_some() {
                broadcast(
                    &room.peers,
                    None,
                    &serde_json::json!({ "type": "peer-left", "id": id }),
                );
            }
        }
    }
    writer.abort();
}

const GUEST_PAGE_HTML: &str = include_str!("../guest.html");

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2_hash_verifies_and_hides_plaintext() {
        let pw = "SuperSecret123";
        let hash = hash_password(pw).expect("hash failed");
        assert!(!hash.contains(pw));
        assert!(hash.starts_with("$argon2"));
        assert!(verify_password(&hash, pw));
        assert!(!verify_password(&hash, "WrongPassword"));
    }

    #[test]
    fn rate_limiter_blocks_after_max_failures() {
        let mut log = HashMap::new();
        let ip: IpAddr = "127.0.0.1".parse().unwrap();
        let now = Instant::now();
        for _ in 0..RATE_LIMIT_MAX_FAILS {
            assert!(!is_rate_limited(&mut log, ip, now));
            record_failure(&mut log, ip, now);
        }
        assert!(is_rate_limited(&mut log, ip, now));
    }

    #[test]
    fn sanitize_name_and_validate_avatar() {
        assert_eq!(sanitize_name("  Alice\n").unwrap(), "Alice");
        assert!(sanitize_name("   ").is_err());
        assert_eq!(validate_avatar("").unwrap(), "");
        assert!(validate_avatar("data:image/png;base64,iVBOR").is_ok());
        assert!(validate_avatar("data:image/svg+xml;base64,PHN2Zz4=").is_err());
        assert!(validate_avatar(&format!("data:image/png;base64,{}", "A".repeat(MAX_AVATAR_BYTES + 1))).is_err());
    }

    #[test]
    fn join_msg_accepts_camel_case_host_token() {
        let raw = r#"{"type":"join","hostToken":"h_secret","name":"Sharmaji","avatar":""}"#;
        let parsed: ClientMsg = serde_json::from_str(raw).expect("valid join JSON");
        match parsed {
            ClientMsg::Join { host_token, name, .. } => {
                assert_eq!(host_token, "h_secret");
                assert_eq!(name, "Sharmaji");
            }
            _ => panic!("expected ClientMsg::Join"),
        }
    }

    #[test]
    fn manager_default_is_stopped() {
        let mgr = VoiceChatManager::default();
        let st = mgr.status();
        assert!(!st.running);
        assert_eq!(st.max_peers, MAX_PEERS);
        assert_eq!(st.peer_count, 0);
    }
}
