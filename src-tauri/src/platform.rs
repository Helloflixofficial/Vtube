// ============================================================
// platform.rs — Cross-platform capabilities & helpers
// Keeps OS-specific behavior isolated behind clean functions.
// ============================================================

use serde::{Deserialize, Serialize};

/// Snapshot of runtime platform support reported to the UI.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformCapabilities {
    pub os: String,
    pub click_through_supported: bool,
    pub global_hotkeys_notes: String,
    pub spout_supported: bool,
    pub syphon_supported: bool,
    pub autostart_supported: bool,
}

/// Inspect compile-time platform capabilities.
pub fn capabilities() -> PlatformCapabilities {
    #[cfg(target_os = "windows")]
    {
        PlatformCapabilities {
            os: "windows".to_string(),
            click_through_supported: true,
            global_hotkeys_notes: "Supported natively via RegisterHotKey / WH_KEYBOARD_LL fallback.".to_string(),
            spout_supported: true,
            syphon_supported: false,
            autostart_supported: true,
        }
    }

    #[cfg(target_os = "macos")]
    {
        PlatformCapabilities {
            os: "macos".to_string(),
            click_through_supported: true,
            global_hotkeys_notes: "Requires Accessibility permission for unfocused hotkeys.".to_string(),
            spout_supported: false,
            syphon_supported: true,
            autostart_supported: true,
        }
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        PlatformCapabilities {
            os: "linux".to_string(),
            click_through_supported: true,
            global_hotkeys_notes: "X11 supported natively; Wayland requires xdg-desktop-portal GlobalShortcuts.".to_string(),
            spout_supported: false,
            syphon_supported: false,
            autostart_supported: true,
        }
    }
}

/// Open the OS camera privacy settings page when available.
pub fn open_camera_privacy_settings() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/c", "start", "", "ms-settings:privacy-webcam"])
            .spawn()
            .map_err(|e| format!("failed to open camera settings: {e}"))?;
        Ok(())
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Camera")
            .spawn()
            .map_err(|e| format!("failed to open camera settings: {e}"))?;
        Ok(())
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        Err("automatic camera settings launch is not available on this platform".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capabilities_returns_non_empty_os() {
        let caps = capabilities();
        assert!(!caps.os.is_empty());
        assert!(!caps.global_hotkeys_notes.is_empty());
    }
}
