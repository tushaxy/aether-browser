use crate::security::host_from_url;
use url::Url;

pub const TRACKER_HOSTS: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "imasdk.googleapis.com",
    "2mdn.net",
    "google-analytics.com",
    "googletagmanager.com",
    "facebook.net",
    "connect.facebook.net",
    "analytics.twitter.com",
    "ads.twitter.com",
    "amazon-adsystem.com",
    "adnxs.com",
    "criteo.com",
    "criteo.net",
    "taboola.com",
    "outbrain.com",
    "scorecardresearch.com",
    "quantserve.com",
    "hotjar.com",
    "mixpanel.com",
    "segment.com",
    "segment.io",
    "amplitude.com",
    "fullstory.com",
    "clarity.ms",
    "bat.bing.com",
    "ads.linkedin.com",
    "snap.licdn.com",
    "analytics.tiktok.com",
    "ads.yahoo.com",
    "moatads.com",
    "adsrvr.org",
    "rubiconproject.com",
    "pubmatic.com",
    "openx.net",
    "casalemedia.com",
    "smartadserver.com",
    "yieldmo.com",
    "sharethrough.com",
];

fn is_yt_host(host: &str) -> bool {
    host == "youtube.com"
        || host.ends_with(".youtube.com")
        || host == "youtube-nocookie.com"
        || host.ends_with(".youtube-nocookie.com")
        || host == "youtu.be"
}

pub fn is_youtube_json_noop_request(raw_url: &str) -> bool {
    let Ok(u) = Url::parse(raw_url) else {
        return false;
    };
    let Some(host) = u.host_str().map(|h| h.to_ascii_lowercase()) else {
        return false;
    };
    if !is_yt_host(&host) {
        return false;
    }
    let path = u.path();
    path.starts_with("/youtubei/v1/player/ad_break")
        || path.starts_with("/get_midroll_info")
        || path.starts_with("/api/stats/ads")
        || path.starts_with("/ptracking")
        || path.starts_with("/pagead/adview")
}

pub fn is_youtube_ad_request(raw_url: &str, source_url: &str) -> bool {
    let Ok(u) = Url::parse(raw_url) else {
        return false;
    };
    let Some(host) = u.host_str().map(|h| h.to_ascii_lowercase()) else {
        return false;
    };
    let yt_ad_suffixes = [
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "imasdk.googleapis.com",
        "2mdn.net",
    ];
    if yt_ad_suffixes
        .iter()
        .any(|s| host == *s || host.ends_with(&format!(".{}", s)))
    {
        return true;
    }
    let path = u.path();
    if is_yt_host(&host)
        && (path.starts_with("/pagead/")
            || path.starts_with("/api/stats/ads")
            || path.starts_with("/ptracking")
            || path.starts_with("/get_midroll_info")
            || path.starts_with("/youtubei/v1/player/ad_break"))
    {
        return true;
    }
    if host.ends_with(".googlevideo.com") && path.starts_with("/videoplayback") {
        let has_ad_param = u
            .query_pairs()
            .any(|(k, _)| matches!(k.as_ref(), "oad" | "adformat" | "ad_type"));
        if has_ad_param {
            return true;
        }
        let lower_src = source_url.to_ascii_lowercase();
        if lower_src.contains("doubleclick") || lower_src.contains("pagead") {
            return true;
        }
    }
    false
}

pub fn is_blocked_request(raw_url: &str, source_url: &str) -> bool {
    let host = host_from_url(raw_url);
    if TRACKER_HOSTS
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{}", h)))
    {
        return true;
    }
    is_youtube_ad_request(raw_url, source_url)
}

pub fn is_shield_active_for_url(global_shield: bool, raw_url: &str, exceptions: &[String]) -> bool {
    if !global_shield {
        return false;
    }
    let host = host_from_url(raw_url);
    if host.is_empty() {
        return true;
    }
    !exceptions.iter().any(|ex| {
        let clean = ex.trim().to_ascii_lowercase();
        !clean.is_empty() && (host == clean || host.ends_with(&format!(".{}", clean)))
    })
}

pub fn toggle_host_exception(exceptions: &[String], raw_url: &str) -> Vec<String> {
    let host = host_from_url(raw_url);
    if host.is_empty() {
        return exceptions.to_vec();
    }
    if exceptions.iter().any(|e| e == &host) {
        exceptions.iter().filter(|e| *e != &host).cloned().collect()
    } else {
        let mut next = exceptions.to_vec();
        next.push(host);
        next
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn youtube_ad_blocking_and_noop() {
        assert!(is_youtube_json_noop_request("https://www.youtube.com/youtubei/v1/player/ad_break?key=1"));
        assert!(is_youtube_json_noop_request("https://www.youtube.com/get_midroll_info?v=abc"));
        assert!(!is_youtube_json_noop_request("https://www.youtube.com/youtubei/v1/player"));

        assert!(is_blocked_request("https://rr1---sn-xyz.googlevideo.com/videoplayback?oad=1", ""));
        assert!(!is_blocked_request("https://rr1---sn-xyz.googlevideo.com/videoplayback?itag=248", ""));
    }
}
