// ============================================================
// lib.rs — Application entry point with expanded system tray
// ============================================================

mod commands;
mod platform;
mod profiles;
mod state;
mod tunnel;
mod voice_chat;

use state::AppState;
use tunnel::TunnelManager;
use voice_chat::VoiceChatManager;
use std::sync::Arc;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = Arc::new(AppState::default());
    let voice_chat = Arc::new(VoiceChatManager::default());
    let tunnel = Arc::new(TunnelManager::default());

    tauri::Builder::default()
        .manage(app_state)
        .manage(voice_chat)
        .manage(tunnel)
        .invoke_handler(tauri::generate_handler![
            // Existing commands (preserved unchanged)
            commands::get_settings,
            commands::save_settings,
            commands::set_always_on_top,
            commands::minimize_window,
            commands::toggle_maximize_window,
            commands::hide_window,
            commands::exit_app,
            commands::open_camera_settings,
            // Additive commands
            commands::set_click_through,
            commands::get_platform_capabilities,
            commands::save_profile,
            commands::load_profile,
            commands::list_profiles,
            // Optimized image storage
            commands::save_image,
            // Voice Chat signaling server
            commands::voice_start_room,
            commands::voice_stop_room,
            commands::voice_status,
            commands::voice_start_tunnel,
            commands::voice_stop_tunnel,
            commands::voice_tunnel_status,
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // ── Primary tray actions ────────────────────────────
            let show_hide = MenuItemBuilder::with_id("show_hide", "Show / Hide Avatar").build(app)?;
            let min_tray = MenuItemBuilder::with_id("minimize_tray", "Minimize to Tray").build(app)?;
            let settings_item = MenuItemBuilder::with_id("settings", "Settings").build(app)?;
            let add_pictures = MenuItemBuilder::with_id("add_pictures", "Add Pictures").build(app)?;
            let always_top = MenuItemBuilder::with_id("always_top", "Always on Top").build(app)?;

            // ── Audio submenu ───────────────────────────────────
            let audio_mute = MenuItemBuilder::with_id("audio_mute", "Mute / Unmute Mic").build(app)?;
            let audio_settings = MenuItemBuilder::with_id("audio_settings", "Input Device & Sensitivity").build(app)?;
            let audio_menu = SubmenuBuilder::new(app, "Audio")
                .items(&[&audio_mute, &audio_settings])
                .build()?;

            // ── Motion submenu ──────────────────────────────────
            let motion_toggle = MenuItemBuilder::with_id("motion_toggle", "Enable / Disable Motion").build(app)?;
            let motion_preset_bounce = MenuItemBuilder::with_id("motion_preset_bounce", "Preset: Bounce").build(app)?;
            let motion_preset_sway = MenuItemBuilder::with_id("motion_preset_sway", "Preset: Sway").build(app)?;
            let motion_menu = SubmenuBuilder::new(app, "Motion")
                .items(&[&motion_toggle, &motion_preset_bounce, &motion_preset_sway])
                .build()?;

            // ── Output submenu ──────────────────────────────────
            let out_transparent = MenuItemBuilder::with_id("out_transparent", "Transparent").build(app)?;
            let out_chroma_green = MenuItemBuilder::with_id("out_chroma_green", "Chroma Key: Green").build(app)?;
            let out_chroma_blue = MenuItemBuilder::with_id("out_chroma_blue", "Chroma Key: Blue").build(app)?;
            let out_chroma_magenta = MenuItemBuilder::with_id("out_chroma_magenta", "Chroma Key: Magenta").build(app)?;
            let output_menu = SubmenuBuilder::new(app, "Output")
                .items(&[
                    &out_transparent,
                    &out_chroma_green,
                    &out_chroma_blue,
                    &out_chroma_magenta,
                ])
                .build()?;

            // ── Extra actions ───────────────────────────────────
            let profiles_item = MenuItemBuilder::with_id("profiles", "Profiles").build(app)?;
            let autostart_item = MenuItemBuilder::with_id("autostart", "Start with System").build(app)?;
            let check_updates = MenuItemBuilder::with_id("check_updates", "Check for Updates").build(app)?;
            let separator = PredefinedMenuItem::separator(app)?;
            let quit = MenuItemBuilder::with_id("quit", "Exit").build(app)?;

            let menu = MenuBuilder::new(app)
                .items(&[
                    &show_hide,
                    &min_tray,
                    &settings_item,
                    &add_pictures,
                    &always_top,
                    &audio_menu,
                    &motion_menu,
                    &output_menu,
                    &profiles_item,
                    &autostart_item,
                    &check_updates,
                    &separator,
                    &quit,
                ])
                .build()?;

            let icon = app
                .default_window_icon()
                .ok_or("missing default window icon for system tray")?
                .clone();

            let _tray = TrayIconBuilder::new()
                .icon(icon)
                .menu(&menu)
                .tooltip("PNG VTuber")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show_hide" => {
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(true) {
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                                let _ = win.set_focus();
                                let _ = win.emit("tray-window-shown", ());
                            }
                        }
                    }
                    "minimize_tray" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.hide();
                        }
                    }
                    "settings" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                            let _ = win.emit("tray-open-settings", ());
                        }
                    }
                    "add_pictures" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                            let _ = win.emit("tray-open-tab", "avatar");
                        }
                    }
                    "always_top" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-toggle-always-top", ());
                        }
                    }
                    "audio_mute" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-toggle-mic-mute", ());
                        }
                    }
                    "audio_settings" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                            let _ = win.emit("tray-open-tab", "camera");
                        }
                    }
                    "motion_toggle" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-toggle-motion", ());
                        }
                    }
                    "motion_preset_bounce" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-motion-preset", "bounce");
                        }
                    }
                    "motion_preset_sway" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-motion-preset", "sway");
                        }
                    }
                    "out_transparent" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-output-background", "transparent");
                        }
                    }
                    "out_chroma_green" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-output-background", "#00ff00");
                        }
                    }
                    "out_chroma_blue" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-output-background", "#0000ff");
                        }
                    }
                    "out_chroma_magenta" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-output-background", "#ff00ff");
                        }
                    }
                    "profiles" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                            let _ = win.emit("tray-open-tab", "general");
                        }
                    }
                    "autostart" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-toggle-autostart", ());
                        }
                    }
                    "check_updates" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.emit("tray-check-updates", ());
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    // Left click: toggle show/hide
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(true) {
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                                let _ = win.set_focus();
                                let _ = win.emit("tray-window-shown", ());
                            }
                        }
                    }
                })
                .build(app)?;

            // ── Global system-wide hotkey: Ctrl+M (Mute / Unmute Mic) ──
            #[cfg(target_os = "windows")]
            {
                let app_handle = app.handle().clone();
                std::thread::spawn(move || {
                    use std::mem::zeroed;
                    #[repr(C)]
                    struct POINT {
                        x: i32,
                        y: i32,
                    }
                    #[repr(C)]
                    struct MSG {
                        hwnd: isize,
                        message: u32,
                        w_param: usize,
                        l_param: isize,
                        time: u32,
                        pt: POINT,
                    }
                    extern "system" {
                        fn RegisterHotKey(h_wnd: isize, id: i32, fs_modifiers: u32, vk: u32) -> i32;
                        fn UnregisterHotKey(h_wnd: isize, id: i32) -> i32;
                        fn GetMessageW(lp_msg: *mut MSG, h_wnd: isize, w_msg_filter_min: u32, w_msg_filter_max: u32) -> i32;
                    }
                    const MOD_CONTROL: u32 = 0x0002;
                    const MOD_NOREPEAT: u32 = 0x4000;
                    const VK_M: u32 = 0x4D;
                    const WM_HOTKEY: u32 = 0x0312;
                    const HOTKEY_ID: i32 = 1001;

                    unsafe {
                        if RegisterHotKey(0, HOTKEY_ID, MOD_CONTROL | MOD_NOREPEAT, VK_M) != 0 {
                            let mut msg: MSG = zeroed();
                            while GetMessageW(&mut msg, 0, 0, 0) > 0 {
                                if msg.message == WM_HOTKEY && msg.w_param == HOTKEY_ID as usize {
                                    if let Some(win) = app_handle.get_webview_window("main") {
                                        let _ = win.emit("tray-toggle-mic-mute", ());
                                    }
                                }
                            }
                            let _ = UnregisterHotKey(0, HOTKEY_ID);
                        } else {
                            log::warn!("Failed to register global hotkey Ctrl+M (may already be in use)");
                        }
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
