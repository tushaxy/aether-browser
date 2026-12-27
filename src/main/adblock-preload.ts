import { ipcRenderer, webFrame } from "electron"
import { YOUTUBE_SHIELD_SCRIPT } from "./youtube-shield"

declare const location: any

try {
  const host = (typeof location !== "undefined" && location.hostname) || ""
  if (/(^|\.)youtube\.com$/.test(host) || host === "youtu.be") {
    const enabled = ipcRenderer.sendSync("aether:youtube-shield-enabled", String(location.href || ""))
    if (enabled) {
      // Execute directly in the main world so Trusted Types CSP on YouTube never blocks it.
      void webFrame.executeJavaScript(YOUTUBE_SHIELD_SCRIPT, true).catch(() => undefined)
    }
  }
} catch {
  /* preload context fallback handled on dom-ready in main.ts */
}
