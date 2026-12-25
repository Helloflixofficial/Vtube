// ============================================================
// commands.rs — Tauri IPC commands
// ============================================================

use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

use crate::overlay_server::{OverlayServer, OverlayServerStatus, OverlayState};
use crate::platform::{self, PlatformCapabilities};
use crate::profiles;
use crate::state::{AppState, Settings};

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

// ─── Local Browser-Source Overlay Server ────────────────

#[tauri::command]
pub async fn start_overlay_server(
    port: u16,
    server: State<'_, Arc<OverlayServer>>,
) -> Result<OverlayServerStatus, String> {
    server.start(port).await
}

#[tauri::command]
pub fn stop_overlay_server(server: State<'_, Arc<OverlayServer>>) -> OverlayServerStatus {
    server.stop()
}

#[tauri::command]
pub fn get_overlay_server_status(server: State<'_, Arc<OverlayServer>>) -> OverlayServerStatus {
    server.status()
}

#[tauri::command]
pub fn publish_overlay_state(
    next: OverlayState,
    server: State<'_, Arc<OverlayServer>>,
) -> Result<(), String> {
    server.publish_state(next);
    Ok(())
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

#[tauri::command]
pub fn load_default_images() -> Result<Vec<(String, String)>, String> {
    use std::fs;
    use std::path::PathBuf;
    use base64::{Engine as _, engine::general_purpose};
    
    let base_path = PathBuf::from("C:\\Users\\zero\\Desktop\\vtube\\images");
    
    let files = vec![
        "body.png",
        "scul.webp",
        "clsoeyes.webp",
        "opn eyes.webp",
        "Mouth.webp",
        "Speaking.webp",
        "Ears.png",
        "hair.png",
        "hari part.png",
    ];

    let mut results = Vec::new();

    for file in files {
        if file == "dont add this.png" {
            continue;
        }

        let file_path = base_path.join(file);
        
        if let Ok(data) = fs::read(&file_path) {
            let base64_data = general_purpose::STANDARD.encode(&data);
            
            // Determine MIME type
            let mime = if file.ends_with(".png") {
                "image/png"
            } else if file.ends_with(".webp") {
                "image/webp"
            } else if file.ends_with(".jpg") || file.ends_with(".jpeg") {
                "image/jpeg"
            } else {
                "image/png"
            };
            
            let data_url = format!("data:{};base64,{}", mime, base64_data);
            results.push((file.to_string(), data_url));
        }
    }

    Ok(results)
}
