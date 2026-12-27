import * as fs from "fs"
import * as path from "path"

export type SearchEngine = "duckduckgo" | "google" | "brave" | "bing"
export type Mode = "standard" | "private" | "tor" | "vpn"

export const SEARCH_URLS: Record<SearchEngine, string> = {
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  brave: "https://search.brave.com/search?q=",
  bing: "https://www.bing.com/search?q=",
}

const VALID_MODES = new Set<string>(["standard", "private", "tor", "vpn"])
const VALID_WINDOW_OPS = new Set<string>(["minimize", "maximize", "close"])
const VALID_DOWNLOAD_OPS = new Set<string>(["open", "show", "pause", "resume", "cancel", "remove", "retry"])

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

export const INTERNAL_PAGE_URLS = new Set<string>([
  "aether://newtab",
  "aether://pay",
  "aether://muse",
  "aether://studio",
])

export function isInternalPageUrl(raw: string): boolean {
  return INTERNAL_PAGE_URLS.has(raw.trim().toLowerCase())
}

export function isAllowedNavigationUrl(raw: string): boolean {
  const value = raw.trim()
  if (isInternalPageUrl(value)) return true
  if (value.startsWith("view-source:")) {
    const inner = value.slice("view-source:".length)
    return /^https?:\/\//i.test(inner)
  }
  try {
    const parsed = new URL(value)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

export function isAllowedExternalProtocol(raw: string): boolean {
  return /^(mailto|tel|sms):/i.test(raw.trim())
}

export function getRegistrableSite(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase()
    const parts = host.split(".").filter(Boolean)
    if (parts.length <= 2) return host
    return parts.slice(-2).join(".")
  } catch {
    return ""
  }
}

export function isThirdPartyRequest(requestUrl: string, firstPartyUrl?: string): boolean {
  if (!firstPartyUrl) return false
  const reqSite = getRegistrableSite(requestUrl)
  const docSite = getRegistrableSite(firstPartyUrl)
  if (!reqSite || !docSite) return false
  return reqSite !== docSite
}

export function normalizeInput(input: string, searchEngine: SearchEngine = "duckduckgo"): string {
  const value = input.trim()
  if (!value) return "aether://newtab"
  if (isInternalPageUrl(value)) return value.toLowerCase()
  if (value.startsWith("view-source:") && isAllowedNavigationUrl(value)) return value

  // Only pass through explicit http/https URLs; anything else like javascript:,
  // file:, data:, or plain words goes to safe domain check or search fallback.
  if (/^https?:\/\//i.test(value)) {
    return isAllowedNavigationUrl(value) ? value : SEARCH_URLS[searchEngine] + encodeURIComponent(value)
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^localhost(:\d+)?([/?#].*)?$/i.test(value)) {
    return SEARCH_URLS[searchEngine] + encodeURIComponent(value)
  }
  if (/^[^\s]+\.[^\s]{2,}([/?#].*)?$/.test(value) || value.endsWith(".onion") || /^localhost(:\d+)?([/?#].*)?$/i.test(value)) {
    const prefix = value.includes(".onion") || /^localhost(:\d+)?([/?#].*)?$/i.test(value) ? "http://" : "https://"
    return prefix + value
  }
  return SEARCH_URLS[searchEngine] + encodeURIComponent(value)
}

export function sanitizeDownloadFilename(filename: string): string {
  const normalized = String(filename || "").replace(/\\/g, "/")
  const base = path.posix.basename(normalized).trim()
  let safe = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^\.+$/, "")
  if (!safe) safe = "download"
  if (WINDOWS_RESERVED.test(safe)) safe = `_${safe}`
  return safe.slice(0, 200)
}

export function resolveUniqueDownloadPath(
  dir: string,
  filename: string,
  existsFn: (filePath: string) => boolean = fs.existsSync,
): string {
  const safe = sanitizeDownloadFilename(filename)
  const ext = path.extname(safe)
  const stem = ext ? safe.slice(0, -ext.length) : safe
  let candidate = path.join(dir, safe)
  let counter = 1
  while (existsFn(candidate)) {
    candidate = path.join(dir, `${stem} (${counter})${ext}`)
    counter += 1
  }
  return candidate
}

const KNOWN_ACTIONS = new Set<string>([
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
])

export function isValidIpcAction(action: string, payload: unknown): boolean {
  if (typeof action !== "string" || !KNOWN_ACTIONS.has(action)) return false
  if (payload !== undefined && (typeof payload !== "object" || payload === null || Array.isArray(payload))) {
    return false
  }
  const p = (payload || {}) as Record<string, unknown>
  switch (action) {
    case "new-tab":
      if (p.mode !== undefined && (typeof p.mode !== "string" || !VALID_MODES.has(p.mode))) return false
      if (p.url !== undefined && typeof p.url !== "string") return false
      return true
    case "set-tab-mode":
      return typeof p.mode === "string" && VALID_MODES.has(p.mode)
    case "navigate":
      return typeof p.input === "string"
    case "reorder-tab":
      return typeof p.fromId === "string" && typeof p.toId === "string"
    case "window":
      return typeof p.op === "string" && VALID_WINDOW_OPS.has(p.op)
    case "download-action":
      return typeof p.id === "string" && typeof p.op === "string" && VALID_DOWNLOAD_OPS.has(p.op)
    case "activate-tab":
    case "close-tab":
    case "hibernate-tab":
    case "close-other-tabs":
    case "close-tabs-right":
      return typeof p.tabId === "string"
    default:
      return true
  }
}
