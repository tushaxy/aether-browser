use crate::network::{is_blocked_request, is_shield_active_for_url, is_youtube_json_noop_request};
use crate::security::{is_allowed_navigation_url, is_internal_page_url};
use crate::store::{app_data_dir, now_ms, BrowserState, HistoryItem};
use crate::youtube_shield::{YOUTUBE_AD_CSS, YOUTUBE_SHIELD_SCRIPT};
use std::sync::{Arc, Mutex};
use tauri::webview::{PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Webview, WebviewUrl};
use url::Url;
use uuid::Uuid;

#[derive(Debug, Clone)]
pub struct LayoutState {
    pub top: f64,
    pub left: f64,
    pub right: f64,
    pub bottom: f64,
    pub overlay: bool,
}

impl Default for LayoutState {
    fn default() -> Self {
        Self {
            top: 108.0,
            left: 0.0,
            right: 0.0,
            bottom: 0.0,
            overlay: false,
        }
    }
}

pub struct AppShared {
    pub state: Mutex<BrowserState>,
    pub muse_api_key: Mutex<String>,
    pub closed_tabs: Mutex<Vec<crate::store::TabState>>,
    pub layout: Mutex<LayoutState>,
}

pub fn label_for_tab(tab_id: &str) -> String {
    format!("tab-{}", tab_id)
}

pub fn emit_state(app: &AppHandle, shared: &Arc<AppShared>) {
    let snapshot = shared.state.lock().unwrap().clone();
    let _ = app.emit("aether:state", &snapshot);
    crate::store::save_store(&crate::store::PersistedStore {
        tabs: snapshot.tabs,
        active_tab_id: snapshot.active_tab_id,
        workspaces: snapshot.workspaces,
        active_workspace_id: snapshot.active_workspace_id,
        bookmarks: snapshot.bookmarks,
        history: snapshot.history,
        settings: snapshot.settings,
        muse_api_key: shared.muse_api_key.lock().unwrap().clone(),
    });
}

pub fn layout_views(app: &AppHandle, shared: &Arc<AppShared>) {
    let Some(window) = app.get_window("main") else {
        return;
    };
    let Ok(phys_size) = window.inner_size() else {
        return;
    };
    let scale = window.scale_factor().unwrap_or(1.0);
    let win_w = phys_size.width as f64 / scale;
    let win_h = phys_size.height as f64 / scale;

    if let Some(chrome) = app.get_webview("chrome") {
        let _ = chrome.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = chrome.set_size(LogicalSize::new(win_w, win_h));
    }

    let layout = shared.layout.lock().unwrap().clone();
    let st = shared.state.lock().unwrap().clone();
    let x = layout.left;
    let y = layout.top;
    let w = (win_w - layout.left - layout.right).max(0.0);
    let h = (win_h - layout.top - layout.bottom).max(0.0);

    let active_id = st.active_tab_id.clone();
    let split_id = st.split_tab_id.clone();

    for tab in &st.tabs {
        let lbl = label_for_tab(&tab.id);
        let Some(wv) = app.get_webview(&lbl) else {
            continue;
        };
        let is_active = tab.id == active_id;
        let is_split = split_id.as_deref() == Some(tab.id.as_str());
        let visible = !layout.overlay && (is_active || is_split) && !is_internal_page_url(&tab.url);

        if !visible {
            let _ = wv.hide();
            continue;
        }
        if split_id.is_some() && app.get_webview(&label_for_tab(split_id.as_deref().unwrap_or(""))).is_some() {
            let half = ((w - 8.0) / 2.0).max(0.0);
            if is_active {
                let _ = wv.set_position(LogicalPosition::new(x, y));
                let _ = wv.set_size(LogicalSize::new(half, h));
            } else {
                let _ = wv.set_position(LogicalPosition::new(x + half + 8.0, y));
                let _ = wv.set_size(LogicalSize::new((w - half - 8.0).max(0.0), h));
            }
        } else {
            let _ = wv.set_position(LogicalPosition::new(x, y));
            let _ = wv.set_size(LogicalSize::new(w, h));
        }
        let _ = wv.show();
    }
}

