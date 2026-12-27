pub const YOUTUBE_AD_CSS: &str = r#"
  ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-banner-promo-renderer,
  ytd-statement-banner-renderer, #masthead-ad, #player-ads,
  .video-ads, .ytp-ad-module, .ytp-ad-player-overlay, .ytp-ad-player-overlay-layout,
  .ytp-ad-overlay-container, .ytp-ad-text-overlay, .ytp-ad-image-overlay,
  ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer,
  ytd-display-ad-renderer, ytd-compact-promoted-video-renderer,
  ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
  tp-yt-paper-dialog:has(yt-mealbar-promo-renderer), ytd-mealbar-promo-renderer
  { display: none !important; }
"#;

pub const YOUTUBE_SHIELD_SCRIPT: &str = r#"(() => {
  if (window.__aetherShields) return;
  const host = (window.location && window.location.hostname) || "";
  if (!/(^|\.)youtube\.com$/.test(host) && host !== "youtu.be") return;
  window.__aetherShields = true;

  const AD_KEYS = new Set([
    "adPlacements",
    "playerAds",
    "adSlots",
    "adBreakHeartbeatParams",
    "adBreakParams",
    "playerAdParams",
    "adInfoRenderer",
    "adSlotRenderer",
    "instreamAdPlayerOverlayRenderer",
    "actionCompanionAdRenderer",
    "linearAdSequenceRenderer",
    "videoMastheadAdRenderer",
  ]);

  const hasAdKey = (obj) => {
    if (!obj || typeof obj !== "object") return false;
    if (Array.isArray(obj)) return obj.some((x) => hasAdKey(x));
    return !!(
      obj.adPlacements ||
      obj.playerAds ||
      obj.adSlots ||
      obj.adBreakParams ||
      obj.adBreakHeartbeatParams ||
      (obj.playerResponse && (obj.playerResponse.adPlacements || obj.playerResponse.playerAds || obj.playerResponse.adSlots))
    );
  };

  const hasAdHintInText = (text) =>
    typeof text === "string" &&
    text.length > 40 &&
    (text.includes("adPlacements") ||
      text.includes("playerAds") ||
      text.includes("adSlots") ||
      text.includes("adBreakHeartbeatParams"));

  const prune = (obj, depth) => {
    if (!obj || typeof obj !== "object" || depth > 12) return obj;
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) prune(obj[i], depth + 1);
      return obj;
    }
    for (const key of Object.keys(obj)) {
      if (AD_KEYS.has(key)) {
        delete obj[key];
        continue;
      }
      prune(obj[key], depth + 1);
    }
    return obj;
  };

  for (const prop of ["ytInitialPlayerResponse", "ytInitialData"]) {
    try {
      let current = window[prop];
      if (current && typeof current === "object") prune(current, 0);
      Object.defineProperty(window, prop, {
        configurable: true,
        get() { return current; },
        set(v) { current = prune(v, 0); },
      });
    } catch {}
  }

  const origParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    const result = origParse.call(this, text, reviver);
    try {
      if (hasAdHintInText(text) || hasAdKey(result)) prune(result, 0);
    } catch {}
    return result;
  };

  const isNoopAdEndpoint = (u) =>
    typeof u === "string" &&
    /youtube\.com\/(youtubei\/v1\/player\/ad_break|get_midroll_info|api\/stats\/ads|ptracking|pagead\/)/i.test(u);

  const isPlayerJsonEndpoint = (u) =>
    typeof u === "string" &&
    /youtube\.com\/youtubei\/v1\/(player|next)/i.test(u);

  if (typeof window.fetch === "function") {
    const origFetch = window.fetch;
    window.fetch = function (input, init) {
      const reqUrl = typeof input === "string" ? input : (input && input.url) || "";
      if (isNoopAdEndpoint(reqUrl)) {
        return Promise.resolve(
          new Response("{}", {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      const p = origFetch.apply(this, arguments);
      if (isPlayerJsonEndpoint(reqUrl)) {
        return p.then((res) => {
          try {
            Object.defineProperty(res, "__aetherPlayerRes", { value: true, configurable: true });
          } catch {}
          return res;
        });
      }
      return p;
    };
  }

  if (typeof Response !== "undefined" && Response.prototype) {
    if (Response.prototype.json) {
      const origJson = Response.prototype.json;
      Response.prototype.json = function () {
        return origJson.call(this).then((data) => {
          try {
            if (this.__aetherPlayerRes || hasAdKey(data)) prune(data, 0);
          } catch {}
          return data;
        });
      };
    }
    if (Response.prototype.text) {
      const origText = Response.prototype.text;
      Response.prototype.text = function () {
        const isTarget = !!this.__aetherPlayerRes;
        return origText.call(this).then((raw) => {
          try {
            if (isTarget || hasAdHintInText(raw)) {
              const parsed = origParse.call(JSON, raw);
              prune(parsed, 0);
              return JSON.stringify(parsed);
            }
          } catch {}
          return raw;
        });
      };
    }
  }

  let adWasActive = false;
  let savedMuted = false;

  const sweep = () => {
    try {
      const skip = document.querySelector(
        ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button__text, button[id^='skip-button']"
      );
      if (skip) skip.click();

      document.querySelectorAll(".ytp-ad-overlay-close-button").forEach((b) => b.click());

      const player = document.querySelector(".html5-video-player");
      const video = document.querySelector("video.html5-main-video, .html5-video-player video");
      const adShowing = !!(player && (player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting")));

      if (adShowing) {
        if (!adWasActive && video) savedMuted = !!video.muted;
        adWasActive = true;
        if (player) player.style.visibility = "hidden";
        if (video) {
          video.muted = true;
          if (isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.1) {
            video.currentTime = video.duration;
          }
          if (video.playbackRate < 16) video.playbackRate = 16;
        }
      } else if (adWasActive) {
        adWasActive = false;
        if (player) player.style.visibility = "";
        if (video) {
          video.muted = savedMuted;
          if (video.playbackRate > 2) video.playbackRate = 1;
        }
      }
    } catch {}
  };

  setInterval(sweep, 150);
  if (typeof MutationObserver !== "undefined" && document.documentElement) {
    new MutationObserver(sweep).observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }
})();"#;
