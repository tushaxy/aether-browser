#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod muse;
mod network;
mod security;
mod store;
mod tabs;
mod webview_host;
mod youtube_shield;

use crate::muse::{build_muse_prompt_messages, is_muse_configured, parse_proposed_actions, stream_muse_reply, MuseMessage};
use crate::network::toggle_host_exception;
use crate::security::{is_internal_page_url, is_valid_ipc_action, normalize_input};
use crate::store::{
    app_data_dir, internal_title_for, load_store, now_ms, BrowserState, ReaderContent,
    RuntimeVersions, Settings, TabState, Workspace,
};
use crate::tabs::{close_tab_in_list, reorder_tab_in_list, toggle_bookmark_in_list};
use crate::webview_host::{emit_state, label_for_tab, layout_views, spawn_tab_webview, AppShared, LayoutState};
use serde_json::{json, Value};
use std::net::TcpStream;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::webview::WebviewBuilder;
use tauri::window::WindowBuilder;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, WebviewUrl, WindowEvent};
use uuid::Uuid;

fn test_tcp_endpoint(host: &str, port: u16) -> bool {
    let addr = format!("{}:{}", host, port);
    addr.parse()
        .map(|sock| TcpStream::connect_timeout(&sock, Duration::from_millis(600)).is_ok())
        .unwrap_or(false)
}

