use crate::store::{Bookmark, TabState};

pub fn reorder_tab_in_list(tabs: &mut Vec<TabState>, from_id: &str, to_id: &str) -> bool {
    let Some(from_idx) = tabs.iter().position(|t| t.id == from_id) else {
        return false;
    };
    let Some(to_idx) = tabs.iter().position(|t| t.id == to_id) else {
        return false;
    };
    if from_idx == to_idx {
        return false;
    }
    let item = tabs.remove(from_idx);
    tabs.insert(to_idx, item);
    true
}

pub fn toggle_bookmark_in_list(bookmarks: &mut Vec<Bookmark>, tab: &TabState) -> bool {
    if let Some(pos) = bookmarks.iter().position(|b| b.url == tab.url) {
        bookmarks.remove(pos);
        false
    } else {
        bookmarks.insert(
            0,
            Bookmark {
                id: uuid::Uuid::new_v4().to_string(),
                title: tab.title.clone(),
                url: tab.url.clone(),
                favicon: tab.favicon.clone(),
                created_at: crate::store::now_ms(),
            },
        );
        true
    }
}

pub fn close_tab_in_list(
    tabs: &mut Vec<TabState>,
    closed_tabs: &mut Vec<TabState>,
    active_tab_id: &mut String,
    tab_id: &str,
) -> Option<TabState> {
    let pos = tabs.iter().position(|t| t.id == tab_id)?;
    let removed = tabs.remove(pos);
    closed_tabs.insert(0, removed.clone());
    if closed_tabs.len() > 30 {
        closed_tabs.truncate(30);
    }
    if tabs.is_empty() {
        let fresh = TabState::new("aether://newtab", "standard", &removed.workspace_id);
        *active_tab_id = fresh.id.clone();
        tabs.push(fresh);
    } else if active_tab_id == tab_id {
        let next_idx = pos.min(tabs.len() - 1);
        *active_tab_id = tabs[next_idx].id.clone();
    }
    Some(removed)
}
