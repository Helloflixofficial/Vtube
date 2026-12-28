// ============================================================
// commands.rs — Tauri IPC commands
// ============================================================

use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

use crate::platform::{self, PlatformCapabilities};
use crate::profiles;
use crate::state::{AppState, Settings};
use crate::tunnel::{TunnelManager, TunnelStatus};
use crate::voice_chat::{IceConfig, VoiceChatManager, VoiceRoomStatus};

// ─── Settings ────────────────────────────────────────────

#[tauri::command]
pub fn get_settings(state: State<'_, Arc<AppState>>) -> Result<Settings, String> {
    Ok(state.get_settings())
}

#[tauri::command]
pub fn save_settings(
    settings: Settings,
    state: State<'_, Arc<AppState>>,
) -> Result<(), String> {
    state.update_settings(settings);
    Ok(())
}

// ─── Window control ─────────────────────────────────────

#[tauri::command]
pub fn set_always_on_top(app: AppHandle, value: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.set_always_on_top(value).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn minimize_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.minimize().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Toggle maximize/restore on the main window natively.
#[tauri::command]
pub fn toggle_maximize_window(app: AppHandle) -> Result<bool, String> {
    if let Some(window) = app.get_webview_window("main") {
        let is_max = window.is_maximized().map_err(|e| e.to_string())?;
        if is_max {
            window.unmaximize().map_err(|e| e.to_string())?;
            return Ok(false);
        } else {
            window.maximize().map_err(|e| e.to_string())?;
            return Ok(true);
        }
    }
    Ok(false)
}

#[tauri::command]
pub fn hide_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn exit_app(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}

// ─── System helpers ─────────────────────────────────────

/// Open Windows Camera Privacy Settings so the user can allow camera access.
#[tauri::command]
pub async fn open_camera_settings() -> Result<(), String> {
    platform::open_camera_privacy_settings()
}

// ─── Additive window & platform controls ────────────────

/// Toggle mouse click-through on the main avatar window.
#[tauri::command]
pub fn set_click_through(app: AppHandle, value: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .set_ignore_cursor_events(value)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Report platform capabilities (OS, click-through, hotkey notes, Spout/Syphon).
#[tauri::command]
pub fn get_platform_capabilities() -> PlatformCapabilities {
    platform::capabilities()
}

// ─── Named Profiles ─────────────────────────────────────

#[tauri::command]
pub fn save_profile(name: String, settings: Settings) -> Result<String, String> {
    let path = profiles::save_profile(&name, &settings)?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn load_profile(name: String) -> Result<Settings, String> {
    profiles::load_profile(&name)
}

#[tauri::command]
pub fn list_profiles() -> Result<Vec<String>, String> {
    profiles::list_profiles()
}

// ─── Voice Chat Signaling Server ─────────────────────────

#[tauri::command]
pub async fn voice_start_room(
    password: String,
    ice: IceConfig,
    port: u16,
    vc: State<'_, Arc<VoiceChatManager>>,
) -> Result<VoiceRoomStatus, String> {
    vc.start_room(password, ice, port).await
}

#[tauri::command]
pub fn voice_stop_room(
    vc: State<'_, Arc<VoiceChatManager>>,
    tunnel: State<'_, Arc<TunnelManager>>,
) -> VoiceRoomStatus {
    tunnel.stop();
    vc.stop_room()
}

#[tauri::command]
pub fn voice_status(vc: State<'_, Arc<VoiceChatManager>>) -> VoiceRoomStatus {
    vc.status()
}

#[tauri::command]
pub fn voice_start_tunnel(
    port: u16,
    tunnel: State<'_, Arc<TunnelManager>>,
) -> Result<TunnelStatus, String> {
    tunnel.start(port)
}

#[tauri::command]
pub fn voice_stop_tunnel(tunnel: State<'_, Arc<TunnelManager>>) -> TunnelStatus {
    tunnel.stop()
}

#[tauri::command]
pub fn voice_tunnel_status(tunnel: State<'_, Arc<TunnelManager>>) -> TunnelStatus {
    tunnel.status()
}

// ─── Optimized Image Storage (RAM-Efficient) ────────────

#[tauri::command]
pub async fn save_image(
    app: AppHandle,
    file_name: String,
    image_data: String
) -> Result<String, String> {
    use std::fs;
    use base64::{Engine as _, engine::general_purpose};
    
    // Get app data directory using Tauri 2 API
    let app_dir = app.path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    
    let images_dir = app_dir.join("images");
    
    // Create images folder if it doesn't exist
    fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;
    
    let file_path = images_dir.join(&file_name);
    
    // Decode base64 and save
    let decoded = general_purpose::STANDARD
        .decode(&image_data)
        .map_err(|e| e.to_string())?;
    fs::write(&file_path, decoded).map_err(|e| e.to_string())?;
    
    Ok(file_path.to_string_lossy().into_owned())
}