#[cfg(target_os = "windows")]
fn attach_windows_ad_shield(webview: &Webview, tab_id: String, app: AppHandle, shared: Arc<AppShared>) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
    };
    use webview2_com::WebResourceRequestedEventHandler;
    use windows::Win32::UI::Shell::SHCreateMemStream;
    use windows_core::{w, PWSTR};

    let _ = webview.with_webview(move |platform_wv| unsafe {
        let controller = platform_wv.controller();
        let env = platform_wv.environment();
        let Ok(core) = controller.CoreWebView2() else {
            return;
        };

        // Ensure YOUTUBE_SHIELD_SCRIPT executes at document-start before any page script (bypasses Trusted Types)
        let script_h = windows_core::HSTRING::from(YOUTUBE_SHIELD_SCRIPT);
        let _ = core.AddScriptToExecuteOnDocumentCreated(&script_h, None);

        // Intercept all HTTP/HTTPS subresources natively inside WebView2
        let _ = core.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);

        let handler = WebResourceRequestedEventHandler::create(Box::new(move |_wv, args| {
            let Some(args) = args else {
                return Ok(());
            };
            let Ok(req) = args.Request() else {
                return Ok(());
            };
            let mut uri_pwstr = PWSTR::null();
            if req.Uri(&mut uri_pwstr).is_err() {
                return Ok(());
            }
            let uri = webview2_com::take_pwstr(uri_pwstr);
            if !uri.starts_with("http://") && !uri.starts_with("https://") {
                return Ok(());
            }

            let (shield_on, site_url) = {
                let st = shared.state.lock().unwrap();
                let tab_url = st
                    .tabs
                    .iter()
                    .find(|t| t.id == tab_id)
                    .map(|t| t.url.clone())
                    .unwrap_or_default();
                let active = is_shield_active_for_url(
                    st.settings.shield,
                    if tab_url.is_empty() { &uri } else { &tab_url },
                    &st.settings.shield_exceptions,
                );
                (active, tab_url)
            };

            if !shield_on {
                return Ok(());
            }

            if is_youtube_json_noop_request(&uri) {
                if let Some(stream) = SHCreateMemStream(Some(b"{}")) {
                    if let Ok(resp) = env.CreateWebResourceResponse(
                        &stream,
                        200,
                        w!("OK"),
                        w!("Content-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\n"),
                    ) {
                        let _ = args.SetResponse(&resp);
                        {
                            let mut st = shared.state.lock().unwrap();
                            if let Some(t) = st.tabs.iter_mut().find(|t| t.id == tab_id) {
                                t.blocked += 1;
                            }
                        }
                        emit_state(&app, &shared);
                    }
                }
                return Ok(());
            }

            if is_blocked_request(&uri, &site_url) {
                if let Ok(resp) = env.CreateWebResourceResponse(None, 403, w!("Blocked by Aether Shield"), w!("")) {
                    let _ = args.SetResponse(&resp);
                    {
                        let mut st = shared.state.lock().unwrap();
                        if let Some(t) = st.tabs.iter_mut().find(|t| t.id == tab_id) {
                            t.blocked += 1;
                        }
                    }
                    emit_state(&app, &shared);
                }
            }
            Ok(())
        }));

        let mut token = 0i64;
        let _ = core.add_WebResourceRequested(&handler, &mut token);
    });
}

#[cfg(not(target_os = "windows"))]
fn attach_windows_ad_shield(_webview: &Webview, _tab_id: String, _app: AppHandle, _shared: Arc<AppShared>) {}

