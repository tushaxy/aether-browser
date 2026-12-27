use serde_json::Value;
use std::collections::HashSet;
use std::path::Path;
use url::Url;

pub fn is_internal_page_url(raw: &str) -> bool {
    matches!(
        raw.trim().to_ascii_lowercase().as_str(),
        "aether://newtab" | "aether://pay" | "aether://muse" | "aether://studio"
    )
}

pub fn is_allowed_navigation_url(raw: &str) -> bool {
    let value = raw.trim();
    if is_internal_page_url(value) {
        return true;
    }
    if let Some(inner) = value.strip_prefix("view-source:") {
        let lower = inner.to_ascii_lowercase();
        return lower.starts_with("https://") || lower.starts_with("http://");
    }
    match Url::parse(value) {
        Ok(u) => matches!(u.scheme(), "https" | "http"),
        Err(_) => false,
    }
}

pub fn is_allowed_external_protocol(raw: &str) -> bool {
    let lower = raw.trim().to_ascii_lowercase();
    lower.starts_with("mailto:")
        || lower.starts_with("tel:")
        || lower.starts_with("sms:")
        || lower.starts_with("upi:")
}

pub fn search_url_prefix(engine: &str) -> &'static str {
    match engine {
        "google" => "https://www.google.com/search?q=",
        "brave" => "https://search.brave.com/search?q=",
        "bing" => "https://www.bing.com/search?q=",
        _ => "https://duckduckgo.com/?q=",
    }
}

fn url_encode_query(s: &str) -> String {
    url::form_urlencoded::byte_serialize(s.as_bytes()).collect()
}

pub fn normalize_input(input: &str, search_engine: &str) -> String {
    let value = input.trim();
    if value.is_empty() {
        return "aether://newtab".to_string();
    }
    if is_internal_page_url(value) {
        return value.to_ascii_lowercase();
    }
    if value.starts_with("view-source:") && is_allowed_navigation_url(value) {
        return value.to_string();
    }
    let lower = value.to_ascii_lowercase();
    if lower.starts_with("https://") || lower.starts_with("http://") {
        if is_allowed_navigation_url(value) {
            return value.to_string();
        }
        return format!("{}{}", search_url_prefix(search_engine), url_encode_query(value));
    }
    let has_whitespace = value.chars().any(char::is_whitespace);
    if !has_whitespace {
        if lower == "localhost" || lower.starts_with("localhost:") || lower.starts_with("localhost/") {
            return format!("http://{}", value);
        }
        if value.contains('.') && !value.contains(':') {
            let prefix = if lower.ends_with(".onion") || lower.contains(".onion/") {
                "http://"
            } else {
                "https://"
            };
            return format!("{}{}", prefix, value);
        }
    }
    format!("{}{}", search_url_prefix(search_engine), url_encode_query(value))
}

pub fn host_from_url(raw_url: &str) -> String {
    Url::parse(raw_url)
        .ok()
        .and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
        .unwrap_or_default()
}

pub fn get_registrable_site(raw_url: &str) -> String {
    let host = host_from_url(raw_url);
    let parts: Vec<&str> = host.split('.').filter(|p| !p.is_empty()).collect();
    if parts.len() <= 2 {
        host
    } else {
        parts[parts.len() - 2..].join(".")
    }
}

pub fn is_third_party_request(request_url: &str, first_party_url: &str) -> bool {
    if first_party_url.is_empty() {
        return false;
    }
    let req_site = get_registrable_site(request_url);
    let doc_site = get_registrable_site(first_party_url);
    !req_site.is_empty() && !doc_site.is_empty() && req_site != doc_site
}

pub fn sanitize_download_filename(filename: &str) -> String {
    let norm = filename.replace('\\', "/");
    let base = norm.rsplit('/').next().unwrap_or("").trim();
    let mut safe: String = base
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if (c as u32) < 0x20 => '_',
            _ => c,
        })
        .collect();
    if safe.chars().all(|c| c == '.') || safe.is_empty() {
        safe = "download".to_string();
    }
    let stem_lower = safe.split('.').next().unwrap_or("").to_ascii_lowercase();
    let windows_reserved = [
        "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
        "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
    ];
    if windows_reserved.contains(&stem_lower.as_str()) {
        safe = format!("_{}", safe);
    }
    safe.chars().take(200).collect()
}

