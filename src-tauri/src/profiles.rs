// ============================================================
// profiles.rs — Save / load / list named settings profiles
// Stores JSON files in the OS user config directory.
// ============================================================

use crate::state::Settings;
use std::fs;
use std::path::{Path, PathBuf};

/// Return the directory used to store named PNG VTuber profiles.
pub fn profiles_dir() -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .ok_or_else(|| "APPDATA environment variable not set".to_string())?;

    #[cfg(target_os = "macos")]
    let base = std::env::var_os("HOME")
        .map(|h| PathBuf::from(h).join("Library").join("Application Support"))
        .ok_or_else(|| "HOME environment variable not set".to_string())?;

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .ok_or_else(|| "neither XDG_CONFIG_HOME nor HOME is set".to_string())?;

    Ok(base.join("png-vtuber").join("profiles"))
}

/// Sanitize a user-provided profile name into a safe filename stem.
/// Rejects path traversal attempts and Windows reserved device names.
fn sanitize_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.contains("..") || trimmed.contains('/') || trimmed.contains('\\') {
        return Err("profile name must not contain path separators or '..'".to_string());
    }
    let cleaned: String = trimmed
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if cleaned.is_empty() {
        return Err("profile name must contain letters, numbers, '-' or '_'".to_string());
    }
    let upper = cleaned.to_ascii_uppercase();
    let is_reserved = matches!(
        upper.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    );
    if is_reserved {
        return Err("profile name cannot be a reserved OS device name".to_string());
    }
    Ok(cleaned)
}

fn profile_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let stem = sanitize_name(name)?;
    Ok(dir.join(format!("{stem}.json")))
}

/// Save `settings` under `name` inside the profiles directory.
pub fn save_profile(name: &str, settings: &Settings) -> Result<PathBuf, String> {
    let dir = profiles_dir()?;
    fs::create_dir_all(&dir).map_err(|e| format!("failed to create profiles dir: {e}"))?;
    let path = profile_path(&dir, name)?;
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("failed to serialize profile: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("failed to write profile: {e}"))?;
    Ok(path)
}

/// Load a named profile from the profiles directory.
pub fn load_profile(name: &str) -> Result<Settings, String> {
    let dir = profiles_dir()?;
    let path = profile_path(&dir, name)?;
    let json = fs::read_to_string(&path).map_err(|e| format!("failed to read profile: {e}"))?;
    serde_json::from_str(&json).map_err(|e| format!("failed to parse profile: {e}"))
}

/// List saved profile names (sorted alphabetically).
pub fn list_profiles() -> Result<Vec<String>, String> {
    let dir = profiles_dir()?;
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut names = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| format!("failed to read profiles dir: {e}"))? {
        let entry = entry.map_err(|e| format!("failed to inspect profile entry: {e}"))?;
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                names.push(stem.to_string());
            }
        }
    }
    names.sort();
    Ok(names)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_name_keeps_safe_chars() {
        assert_eq!(sanitize_name("Stream_01-Main").ok().as_deref(), Some("Stream_01-Main"));
        assert!(sanitize_name("../bad").is_err());
        assert!(sanitize_name("foo/bar").is_err());
        assert!(sanitize_name("CON").is_err());
        assert!(sanitize_name("nul").is_err());
        assert!(sanitize_name("///").is_err());
    }
}