pub fn spawn_tab_webview(app: AppHandle, shared: Arc<AppShared>, tab_id: String, target_url: String) {
    if is_internal_page_url(&target_url) {
        layout_views(&app, &shared);
        return;
    }
    let lbl = label_for_tab(&tab_id);
    if let Some(existing) = app.get_webview(&lbl) {
        if let Ok(parsed) = Url::parse(&target_url) {
            let _ = existing.navigate(parsed);
        }
        layout_views(&app, &shared);
        return;
    }

    let Ok(parsed_url) = Url::parse(&target_url) else {
        return;
    };

    let (mode, tor_host, tor_port, vpn_type, vpn_host, vpn_port, tor_status) = {
        let st = shared.state.lock().unwrap();
        let m = st
            .tabs
            .iter()
            .find(|t| t.id == tab_id)
            .map(|t| t.mode.clone())
            .unwrap_or_else(|| "standard".into());
        (
            m,
            st.settings.tor_host.clone(),
            st.settings.tor_port,
            st.settings.vpn_type.clone(),
            st.settings.vpn_host.clone(),
            st.settings.vpn_port,
            st.tor_status.clone(),
        )
    };

    // Spawn on background thread to avoid WebView2 synchronous add_child deadlocks
    std::thread::spawn(move || {
        let Some(window) = app.get_window("main") else {
            return;
        };
        let scale = window.scale_factor().unwrap_or(1.0);
        let phys = window.inner_size().unwrap_or(tauri::PhysicalSize::new(1440, 900));
        let layout = shared.layout.lock().unwrap().clone();
        let w = (phys.width as f64 / scale - layout.left - layout.right).max(200.0);
        let h = (phys.height as f64 / scale - layout.top - layout.bottom).max(200.0);

        let app_nav = app.clone();
        let shared_nav = shared.clone();
        let tid_nav = tab_id.clone();

        let app_title = app.clone();
        let shared_title = shared.clone();
        let tid_title = tab_id.clone();

        let app_load = app.clone();
        let shared_load = shared.clone();
        let tid_load = tab_id.clone();

        let mut builder = WebviewBuilder::new(&lbl, WebviewUrl::External(parsed_url))
            .initialization_script_for_all_frames(YOUTUBE_SHIELD_SCRIPT)
            .on_navigation(move |u| {
                let s = u.as_str();
                if !is_allowed_navigation_url(s) {
                    return false;
                }
                let _ = app_nav;
                let mut st = shared_nav.state.lock().unwrap();
                if let Some(t) = st.tabs.iter_mut().find(|t| t.id == tid_nav) {
                    t.error = None;
                }
                true
            })
            .on_document_title_changed(move |_wv, new_title| {
                {
                    let mut st = shared_title.state.lock().unwrap();
                    if let Some(t) = st.tabs.iter_mut().find(|t| t.id == tid_title) {
                        if !new_title.trim().is_empty() {
                            t.title = new_title;
                        }
                    }
                }
                emit_state(&app_title, &shared_title);
            })
            .on_page_load(move |wv, payload| {
                let url_str = payload.url().to_string();
                match payload.event() {
                    PageLoadEvent::Started => {
                        let mut st = shared_load.state.lock().unwrap();
                        if let Some(t) = st.tabs.iter_mut().find(|t| t.id == tid_load) {
                            t.loading = true;
                            t.url = url_str;
                        }
                    }
                    PageLoadEvent::Finished => {
                        if url_str.contains("youtube.com") || url_str.contains("youtu.be") {
                            let css_js = format!(
                                "(() => {{ if (!document.getElementById('aether-yt-css')) {{ const s = document.createElement('style'); s.id='aether-yt-css'; s.textContent = {}; document.documentElement?.appendChild(s); }} }})()",
                                serde_json::to_string(YOUTUBE_AD_CSS).unwrap_or_else(|_| "\"\"".into())
                            );
                            let _ = wv.eval(&css_js);
                            let _ = wv.eval(YOUTUBE_SHIELD_SCRIPT);
                        }
                        {
                            let mut st = shared_load.state.lock().unwrap();
                            let tab_mode = st
                                .tabs
                                .iter()
                                .find(|t| t.id == tid_load)
                                .map(|t| t.mode.clone())
                                .unwrap_or_else(|| "standard".into());
                            let mut title_for_hist = url_str.clone();
                            if let Some(t) = st.tabs.iter_mut().find(|t| t.id == tid_load) {
                                t.loading = false;
                                t.url = url_str.clone();
                                t.can_back = true;
                                title_for_hist = t.title.clone();
                            }
                            if tab_mode != "private" && tab_mode != "tor" && url_str.starts_with("http") {
                                st.history.retain(|h| h.url != url_str);
                                st.history.insert(
                                    0,
                                    HistoryItem {
                                        id: Uuid::new_v4().to_string(),
                                        title: title_for_hist,
                                        url: url_str,
                                        favicon: String::new(),
                                        visited_at: now_ms(),
                                    },
                                );
                                if st.history.len() > 2000 {
                                    st.history.truncate(2000);
                                }
                            }
                        }
                        emit_state(&app_load, &shared_load);
                    }
                }
            });

        if mode == "private" || mode == "tor" {
            builder = builder.incognito(true);
        } else {
            let profile_dir = app_data_dir().join("profiles").join(&mode);
            let _ = std::fs::create_dir_all(&profile_dir);
            builder = builder.data_directory(profile_dir);
        }

        if mode == "tor" {
            let proxy_str = if tor_status == "online" {
                format!("socks5://{}:{}", tor_host, tor_port)
            } else {
                "http://127.0.0.1:0".to_string()
            };
            if let Ok(pu) = Url::parse(&proxy_str) {
                builder = builder.proxy_url(pu);
            }
        } else if mode == "vpn" && !vpn_host.trim().is_empty() {
            let proxy_str = format!("{}://{}:{}", vpn_type, vpn_host.trim(), vpn_port);
            if let Ok(pu) = Url::parse(&proxy_str) {
                builder = builder.proxy_url(pu);
            }
        }

        if let Ok(wv) = window.add_child(
            builder,
            LogicalPosition::new(layout.left, layout.top),
            LogicalSize::new(w, h),
        ) {
            attach_windows_ad_shield(&wv, tab_id.clone(), app.clone(), shared.clone());
            layout_views(&app, &shared);
        }
    });
}
