// ============================================================
// tunnel.rs — Managed cloudflared quick tunnel (HTTPS link)
// Spawns `cloudflared tunnel --url http://127.0.0.1:<port>`
// ONLY while requested by the host, and kills cleanly on stop.
// ============================================================

use serde::{Deserialize, Serialize};
use std::{
    io::{BufRead, BufReader},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TunnelStatus {
    pub installed: bool,
    pub running: bool,
    pub url: String,
    pub error: String,
}

#[derive(Default)]
pub struct TunnelManager {
    child: Mutex<Option<Child>>,
    status: Arc<Mutex<TunnelStatus>>,
}

fn cloudflared_bin() -> &'static str {
    const FALLBACKS: &[&str] = &[
        r"C:\Program Files (x86)\cloudflared\cloudflared.exe",
        r"C:\Program Files\cloudflared\cloudflared.exe",
    ];
    for p in FALLBACKS {
        if std::path::Path::new(p).exists() {
            return p;
        }
    }
    "cloudflared"
}

pub fn is_cloudflared_installed() -> bool {
    let mut cmd = Command::new(cloudflared_bin());
    cmd.arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.status().map(|s| s.success()).unwrap_or(false)
}

fn extract_trycloudflare_url(line: &str) -> Option<String> {
    let idx = line.find("https://")?;
    let rest = &line[idx..];
    let end = rest
        .find(|c: char| c.is_whitespace() || c == '|' || c == '"' || c == '\'')
        .unwrap_or(rest.len());
    let candidate = &rest[..end];
    if candidate.contains(".trycloudflare.com") {
        Some(candidate.to_string())
    } else {
        None
    }
}

impl TunnelManager {
    pub fn status(&self) -> TunnelStatus {
        let mut st = self.status.lock().map(|s| s.clone()).unwrap_or_default();
        st.installed = is_cloudflared_installed();
        st
    }

    pub fn start(&self, port: u16) -> Result<TunnelStatus, String> {
        if !is_cloudflared_installed() {
            return Err(
                "cloudflared is not installed. Run: winget install --id Cloudflare.cloudflared"
                    .to_string(),
            );
        }

        // Stop any previous tunnel cleanly
        self.stop();

        let target = format!("http://127.0.0.1:{port}");
        let mut cmd = Command::new(cloudflared_bin());
        cmd.args([
            "tunnel",
            "--no-autoupdate",
            "--protocol",
            "http2",
            "--url",
            &target,
        ])
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to start cloudflared: {e}"))?;

        if let Ok(mut st) = self.status.lock() {
            *st = TunnelStatus {
                installed: true,
                running: true,
                url: String::new(),
                error: String::new(),
            };
        }

        if let Some(stderr) = child.stderr.take() {
            let status_ref = Arc::clone(&self.status);
            thread::spawn(move || {
                let reader = BufReader::new(stderr);
                let mut found_url: Option<String> = None;
                let mut registered = false;
                for line in reader.lines().map_while(Result::ok) {
                    if found_url.is_none() {
                        if let Some(url) = extract_trycloudflare_url(&line) {
                            found_url = Some(url);
                        }
                    }
                    if line.contains("Registered tunnel connection") {
                        registered = true;
                    }
                    // Expose URL only after the edge connection is registered (prevents Error 1033)
                    if registered {
                        if let Some(ref url) = found_url {
                            if let Ok(mut st) = status_ref.lock() {
                                if st.url.is_empty() {
                                    st.url = url.clone();
                                    st.running = true;
                                }
                            }
                        }
                    }
                    // Keep draining stderr for the lifetime of cloudflared so the pipe never closes.
                }
                if let Ok(mut st) = status_ref.lock() {
                    st.running = false;
                    st.url.clear();
                }
            });
        }

        if let Ok(mut guard) = self.child.lock() {
            *guard = Some(child);
        }

        Ok(self.status())
    }

    pub fn stop(&self) -> TunnelStatus {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
        if let Ok(mut st) = self.status.lock() {
            st.running = false;
            st.url.clear();
            st.error.clear();
        }
        self.status()
    }
}

impl Drop for TunnelManager {
    fn drop(&mut self) {
        self.stop();
    }
}