#[tauri::command]
async fn aether_invoke(
    app: AppHandle,
    shared: State<'_, Arc<AppShared>>,
    action: String,
    payload: Option<Value>,
) -> Result<Value, String> {
    if !is_valid_ipc_action(&action, payload.as_ref()) {
        return Ok(Value::Bool(false));
    }
    let p = payload.unwrap_or_else(|| json!({}));
    let shared_arc = shared.inner().clone();

    match action.as_str() {
        "get-state" => {
            let st = shared_arc.state.lock().unwrap().clone();
            Ok(serde_json::to_value(st).unwrap_or(Value::Null))
        }
        "set-layout" => {
            {
                let mut l = shared_arc.layout.lock().unwrap();
                if let Some(v) = p.get("top").and_then(|v| v.as_f64()) { l.top = v.max(0.0); }
                if let Some(v) = p.get("left").and_then(|v| v.as_f64()) { l.left = v.max(0.0); }
                if let Some(v) = p.get("right").and_then(|v| v.as_f64()) { l.right = v.max(0.0); }
                if let Some(v) = p.get("bottom").and_then(|v| v.as_f64()) { l.bottom = v.max(0.0); }
                if let Some(v) = p.get("overlay").and_then(|v| v.as_bool()) { l.overlay = v; }
            }
            layout_views(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "new-tab" => {
            let url_in = p.get("url").and_then(|v| v.as_str()).unwrap_or("aether://newtab");
            let search_engine = shared_arc.state.lock().unwrap().settings.search_engine.clone();
            let norm = normalize_input(url_in, &search_engine);
            let mode = p
                .get("mode")
                .and_then(|v| v.as_str())
                .unwrap_or("standard")
                .to_string();
            let ws_id = {
                let st = shared_arc.state.lock().unwrap();
                p.get("workspaceId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| st.active_workspace_id.clone())
            };
            let tab = TabState::new(&norm, &mode, &ws_id);
            let tab_id = tab.id.clone();
            {
                let mut st = shared_arc.state.lock().unwrap();
                st.tabs.push(tab);
                st.active_tab_id = tab_id.clone();
            }
            emit_state(&app, &shared_arc);
            if !is_internal_page_url(&norm) {
                spawn_tab_webview(app.clone(), shared_arc.clone(), tab_id, norm);
            } else {
                layout_views(&app, &shared_arc);
            }
            Ok(Value::Bool(true))
        }
        "activate-tab" => {
            let tab_id = p.get("tabId").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let mut nav_target: Option<String> = None;
            {
                let mut st = shared_arc.state.lock().unwrap();
                if let Some(tab) = st.tabs.iter_mut().find(|t| t.id == tab_id) {
                    tab.last_active_at = now_ms();
                    tab.hibernated = false;
                    nav_target = Some(tab.url.clone());
                    st.active_tab_id = tab_id.clone();
                    if st.split_tab_id.as_deref() == Some(tab_id.as_str()) {
                        st.split_tab_id = None;
                    }
                    st.reader = None;
                }
            }
            if let Some(url) = nav_target {
                if !is_internal_page_url(&url) && app.get_webview(&label_for_tab(&tab_id)).is_none() {
                    spawn_tab_webview(app.clone(), shared_arc.clone(), tab_id, url);
                }
            }
            emit_state(&app, &shared_arc);
            layout_views(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "close-tab" => {
            let tab_id = p.get("tabId").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let removed = {
                let mut st = shared_arc.state.lock().unwrap();
                let mut closed = shared_arc.closed_tabs.lock().unwrap();
                let mut active = st.active_tab_id.clone();
                let res = close_tab_in_list(&mut st.tabs, &mut closed, &mut active, &tab_id);
                st.active_tab_id = active;
                st.can_reopen_closed = !closed.is_empty();
                if st.split_tab_id.as_deref() == Some(tab_id.as_str()) {
                    st.split_tab_id = None;
                }
                res
            };
            if let Some(r) = removed {
                if let Some(wv) = app.get_webview(&label_for_tab(&r.id)) {
                    let _ = wv.close();
                }
            }
            emit_state(&app, &shared_arc);
            layout_views(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "reopen-closed" => {
            let reopened = shared_arc.closed_tabs.lock().unwrap().pop();
            if let Some(tab) = reopened {
                let tid = tab.id.clone();
                let url = tab.url.clone();
                {
                    let mut st = shared_arc.state.lock().unwrap();
                    st.active_tab_id = tid.clone();
                    st.can_reopen_closed = !shared_arc.closed_tabs.lock().unwrap().is_empty();
                    st.tabs.push(tab);
                }
                emit_state(&app, &shared_arc);
                if !is_internal_page_url(&url) {
                    spawn_tab_webview(app.clone(), shared_arc.clone(), tid, url);
                }
                layout_views(&app, &shared_arc);
            }
            Ok(Value::Bool(true))
        }
        "reorder-tab" => {
            let from_id = p.get("fromId").and_then(|v| v.as_str()).unwrap_or("");
            let to_id = p.get("toId").and_then(|v| v.as_str()).unwrap_or("");
            {
                let mut st = shared_arc.state.lock().unwrap();
                reorder_tab_in_list(&mut st.tabs, from_id, to_id);
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "navigate" => {
            let input = p.get("input").and_then(|v| v.as_str()).unwrap_or("");
            let (tab_id, norm) = {
                let mut st = shared_arc.state.lock().unwrap();
                let norm = normalize_input(input, &st.settings.search_engine);
                let active_id = st.active_tab_id.clone();
                if let Some(t) = st.tabs.iter_mut().find(|t| t.id == active_id) {
                    t.url = norm.clone();
                    t.error = None;
                    t.blocked = 0;
                    if let Some(internal_title) = internal_title_for(&norm) {
                        t.title = internal_title.to_string();
                        t.loading = false;
                    }
                }
                (active_id, norm)
            };
            emit_state(&app, &shared_arc);
            if is_internal_page_url(&norm) {
                layout_views(&app, &shared_arc);
            } else {
                spawn_tab_webview(app.clone(), shared_arc.clone(), tab_id, norm);
            }
            Ok(Value::Bool(true))
        }
        "back" => {
            let active_id = shared_arc.state.lock().unwrap().active_tab_id.clone();
            if let Some(wv) = app.get_webview(&label_for_tab(&active_id)) {
                let _ = wv.eval("window.history.back()");
            }
            Ok(Value::Bool(true))
        }
        "forward" => {
            let active_id = shared_arc.state.lock().unwrap().active_tab_id.clone();
            if let Some(wv) = app.get_webview(&label_for_tab(&active_id)) {
                let _ = wv.eval("window.history.forward()");
            }
            Ok(Value::Bool(true))
        }
        "reload" => {
            let active_id = shared_arc.state.lock().unwrap().active_tab_id.clone();
            if let Some(wv) = app.get_webview(&label_for_tab(&active_id)) {
                let _ = wv.eval("window.location.reload()");
            }
            Ok(Value::Bool(true))
        }
        "stop" => {
            let active_id = shared_arc.state.lock().unwrap().active_tab_id.clone();
            if let Some(wv) = app.get_webview(&label_for_tab(&active_id)) {
                let _ = wv.eval("window.stop()");
            }
            Ok(Value::Bool(true))
        }
        "home" => {
            let (tab_id, home_url) = {
                let mut st = shared_arc.state.lock().unwrap();
                let h = normalize_input(&st.settings.homepage, &st.settings.search_engine);
                let active_id = st.active_tab_id.clone();
                if let Some(t) = st.tabs.iter_mut().find(|t| t.id == active_id) {
                    t.url = h.clone();
                    if let Some(it) = internal_title_for(&h) {
                        t.title = it.to_string();
                    }
                }
                (active_id, h)
            };
            emit_state(&app, &shared_arc);
            if !is_internal_page_url(&home_url) {
                spawn_tab_webview(app.clone(), shared_arc.clone(), tab_id, home_url);
            } else {
                layout_views(&app, &shared_arc);
            }
            Ok(Value::Bool(true))
        }
        "split" => {
            {
                let mut st = shared_arc.state.lock().unwrap();
                if st.split_tab_id.is_some() {
                    st.split_tab_id = None;
                } else {
                    let active = st.active_tab_id.clone();
                    let ws = st.active_workspace_id.clone();
                    st.split_tab_id = st
                        .tabs
                        .iter()
                        .find(|t| t.id != active && t.workspace_id == ws && !is_internal_page_url(&t.url))
                        .map(|t| t.id.clone());
                }
            }
            emit_state(&app, &shared_arc);
            layout_views(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "pin-tab" => {
            {
                let mut st = shared_arc.state.lock().unwrap();
                let active = st.active_tab_id.clone();
                if let Some(t) = st.tabs.iter_mut().find(|t| t.id == active) {
                    t.pinned = !t.pinned;
                }
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "mute-tab" => {
            let tid = {
                let mut st = shared_arc.state.lock().unwrap();
                let target = p
                    .get("tabId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| st.active_tab_id.clone());
                let mut muted = false;
                if let Some(t) = st.tabs.iter_mut().find(|t| t.id == target) {
                    t.muted = !t.muted;
                    muted = t.muted;
                }
                (target, muted)
            };
            if let Some(wv) = app.get_webview(&label_for_tab(&tid.0)) {
                let _ = wv.eval(&format!("document.querySelectorAll('video,audio').forEach(m=>m.muted={})", tid.1));
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "duplicate-tab" => {
            let (url, mode, ws) = {
                let st = shared_arc.state.lock().unwrap();
                let active = st.active_tab_id.clone();
                let t = st.tabs.iter().find(|x| x.id == active);
                (
                    t.map(|x| x.url.clone()).unwrap_or_else(|| "aether://newtab".into()),
                    t.map(|x| x.mode.clone()).unwrap_or_else(|| "standard".into()),
                    st.active_workspace_id.clone(),
                )
            };
            let fresh = TabState::new(&url, &mode, &ws);
            let tid = fresh.id.clone();
            {
                let mut st = shared_arc.state.lock().unwrap();
                st.tabs.push(fresh);
                st.active_tab_id = tid.clone();
            }
            emit_state(&app, &shared_arc);
            if !is_internal_page_url(&url) {
                spawn_tab_webview(app.clone(), shared_arc.clone(), tid, url);
            }
            Ok(Value::Bool(true))
        }
        "set-tab-mode" => {
            let mode = p.get("mode").and_then(|v| v.as_str()).unwrap_or("standard").to_string();
            let (tid, url) = {
                let mut st = shared_arc.state.lock().unwrap();
                let active = st.active_tab_id.clone();
                let mut u = String::new();
                if let Some(t) = st.tabs.iter_mut().find(|t| t.id == active) {
                    t.mode = mode.clone();
                    u = t.url.clone();
                }
                (active, u)
            };
            if let Some(wv) = app.get_webview(&label_for_tab(&tid)) {
                let _ = wv.close();
            }
            emit_state(&app, &shared_arc);
            if !is_internal_page_url(&url) {
                spawn_tab_webview(app.clone(), shared_arc.clone(), tid, url);
            }
            Ok(Value::Bool(true))
        }
        "find" => {
            let text = p.get("text").and_then(|v| v.as_str()).unwrap_or("");
            let backward = p.get("forward").and_then(|v| v.as_bool()) == Some(false);
            let active = shared_arc.state.lock().unwrap().active_tab_id.clone();
            if let Some(wv) = app.get_webview(&label_for_tab(&active)) {
                if !text.is_empty() {
                    let js = format!(
                        "window.find({}, false, {}, true, false, false, false)",
                        serde_json::to_string(text).unwrap_or_else(|_| "\"\"".into()),
                        backward
                    );
                    let _ = wv.eval(&js);
                }
            }
            Ok(Value::Bool(true))
        }
        "stop-find" => {
            shared_arc.state.lock().unwrap().find_result = None;
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "picture-in-picture" => {
            let active = shared_arc.state.lock().unwrap().active_tab_id.clone();
            if let Some(wv) = app.get_webview(&label_for_tab(&active)) {
                let _ = wv.eval("document.querySelector('video')?.requestPictureInPicture?.()");
            }
            Ok(Value::Bool(true))
        }
        "reader" => {
            let (tid, url, title) = {
                let st = shared_arc.state.lock().unwrap();
                let active = st.active_tab_id.clone();
                let t = st.tabs.iter().find(|x| x.id == active);
                (
                    active,
                    t.map(|x| x.url.clone()).unwrap_or_default(),
                    t.map(|x| x.title.clone()).unwrap_or_default(),
                )
            };
            if let Some(wv) = app.get_webview(&label_for_tab(&tid)) {
                let (tx, rx) = tokio::sync::oneshot::channel::<String>();
                let tx_cell = Arc::new(Mutex::new(Some(tx)));
                let _ = wv.eval_with_callback(
                    "(document.querySelector('article')?.innerText || document.body?.innerText || '').slice(0, 15000)",
                    move |res| {
                        if let Some(sender) = tx_cell.lock().unwrap().take() {
                            let _ = sender.send(res);
                        }
                    },
                );
                let text_raw = tokio::time::timeout(Duration::from_secs(2), rx)
                    .await
                    .ok()
                    .and_then(|r| r.ok())
                    .unwrap_or_default();
                let parsed: String = serde_json::from_str(&text_raw).unwrap_or(text_raw);
                {
                    let mut st = shared_arc.state.lock().unwrap();
                    st.reader = Some(ReaderContent { title, text: parsed, url });
                }
                emit_state(&app, &shared_arc);
            }
            Ok(Value::Bool(true))
        }
        "close-reader" => {
            shared_arc.state.lock().unwrap().reader = None;
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "toggle-bookmark" => {
            {
                let mut st = shared_arc.state.lock().unwrap();
                let active = st.active_tab_id.clone();
                if let Some(tab) = st.tabs.iter().find(|t| t.id == active).cloned() {
                    let mut bms = st.bookmarks.clone();
                    let added = toggle_bookmark_in_list(&mut bms, &tab);
                    st.bookmarks = bms;
                    st.notice = if added {
                        format!("Bookmarked {}", tab.title)
                    } else {
                        "Bookmark removed".into()
                    };
                }
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "remove-bookmark" => {
            let bid = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
            shared_arc.state.lock().unwrap().bookmarks.retain(|b| b.id != bid);
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "clear-history" => {
            shared_arc.state.lock().unwrap().history.clear();
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "remove-history" => {
            let hid = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
            shared_arc.state.lock().unwrap().history.retain(|h| h.id != hid);
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "new-workspace" => {
            let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
            if !name.is_empty() {
                let ws_id = Uuid::new_v4().to_string();
                let tab = TabState::new("aether://newtab", "standard", &ws_id);
                let tid = tab.id.clone();
                {
                    let mut st = shared_arc.state.lock().unwrap();
                    st.workspaces.push(Workspace {
                        id: ws_id.clone(),
                        name: name.chars().take(24).collect(),
                        color: "#3b82f6".into(),
                    });
                    st.active_workspace_id = ws_id;
                    st.active_tab_id = tid;
                    st.tabs.push(tab);
                }
                emit_state(&app, &shared_arc);
                layout_views(&app, &shared_arc);
            }
            Ok(Value::Bool(true))
        }
        "activate-workspace" => {
            let ws_id = p.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            {
                let mut st = shared_arc.state.lock().unwrap();
                if st.workspaces.iter().any(|w| w.id == ws_id) {
                    st.active_workspace_id = ws_id.clone();
                    if let Some(first) = st.tabs.iter().find(|t| t.workspace_id == ws_id) {
                        st.active_tab_id = first.id.clone();
                    } else {
                        let tab = TabState::new("aether://newtab", "standard", &ws_id);
                        st.active_tab_id = tab.id.clone();
                        st.tabs.push(tab);
                    }
                }
            }
            emit_state(&app, &shared_arc);
            layout_views(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "update-settings" => {
            let updated_settings = {
                let mut st = shared_arc.state.lock().unwrap();
                let mut current_val = serde_json::to_value(&st.settings).unwrap_or(json!({}));
                if let (Some(curr_map), Some(patch_map)) = (current_val.as_object_mut(), p.as_object()) {
                    for (k, v) in patch_map {
                        curr_map.insert(k.clone(), v.clone());
                    }
                }
                if let Ok(parsed) = serde_json::from_value::<Settings>(current_val) {
                    st.settings = parsed;
                    st.resolved_theme = if st.settings.theme == "white" {
                        "white".into()
                    } else {
                        "black".into()
                    };
                }
                st.settings.clone()
            };
            emit_state(&app, &shared_arc);
            Ok(serde_json::to_value(updated_settings).unwrap_or(Value::Bool(true)))
        }
        "toggle-site-shield" => {
            let target_url = p.get("url").and_then(|v| v.as_str()).unwrap_or("");
            {
                let mut st = shared_arc.state.lock().unwrap();
                st.settings.shield_exceptions = toggle_host_exception(&st.settings.shield_exceptions, target_url);
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "check-network" | "test-tor" | "test-vpn" => {
            let (tor_host, tor_port, vpn_host, vpn_port) = {
                let st = shared_arc.state.lock().unwrap();
                (
                    st.settings.tor_host.clone(),
                    st.settings.tor_port,
                    st.settings.vpn_host.clone(),
                    st.settings.vpn_port,
                )
            };
            let tor_ok = test_tcp_endpoint(&tor_host, tor_port);
            let vpn_ok = !vpn_host.trim().is_empty() && test_tcp_endpoint(vpn_host.trim(), vpn_port);
            {
                let mut st = shared_arc.state.lock().unwrap();
                st.tor_status = if tor_ok { "online".into() } else { "offline".into() };
                st.tor_bootstrap = if tor_ok { 100 } else { 0 };
                st.tor_detail = if tor_ok {
                    format!("SOCKS5 verified at {}:{}", tor_host, tor_port)
                } else {
                    format!("No Tor proxy listening on {}:{}", tor_host, tor_port)
                };
                st.vpn_status = if vpn_ok { "online".into() } else { "unconfigured".into() };
                st.vpn_detail = if vpn_ok {
                    format!("Gateway reachable at {}:{}", vpn_host, vpn_port)
                } else {
                    "No active VPN proxy connected".into()
                };
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "activate-premium" => {
            let key = p.get("key").and_then(|v| v.as_str()).unwrap_or("").trim().to_ascii_uppercase();
            let parts: Vec<&str> = key.split('-').collect();
            let valid = parts.len() == 4
                && parts[0] == "AETHER"
                && parts[1..].iter().all(|seg| seg.len() == 4 && seg.chars().all(|c| c.is_ascii_alphanumeric()));
            {
                let mut st = shared_arc.state.lock().unwrap();
                if valid {
                    st.settings.premium = true;
                    st.notice = "Aether Premium activated. Thank you!".into();
                } else {
                    st.notice = "That license key does not look valid.".into();
                }
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(valid))
        }
        "open-checkout" => {
            let (upi_id, merchant, payment_link) = {
                let st = shared_arc.state.lock().unwrap();
                (
                    st.settings.upi_id.clone().unwrap_or_default().trim().to_string(),
                    st.settings.merchant_name.clone().unwrap_or_else(|| "Aether".into()),
                    st.settings.payment_link.clone(),
                )
            };
            let amount = p.get("amount").and_then(|v| v.as_u64()).unwrap_or(149);
            let method_id = p.get("methodId").and_then(|v| v.as_str()).unwrap_or("");
            let msg = if !upi_id.is_empty() && (method_id == "upi" || payment_link.is_empty()) {
                let upi_url = format!(
                    "upi://pay?pa={}&pn={}&am={}&cu=INR&tn={}",
                    url::form_urlencoded::byte_serialize(upi_id.as_bytes()).collect::<String>(),
                    url::form_urlencoded::byte_serialize(merchant.as_bytes()).collect::<String>(),
                    amount,
                    url::form_urlencoded::byte_serialize(format!("{} Checkout", merchant).as_bytes()).collect::<String>()
                );
                let _ = open::that(upi_url);
                "UPI payment prompt opened in your UPI app"
            } else if payment_link.starts_with("http://") || payment_link.starts_with("https://") {
                let _ = open::that(payment_link);
                "Checkout opened in your default browser"
            } else {
                "Payment gateway not connected yet. Link your UPI ID or Razorpay/Stripe URL on aether://pay."
            };
            shared_arc.state.lock().unwrap().notice = msg.into();
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "muse-save-config" => {
            if let Some(cfg) = p.get("config") {
                let mut st = shared_arc.state.lock().unwrap();
                if let Some(prov) = cfg.get("provider").and_then(|v| v.as_str()) { st.settings.muse_config.provider = prov.into(); }
                if let Some(m) = cfg.get("model").and_then(|v| v.as_str()) { st.settings.muse_config.model = m.into(); }
                if let Some(b) = cfg.get("baseUrl").and_then(|v| v.as_str()) { st.settings.muse_config.base_url = b.into(); }
                if let Some(share) = cfg.get("sharePageContext").and_then(|v| v.as_bool()) {
                    st.settings.muse_config.share_page_context = share;
                }
            }
            if let Some(key) = p.get("apiKey").and_then(|v| v.as_str()) {
                let clean = key.trim().to_string();
                *shared_arc.muse_api_key.lock().unwrap() = clean.clone();
                shared_arc.state.lock().unwrap().muse_key_configured = !clean.is_empty();
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "muse-clear-chat" => {
            {
                let mut st = shared_arc.state.lock().unwrap();
                st.muse_messages.clear();
                st.muse_error.clear();
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "muse-send" => {
            let prompt = p.get("prompt").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
            let compare_tabs = p.get("compareTabs").and_then(|v| v.as_bool()).unwrap_or(false);
            if prompt.is_empty() {
                return Ok(Value::Bool(false));
            }
            let (cfg, api_key, history_msgs, target_tabs) = {
                let mut st = shared_arc.state.lock().unwrap();
                let key = shared_arc.muse_api_key.lock().unwrap().clone();
                if !is_muse_configured(&st.settings.muse_config, !key.is_empty()) {
                    st.muse_error = "Muse provider is not configured.".into();
                    return Ok(Value::Bool(false));
                }
                let active = st.active_tab_id.clone();
                let ws = st.active_workspace_id.clone();
                let active_url = st.tabs.iter().find(|t| t.id == active).map(|t| t.url.clone());
                let share_ctx = st.settings.muse_config.share_page_context;
                st.muse_messages.push(MuseMessage {
                    id: Uuid::new_v4().to_string(),
                    role: "user".into(),
                    content: prompt.clone(),
                    page_url: if share_ctx { active_url } else { None },
                    created_at: now_ms(),
                    actions: None,
                });
                st.muse_busy = true;
                st.muse_error.clear();
                let targets: Vec<(String, String, String)> = if st.settings.muse_config.share_page_context {
                    if compare_tabs {
                        st.tabs
                            .iter()
                            .filter(|t| t.workspace_id == ws && !is_internal_page_url(&t.url) && t.mode == "standard")
                            .take(4)
                            .map(|t| (t.id.clone(), t.title.clone(), t.url.clone()))
                            .collect()
                    } else {
                        st.tabs
                            .iter()
                            .filter(|t| t.id == active && !is_internal_page_url(&t.url))
                            .map(|t| (t.id.clone(), t.title.clone(), t.url.clone()))
                            .collect()
                    }
                } else {
                    vec![]
                };
                (st.settings.muse_config.clone(), key, st.muse_messages.clone(), targets)
            };
            emit_state(&app, &shared_arc);

            let mut contexts = Vec::new();
            for (tid, title, url) in target_tabs {
                if let Some(wv) = app.get_webview(&label_for_tab(&tid)) {
                    let (tx, rx) = tokio::sync::oneshot::channel::<String>();
                    let tx_cell = Arc::new(Mutex::new(Some(tx)));
                    let _ = wv.eval_with_callback(
                        "(document.body?.innerText || '').slice(0, 6000)",
                        move |res| {
                            if let Some(s) = tx_cell.lock().unwrap().take() {
                                let _ = s.send(res);
                            }
                        },
                    );
                    let raw = tokio::time::timeout(Duration::from_secs(2), rx)
                        .await
                        .ok()
                        .and_then(|r| r.ok())
                        .unwrap_or_default();
                    let decoded: String = serde_json::from_str(&raw).unwrap_or(raw);
                    contexts.push((title, url, decoded));
                }
            }

            let msgs = build_muse_prompt_messages(&prompt, &history_msgs, &contexts);
            let stream_id = Uuid::new_v4().to_string();
            let app_stream = app.clone();
            let sid = stream_id.clone();

            match stream_muse_reply(&cfg, &api_key, &msgs, move |text| {
                let _ = app_stream.emit(
                    "aether:ai-stream",
                    json!({ "id": sid, "text": text, "done": false }),
                );
            })
            .await
            {
                Ok(full_reply) => {
                    let _ = app.emit("aether:ai-stream", json!({ "id": stream_id, "text": full_reply, "done": true }));
                    let (clean, actions) = parse_proposed_actions(&full_reply);
                    let mut st = shared_arc.state.lock().unwrap();
                    st.muse_busy = false;
                    st.muse_messages.push(MuseMessage {
                        id: stream_id,
                        role: "assistant".into(),
                        content: clean,
                        page_url: None,
                        created_at: now_ms(),
                        actions: if actions.is_empty() { None } else { Some(actions) },
                    });
                }
                Err(err) => {
                    let _ = app.emit("aether:ai-stream", json!({ "id": stream_id, "text": "", "done": true }));
                    let mut st = shared_arc.state.lock().unwrap();
                    st.muse_busy = false;
                    st.muse_error = err;
                }
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "muse-confirm-action" => {
            let msg_id = p.get("messageId").and_then(|v| v.as_str()).unwrap_or("");
            let act_id = p.get("actionId").and_then(|v| v.as_str()).unwrap_or("");
            let mut nav_to: Option<String> = None;
            {
                let mut st = shared_arc.state.lock().unwrap();
                let search = st.settings.search_engine.clone();
                if let Some(m) = st.muse_messages.iter_mut().find(|m| m.id == msg_id) {
                    if let Some(acts) = m.actions.as_mut() {
                        if let Some(a) = acts.iter_mut().find(|a| a.id == act_id) {
                            a.status = "executed".into();
                            if a.kind == "navigate" {
                                nav_to = Some(normalize_input(&a.target, &search));
                            }
                        }
                    }
                }
            }
            if let Some(url) = nav_to {
                let tid = {
                    let mut st = shared_arc.state.lock().unwrap();
                    let active = st.active_tab_id.clone();
                    if let Some(t) = st.tabs.iter_mut().find(|t| t.id == active) {
                        t.url = url.clone();
                    }
                    active
                };
                if !is_internal_page_url(&url) {
                    spawn_tab_webview(app.clone(), shared_arc.clone(), tid, url);
                }
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "muse-reject-action" => {
            let msg_id = p.get("messageId").and_then(|v| v.as_str()).unwrap_or("");
            let act_id = p.get("actionId").and_then(|v| v.as_str()).unwrap_or("");
            {
                let mut st = shared_arc.state.lock().unwrap();
                if let Some(m) = st.muse_messages.iter_mut().find(|m| m.id == msg_id) {
                    if let Some(acts) = m.actions.as_mut() {
                        if let Some(a) = acts.iter_mut().find(|a| a.id == act_id) {
                            a.status = "rejected".into();
                        }
                    }
                }
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "window" => {
            let op = p.get("op").and_then(|v| v.as_str()).unwrap_or("");
            if let Some(win) = app.get_window("main") {
                match op {
                    "minimize" => { let _ = win.minimize(); }
                    "maximize" => {
                        if win.is_maximized().unwrap_or(false) {
                            let _ = win.unmaximize();
                        } else {
                            let _ = win.maximize();
                        }
                    }
                    "close" => { let _ = win.close(); }
                    _ => {}
                }
            }
            Ok(Value::Bool(true))
        }
        "open-logs" => {
            let _ = open::that(app_data_dir());
            Ok(Value::Bool(true))
        }
        "dismiss-notice" => {
            shared_arc.state.lock().unwrap().notice.clear();
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "reset-settings" => {
            {
                let mut st = shared_arc.state.lock().unwrap();
                let premium = st.settings.premium;
                st.settings = Settings::default();
                st.settings.premium = premium;
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "toggle-ai" => {
            let open_flag = p.get("open").and_then(|v| v.as_bool()).unwrap_or(false);
            shared_arc.state.lock().unwrap().ai_open = open_flag;
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        "clear-data" => {
            {
                let mut st = shared_arc.state.lock().unwrap();
                st.history.clear();
                st.notice = "Cleared local history".into();
            }
            emit_state(&app, &shared_arc);
            Ok(Value::Bool(true))
        }
        _ => Ok(Value::Bool(true)),
    }
}

fn main() {
    let persisted = load_store();
    let has_muse_key = !persisted.muse_api_key.trim().is_empty();
    let resolved_theme = if persisted.settings.theme == "white" {
        "white".to_string()
    } else {
        "black".to_string()
    };
    let initial_state = BrowserState {
        tabs: if persisted.tabs.is_empty() {
            vec![TabState::new("aether://newtab", "standard", "personal")]
        } else {
            persisted.tabs
        },
        active_tab_id: persisted.active_tab_id,
        split_tab_id: None,
        workspaces: if persisted.workspaces.is_empty() {
            vec![Workspace {
                id: "personal".into(),
                name: "Personal".into(),
                color: "#737373".into(),
            }]
        } else {
            persisted.workspaces
        },
        active_workspace_id: if persisted.active_workspace_id.is_empty() {
            "personal".into()
        } else {
            persisted.active_workspace_id
        },
        bookmarks: persisted.bookmarks,
        history: persisted.history,
        downloads: vec![],
        settings: persisted.settings,
        resolved_theme,
        find_result: None,
        can_reopen_closed: false,
        tor_status: "off".into(),
        tor_bootstrap: 0,
        tor_detail: "Tor is off".into(),
        vpn_status: "unconfigured".into(),
        vpn_detail: "Not configured".into(),
        vpn_connected_at: None,
        vpn_exit_ip: None,
        adblock_ready: true,
        adblock_updated_at: Some(now_ms()),
        ai_open: false,
        muse_key_configured: has_muse_key,
        muse_messages: vec![],
        muse_busy: false,
        muse_error: String::new(),
        notice: String::new(),
        reader: None,
        platform: std::env::consts::OS.to_string(),
        version: "7.0.0".into(),
        versions: RuntimeVersions {
            electron: "Rust + Tauri v2".into(),
            chrome: "Native WebView".into(),
            node: "Tokio".into(),
        },
    };

    let shared = Arc::new(AppShared {
        state: Mutex::new(initial_state),
        muse_api_key: Mutex::new(persisted.muse_api_key),
        closed_tabs: Mutex::new(vec![]),
        layout: Mutex::new(LayoutState::default()),
    });

    tauri::Builder::default()
        .manage(shared.clone())
        .invoke_handler(tauri::generate_handler![aether_invoke])
        .setup(move |app| {
            let window = WindowBuilder::new(app, "main")
                .title("Aether")
                .inner_size(1160.0, 720.0)
                .min_inner_size(760.0, 520.0)
                .center()
                .decorations(false)
                .build()?;

            let chrome_builder = WebviewBuilder::new("chrome", WebviewUrl::App("index.html".into()))
                .auto_resize();
            let scale = window.scale_factor().unwrap_or(1.0);
            let phys = window.inner_size().unwrap_or(tauri::PhysicalSize::new(1440, 900));
            let _chrome = window.add_child(
                chrome_builder,
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(phys.width as f64 / scale, phys.height as f64 / scale),
            )?;

            let handle_resize = app.handle().clone();
            let shared_resize = shared.clone();
            window.on_window_event(move |ev| {
                if matches!(ev, WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }) {
                    layout_views(&handle_resize, &shared_resize);
                }
            });

            // Restore initial external tab if startup tab is not internal
            let (init_tid, init_url) = {
                let st = shared.state.lock().unwrap();
                let active = st.active_tab_id.clone();
                let u = st
                    .tabs
                    .iter()
                    .find(|t| t.id == active)
                    .map(|t| t.url.clone())
                    .unwrap_or_else(|| "aether://newtab".into());
                (active, u)
            };
            if !is_internal_page_url(&init_url) {
                spawn_tab_webview(app.handle().clone(), shared.clone(), init_tid, init_url);
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Aether Browser");
}