pub fn resolve_unique_download_path(dir: &Path, filename: &str) -> std::path::PathBuf {
    let safe = sanitize_download_filename(filename);
    let p = Path::new(&safe);
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("download");
    let mut candidate = dir.join(&safe);
    let mut counter = 1u32;
    while candidate.exists() {
        let next_name = if ext.is_empty() {
            format!("{} ({})", stem, counter)
        } else {
            format!("{} ({}).{}", stem, counter, ext)
        };
        candidate = dir.join(next_name);
        counter += 1;
    }
    candidate
}

pub fn is_valid_ipc_action(action: &str, payload: Option<&Value>) -> bool {
    let known: HashSet<&str> = [
        "get-state",
        "set-layout",
        "new-tab",
        "activate-tab",
        "close-tab",
        "close-other-tabs",
        "close-tabs-right",
        "reorder-tab",
        "reopen-closed",
        "navigate",
        "back",
        "forward",
        "reload",
        "stop",
        "home",
        "pin-tab",
        "mute-tab",
        "duplicate-tab",
        "hibernate-tab",
        "set-tab-mode",
        "mode-menu",
        "tab-context-menu",
        "split",
        "find",
        "stop-find",
        "zoom",
        "print",
        "save-page",
        "devtools",
        "view-source",
        "screenshot",
        "picture-in-picture",
        "reader",
        "close-reader",
        "toggle-bookmark",
        "remove-bookmark",
        "clear-history",
        "remove-history",
        "clear-data",
        "update-settings",
        "check-network",
        "test-vpn",
        "toggle-ai",
        "ai-ask",
        "test-tor",
        "new-workspace",
        "activate-workspace",
        "download-action",
        "copy-url",
        "window",
        "load-extension",
        "remove-extension",
        "list-extensions",
        "install-app",
        "open-logs",
        "clear-downloads",
        "preconnect",
        "activate-premium",
        "open-checkout",
        "reset-settings",
        "dismiss-notice",
        "export-bookmarks",
        "import-bookmarks",
        "set-site-permission",
        "toggle-extension",
        "uninstall-app",
        "launch-app",
        "toggle-site-shield",
        "update-filters",
        "report-site-breakage",
        "disconnect-tor",
        "tor-new-identity",
        "disconnect-vpn",
        "import-wireguard-conf",
        "muse-send",
        "muse-save-config",
        "muse-clear-chat",
        "muse-confirm-action",
        "muse-reject-action",
    ]
    .into_iter()
    .collect();

    if !known.contains(action) {
        return false;
    }
    let obj = match payload {
        None | Some(Value::Null) => None,
        Some(Value::Object(m)) => Some(m),
        Some(_) => return false,
    };
    match action {
        "navigate" => obj.and_then(|m| m.get("input")).and_then(|v| v.as_str()).is_some(),
        "activate-tab" | "close-tab" | "hibernate-tab" | "close-other-tabs" | "close-tabs-right" => {
            obj.and_then(|m| m.get("tabId")).and_then(|v| v.as_str()).is_some()
        }
        "set-tab-mode" => obj
            .and_then(|m| m.get("mode"))
            .and_then(|v| v.as_str())
            .map(|s| matches!(s, "standard" | "private" | "tor" | "vpn"))
            .unwrap_or(false),
        "window" => obj
            .and_then(|m| m.get("op"))
            .and_then(|v| v.as_str())
            .map(|s| matches!(s, "minimize" | "maximize" | "close"))
            .unwrap_or(false),
        _ => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn internal_and_navigation_urls() {
        assert!(is_allowed_navigation_url("aether://newtab"));
        assert!(is_allowed_navigation_url("aether://pay"));
        assert!(is_allowed_navigation_url("aether://muse"));
        assert!(is_allowed_navigation_url("https://www.youtube.com/watch?v=1"));
        assert!(!is_allowed_navigation_url("javascript:alert(1)"));
        assert!(!is_allowed_navigation_url("file:///C:/Windows/win.ini"));
    }

    #[test]
    fn normalizes_omnibox_inputs() {
        assert_eq!(normalize_input("aether://pay", "duckduckgo"), "aether://pay");
        assert_eq!(normalize_input("youtube.com", "duckduckgo"), "https://youtube.com");
        assert_eq!(normalize_input("privacy.onion", "duckduckgo"), "http://privacy.onion");
        assert_eq!(
            normalize_input("rust tauri tutorial", "duckduckgo"),
            "https://duckduckgo.com/?q=rust+tauri+tutorial"
        );
    }

    #[test]
    fn sanitizes_filenames() {
        assert_eq!(sanitize_download_filename("../../evil:file?.exe"), "evil_file_.exe");
        assert_eq!(sanitize_download_filename("CON.txt"), "_CON.txt");
    }
}
