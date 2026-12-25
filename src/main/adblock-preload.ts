declare const document: any
declare const location: any
// Aether Shields scriptlet layer (runs before page scripts via
// session.registerPreloadScript). Scoped strictly to YouTube hosts so other
// sites incur zero JSON.parse/DOM-polling overhead.
const MAIN_WORLD = `(() => {
  if (window.__aetherShields) return;
  const host = (window.location && window.location.hostname) || "";
  if (!/(^|\\.)youtube\\.com$/.test(host) && host !== "youtu.be") return;
  window.__aetherShields = true;
  const AD_KEYS = ["adPlacements","playerAds","adSlots","adBreakHeartbeatParams"];
  const prune = (obj, depth) => {
    if (!obj || typeof obj !== "object" || depth > 8) return obj;
    if (Array.isArray(obj)) { for (const item of obj) prune(item, depth + 1); return obj; }
    for (const key of Object.keys(obj)) {
      if (AD_KEYS.includes(key)) { delete obj[key]; continue; }
      prune(obj[key], depth + 1);
    }
    return obj;
  };
  const origParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    const result = origParse.call(this, text, reviver);
    try {
      if (result && typeof result === "object" &&
          (result.adPlacements || result.playerAds || result.adSlots ||
           (result.playerResponse && result.playerResponse.adPlacements))) {
        prune(result, 0);
      }
    } catch (e) {}
    return result;
  };
  try {
    let stored;
    Object.defineProperty(window, "ytInitialPlayerResponse", {
      configurable: true,
      get() { return stored; },
      set(v) { stored = prune(v, 0); },
    });
  } catch (e) {}
  const tick = () => {
    try {
      const player = document.querySelector(".html5-video-player");
      const video = document.querySelector("video");
      const skip = document.querySelector(
        ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern");
      if (skip) skip.click();
      if (player && player.classList.contains("ad-showing")) {
        player.style.visibility = "hidden";
        if (video) {
          video.muted = true;
          if (isFinite(video.duration) && video.duration > 0) {
            video.currentTime = video.duration;
          }
          video.playbackRate = 16;
        }
      } else if (player) {
        player.style.visibility = "";
      }
      document.querySelectorAll(".ytp-ad-overlay-close-button")
        .forEach((b) => b.click());
    } catch (e) {}
  };
  setInterval(tick, 180);
})();`

try {
  const host = (typeof location !== "undefined" && location.hostname) || ""
  if (/(^|\.)youtube\.com$/.test(host) || host === "youtu.be") {
    const script = document.createElement("script")
    script.textContent = MAIN_WORLD
    ;(document.head || document.documentElement).appendChild(script)
    script.remove()
  }
} catch {
  /* CSP/page not ready; network + cosmetic layers still apply */
}
