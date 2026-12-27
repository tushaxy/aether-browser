// Shared main-world YouTube ad-pruning and skipper scriptlet.
// Executed via webFrame.executeJavaScript (preload, before page scripts) and
// webContents.executeJavaScript (dom-ready fallback) so Trusted Types CSP on
// youtube.com never blocks injection.
export const YOUTUBE_SHIELD_SCRIPT = `(() => {
  if (window.__aetherShields) return;
  const host = (window.location && window.location.hostname) || "";
  if (!/(^|\\.)youtube\\.com$/.test(host) && host !== "youtu.be") return;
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
    return !!(
      obj.adPlacements ||
      obj.playerAds ||
      obj.adSlots ||
      obj.adBreakParams ||
      (obj.playerResponse && (obj.playerResponse.adPlacements || obj.playerResponse.playerAds || obj.playerResponse.adSlots))
    );
  };

  const prune = (obj, depth) => {
    if (!obj || typeof obj !== "object" || depth > 10) return obj;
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

  // 1. Prune initial SSR globals if already present, and trap future assignments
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

  // 2. Trap JSON.parse for inline JSON payloads
  const origParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    const result = origParse.call(this, text, reviver);
    try {
      if (hasAdKey(result)) prune(result, 0);
    } catch {}
    return result;
  };

  // 3. Trap Response.prototype.json for SPA fetch("/youtubei/v1/player") calls
  if (typeof Response !== "undefined" && Response.prototype && Response.prototype.json) {
    const origJson = Response.prototype.json;
    Response.prototype.json = function () {
      return origJson.call(this).then((data) => {
        try {
          if (hasAdKey(data)) prune(data, 0);
        } catch {}
        return data;
      });
    };
  }

  // 4. DOM safety net: skip / fast-forward / mute-and-restore any ad that slips through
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
})();`
