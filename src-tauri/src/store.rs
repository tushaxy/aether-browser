use crate::muse::{MuseConfig, MuseMessage};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use uuid::Uuid;

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn internal_title_for(url: &str) -> Option<&'static str> {
    match url {
        "aether://newtab" => Some("New Tab"),
        "aether://pay" => Some("Aether Pay"),
        "aether://muse" => Some("Muse AI"),
        "aether://studio" => Some("UI Studio"),
        _ => None,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PwaEligible {
    pub name: String,
    pub start_url: String,
    pub manifest_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TabState {
    pub id: String,
    pub url: String,
    pub title: String,
    pub favicon: String,
    pub loading: bool,
    pub can_back: bool,
    pub can_forward: bool,
    pub pinned: bool,
    pub muted: bool,
    pub audible: bool,
    pub mode: String,
    pub workspace_id: String,
    pub hibernated: bool,
    pub blocked: u64,
    pub zoom: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pwa_eligible: Option<PwaEligible>,
    pub created_at: i64,
    pub last_active_at: i64,
}

impl TabState {
    pub fn new(url: &str, mode: &str, workspace_id: &str) -> Self {
        let now = now_ms();
        Self {
            id: Uuid::new_v4().to_string(),
            url: url.to_string(),
            title: internal_title_for(url).unwrap_or(url).to_string(),
            favicon: String::new(),
            loading: false,
            can_back: false,
            can_forward: false,
            pinned: false,
            muted: false,
            audible: false,
            mode: mode.to_string(),
            workspace_id: workspace_id.to_string(),
            hibernated: false,
            blocked: 0,
            zoom: 1.0,
            error: None,
            pwa_eligible: None,
            created_at: now,
            last_active_at: now,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bookmark {
    pub id: String,
    pub title: String,
    pub url: String,
    pub favicon: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: String,
    pub title: String,
    pub url: String,
    pub favicon: String,
    pub visited_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadState {
    pub id: String,
    pub filename: String,
    pub url: String,
    pub path: String,
    pub received: u64,
    pub total: u64,
    pub state: String,
    pub started_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub speed: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dangerous: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_host: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionItem {
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    pub name: String,
    pub version: String,
    pub enabled: bool,
    pub permissions: Vec<String>,
    pub broad_permissions: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApp {
    pub id: String,
    pub name: String,
    pub url: String,
    pub origin: String,
    pub has_manifest: bool,
    pub installed_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutItem {
    pub id: String,
    pub name: String,
    pub url: String,
}

pub fn default_shortcuts() -> Vec<ShortcutItem> {
    vec![
        ShortcutItem { id: "yt".into(), name: "YouTube".into(), url: "https://www.youtube.com".into() },
        ShortcutItem { id: "gh".into(), name: "GitHub".into(), url: "https://github.com".into() },
        ShortcutItem { id: "gpt".into(), name: "ChatGPT".into(), url: "https://chatgpt.com".into() },
        ShortcutItem { id: "x".into(), name: "X".into(), url: "https://x.com".into() },
        ShortcutItem { id: "rd".into(), name: "Reddit".into(), url: "https://www.reddit.com".into() },
        ShortcutItem { id: "wp".into(), name: "Wikipedia".into(), url: "https://www.wikipedia.org".into() },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub search_engine: String,
    pub homepage: String,
    pub accent: String,
    pub theme: String,
    pub website_color_scheme: String,
    pub new_tab_background: String,
    pub show_recent_on_new_tab: bool,
    pub shortcuts: Vec<ShortcutItem>,
    pub density: String,
    pub vertical_tabs: bool,
    pub bookmarks_bar: bool,
    pub shield: bool,
    pub https_upgrade: bool,
    pub block_third_party_cookies: bool,
    pub memory_saver: bool,
    pub tor_host: String,
    pub tor_port: u16,
    pub vpn_type: String,
    pub vpn_host: String,
    pub vpn_port: u16,
    pub vpn_mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wireguard_conf_name: Option<String>,
    pub tor_over_vpn: bool,
    pub shield_exceptions: Vec<String>,
    pub ui_version: u32,
    pub extensions: Vec<String>,
    pub extension_items: Vec<ExtensionItem>,
    pub installed_apps: Vec<InstalledApp>,
    pub site_permissions: HashMap<String, HashMap<String, String>>,
    pub muse_config: MuseConfig,
    pub font_size: u32,
    pub hardware_acceleration: bool,
    pub battery_saver: bool,
    pub low_resource_mode: bool,
    pub do_not_track: bool,
    pub ask_download_location: bool,
    pub language: String,
    pub startup_behavior: String,
    pub premium: bool,
    pub payment_link: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub upi_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub merchant_name: Option<String>,
    pub restore_session: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            search_engine: "duckduckgo".into(),
            homepage: "aether://newtab".into(),
            accent: "#ffffff".into(),
            theme: "black".into(),
            website_color_scheme: "match".into(),
            new_tab_background: "radial".into(),
            show_recent_on_new_tab: true,
            shortcuts: default_shortcuts(),
            density: "comfortable".into(),
            vertical_tabs: false,
            bookmarks_bar: false,
            shield: true,
            https_upgrade: true,
            block_third_party_cookies: true,
            memory_saver: true,
            tor_host: "127.0.0.1".into(),
            tor_port: 9050,
            vpn_type: "socks5".into(),
            vpn_host: String::new(),
            vpn_port: 1080,
            vpn_mode: "free".into(),
            wireguard_conf_name: None,
            tor_over_vpn: false,
            shield_exceptions: vec![],
            ui_version: 2,
            extensions: vec![],
            extension_items: vec![],
            installed_apps: vec![],
            site_permissions: HashMap::new(),
            muse_config: MuseConfig::default(),
            font_size: 16,
            hardware_acceleration: true,
            battery_saver: true,
            low_resource_mode: false,
            do_not_track: true,
            ask_download_location: false,
            language: "en-IN".into(),
            startup_behavior: "restore".into(),
            premium: false,
            payment_link: String::new(),
            upi_id: Some(String::new()),
            merchant_name: Some("Aether".into()),
            restore_session: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FindResult {
    pub active_match_ordinal: u32,
    pub matches: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderContent {
    pub title: String,
    pub text: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeVersions {
    pub electron: String,
    pub chrome: String,
    pub node: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserState {
    pub tabs: Vec<TabState>,
    pub active_tab_id: String,
    pub split_tab_id: Option<String>,
    pub workspaces: Vec<Workspace>,
    pub active_workspace_id: String,
    pub bookmarks: Vec<Bookmark>,
    pub history: Vec<HistoryItem>,
    pub downloads: Vec<DownloadState>,
    pub settings: Settings,
    pub resolved_theme: String,
    pub find_result: Option<FindResult>,
    pub can_reopen_closed: bool,
    pub tor_status: String,
    pub tor_bootstrap: u32,
    pub tor_detail: String,
    pub vpn_status: String,
    pub vpn_detail: String,
    pub vpn_connected_at: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vpn_exit_ip: Option<String>,
    pub adblock_ready: bool,
    pub adblock_updated_at: Option<i64>,
    pub ai_open: bool,
    pub muse_key_configured: bool,
    pub muse_messages: Vec<MuseMessage>,
    pub muse_busy: bool,
    pub muse_error: String,
    pub notice: String,
    pub reader: Option<ReaderContent>,
    pub platform: String,
    pub version: String,
    pub versions: RuntimeVersions,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PersistedStore {
    pub tabs: Vec<TabState>,
    pub active_tab_id: String,
    pub workspaces: Vec<Workspace>,
    pub active_workspace_id: String,
    pub bookmarks: Vec<Bookmark>,
    pub history: Vec<HistoryItem>,
    pub settings: Settings,
    pub muse_api_key: String,
}

pub fn app_data_dir() -> PathBuf {
    if let Some(proj) = directories::ProjectDirs::from("com", "tushar", "aether-browser") {
        proj.data_dir().to_path_buf()
    } else {
        std::env::temp_dir().join("aether-browser")
    }
}

pub fn load_store() -> PersistedStore {
    let path = app_data_dir().join("aether-store.json");
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<PersistedStore>(&raw) {
            return parsed;
        }
    }
    let ws = Workspace {
        id: "personal".into(),
        name: "Personal".into(),
        color: "#737373".into(),
    };
    let tab = TabState::new("aether://newtab", "standard", "personal");
    PersistedStore {
        active_tab_id: tab.id.clone(),
        tabs: vec![tab],
        workspaces: vec![ws],
        active_workspace_id: "personal".into(),
        bookmarks: vec![],
        history: vec![],
        settings: Settings::default(),
        muse_api_key: String::new(),
    }
}

pub fn save_store(store: &PersistedStore) {
    let dir = app_data_dir();
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("aether-store.json");
    if let Ok(json) = serde_json::to_string_pretty(store) {
        let _ = std::fs::write(path, json);
    }
}
