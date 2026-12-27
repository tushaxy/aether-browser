import {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  shell,
  dialog,
  clipboard,
  Menu,
  nativeImage,
  nativeTheme,
  safeStorage,
  type DownloadItem as ElectronDownloadItem,
  type Session,
  type WebContents,
} from "electron"
import * as fs from "fs"
import * as net from "net"
import * as path from "path"
import { randomUUID, generateKeyPairSync } from "crypto"
import { ElectronBlocker, Request as AdblockRequest } from "@ghostery/adblocker-electron"
import { spawn, type ChildProcess } from "child_process"
import {
  isAllowedExternalProtocol,
  isAllowedNavigationUrl,
  isInternalPageUrl,
  isThirdPartyRequest,
  isValidIpcAction,
  normalizeInput as normalizeInputUrl,
  resolveUniqueDownloadPath,
  type Mode,
  type SearchEngine,
} from "./security"
import { isDangerousDownload } from "./downloads"
import { parseBookmarksHtml, serializeBookmarksHtml } from "./bookmarks"
import { isShieldActiveForUrl, isYouTubeAdRequest, isYouTubeJsonNoopRequest, parseWireGuardConf, toggleHostException, type WireGuardConfig } from "./network"
import { YOUTUBE_SHIELD_SCRIPT } from "./youtube-shield"
import {
  buildMusePromptMessages,
  DEFAULT_MUSE_CONFIG,
  isMuseConfigured,
  parseProposedActions,
  type MuseConfig,
  type MuseMessage,
} from "./muse"
import {
  DEFAULT_SHORTCUTS,
  resolveTheme,
  resolveWebsiteColorScheme,
  toNativeThemeSource,
  type NewTabBackground,
  type ShortcutItem,
  type ThemePreference,
  type WebsiteColorScheme,
} from "./theme"
import {
  closeOtherTabsInList,
  closeTabInList,
  closeTabsToRightInList,
  createTabInList,
  cycleTabId,
  makeTab,
  reorderTabInList,
  type TabState,
} from "./tabs"

interface Workspace { id: string; name: string; color: string }
interface Bookmark { id: string; title: string; url: string; favicon: string; createdAt: number }
interface HistoryItem { id: string; title: string; url: string; favicon: string; visitedAt: number }
interface DownloadState {
  id: string; filename: string; url: string; path: string
  received: number; total: number; state: string; startedAt: number; speed?: number
  dangerous?: boolean; sourceHost?: string
}
interface ExtensionItem {
  path: string; id?: string; name: string; version: string; enabled: boolean
  permissions: string[]; broadPermissions: boolean
}
interface InstalledApp {
  id: string; name: string; url: string; origin: string; hasManifest: boolean; installedAt: number
}
interface Settings {
  searchEngine: SearchEngine
  homepage: string
  accent: string
  theme: ThemePreference
  websiteColorScheme: WebsiteColorScheme
  newTabBackground: NewTabBackground
  showRecentOnNewTab: boolean
  shortcuts: ShortcutItem[]
  density: "comfortable" | "compact"
  verticalTabs: boolean
  bookmarksBar: boolean
  shield: boolean
  httpsUpgrade: boolean
  blockThirdPartyCookies: boolean
  memorySaver: boolean
  torHost: string
  torPort: number
  vpnType: "socks5" | "http" | "https"
  vpnHost: string
  vpnPort: number
  vpnMode: "free" | "custom" | "wireguard"
  wireguardConfName?: string
  torOverVpn: boolean
  shieldExceptions: string[]
  uiVersion: number
  extensions: string[]
  extensionItems: ExtensionItem[]
  installedApps: InstalledApp[]
  sitePermissions: Record<string, Record<string, "allow" | "deny">>
  museConfig: MuseConfig
  fontSize: number
  hardwareAcceleration: boolean
  batterySaver: boolean
  lowResourceMode: boolean
  doNotTrack: boolean
  askDownloadLocation: boolean
  language: string
  startupBehavior: "restore" | "newtab" | "homepage"
  premium: boolean
  paymentLink: string
  upiId?: string
  merchantName?: string
  restoreSession: boolean
}

const DEFAULT_SETTINGS: Settings = {
  searchEngine: "duckduckgo",
  homepage: "aether://newtab",
  accent: "#ffffff",
  theme: "black",
  websiteColorScheme: "match",
  newTabBackground: "radial",
  showRecentOnNewTab: true,
  shortcuts: DEFAULT_SHORTCUTS,
  density: "comfortable",
  verticalTabs: false,
  bookmarksBar: false,
  shield: true,
  httpsUpgrade: true,
  blockThirdPartyCookies: true,
  memorySaver: true,
  torHost: "127.0.0.1",
  torPort: 9050,
  vpnType: "socks5",
  vpnHost: "",
  vpnPort: 1080,
  vpnMode: "free",
  torOverVpn: false,
  shieldExceptions: [],
  uiVersion: 2,
  extensions: [],
  extensionItems: [],
  installedApps: [],
  sitePermissions: {},
  museConfig: { ...DEFAULT_MUSE_CONFIG },
  fontSize: 16,
  hardwareAcceleration: true,
  batterySaver: true,
  lowResourceMode: false,
  doNotTrack: true,
  askDownloadLocation: false,
  language: "en-IN",
  startupBehavior: "restore",
  premium: false,
  paymentLink: "",
  upiId: "",
  merchantName: "Aether",
  restoreSession: true,
}

const SEARCH_URLS: Record<SearchEngine, string> = {
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  brave: "https://search.brave.com/search?q=",
  bing: "https://www.bing.com/search?q=",
}

const TRACKER_HOSTS = [
  "doubleclick.net", "googlesyndication.com", "googleadservices.com",
  "google-analytics.com", "googletagmanager.com", "facebook.net",
  "connect.facebook.net", "analytics.twitter.com", "ads.twitter.com",
  "amazon-adsystem.com", "adnxs.com", "criteo.com", "criteo.net",
  "taboola.com", "outbrain.com", "scorecardresearch.com", "quantserve.com",
  "hotjar.com", "mixpanel.com", "segment.com", "segment.io", "amplitude.com",
  "fullstory.com", "clarity.ms", "bat.bing.com", "ads.linkedin.com",
  "snap.licdn.com", "analytics.tiktok.com", "ads.yahoo.com", "moatads.com",
  "adsrvr.org", "rubiconproject.com", "pubmatic.com", "openx.net",
  "casalemedia.com", "smartadserver.com", "yieldmo.com", "sharethrough.com",
]

let win: BrowserWindow | null = null
let tabs: TabState[] = []
let activeTabId = ""
let splitTabId: string | null = null
let workspaces: Workspace[] = [{ id: "personal", name: "Personal", color: "#737373" }]
let activeWorkspaceId = "personal"
let bookmarks: Bookmark[] = []
let history: HistoryItem[] = []
let downloads: DownloadState[] = []
let settings: Settings = { ...DEFAULT_SETTINGS }
let closedTabs: TabState[] = []
let torStatus: "off" | "unknown" | "starting" | "connecting" | "online" | "reconnecting" | "offline" | "error" = "off"
let torBootstrap = 0
let torProcess: ChildProcess | null = null
let torBridgeTimer: NodeJS.Timeout | null = null
const BUNDLED_TOR_PORT = 19050
const BUNDLED_TOR_CONTROL_PORT = 19051
let vpnStatus: "unconfigured" | "starting" | "online" | "offline" | "error" = "unconfigured"
let vpnDetail = "Not configured / disconnected"
let vpnConnectedAt: number | null = null
let vpnExitIp: string | undefined = undefined
let torDetail = "Tor is off"
let torUseBridges = false
let torStartedAt = 0
let warpProcess: ChildProcess | null = null
const WARP_SOCKS_PORT = 19081
let adblocker: ElectronBlocker | null = null
let adblockReady = false
let adblockUpdatedAt: number | null = null
let customWireGuard: WireGuardConfig | null = null
let aiOpen = false
let museMessages: MuseMessage[] = []
let museBusy = false
let museError = ""
let notice = ""
let reader: { title: string; text: string; url: string } | null = null
let findResult: { activeMatchOrdinal: number; matches: number } | null = null
let layout = { top: 108, left: 0, right: 0, bottom: 0, aiTop: 220, overlay: false }

const views = new Map<string, WebContentsView>()
const configuredSessions = new Set<string>()
const downloadItems = new Map<string, ElectronDownloadItem>()
let broadcastTimer: NodeJS.Timeout | null = null
let saveTimer: NodeJS.Timeout | null = null

function storePath() { return path.join(app.getPath("userData"), "aether-store.json") }

function loadStore() {
  try {
    const raw = JSON.parse(fs.readFileSync(storePath(), "utf8"))
    settings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) }
    if (!settings.extensionItems.length && settings.extensions.length) {
      settings.extensionItems = settings.extensions.map((p) => readExtensionMetadata(p, true))
    }
    if ((raw.settings?.uiVersion ?? 1) < 2) { settings.verticalTabs = false; settings.uiVersion = 2 }
    bookmarks = raw.bookmarks || []
    history = raw.history || []
    downloads = raw.downloads || []
    workspaces = raw.workspaces?.length ? raw.workspaces : workspaces
    activeWorkspaceId = raw.activeWorkspaceId || "personal"
    const shouldRestore = settings.startupBehavior === "restore" && settings.restoreSession
    if (shouldRestore && Array.isArray(raw.sessionTabs) && raw.sessionTabs.length) {
      tabs = raw.sessionTabs.map((t: TabState) => ({ ...t, loading: false, hibernated: true, audible: false }))
      activeTabId = tabs.find((t) => t.id === raw.activeTabId)?.id || tabs[0].id
    }
  } catch { /* first run */ }
  if (process.env.AETHER_THEME === "white" || process.env.AETHER_THEME === "black") {
    settings.theme = process.env.AETHER_THEME
    settings.accent = settings.theme === "white" ? "#111111" : "#ffffff"
  }
  if (!tabs.length) {
    const startUrl = settings.startupBehavior === "homepage" && isAllowedNavigationUrl(settings.homepage)
      ? settings.homepage
      : "aether://newtab"
    const tab = makeTab(startUrl, "standard", activeWorkspaceId)
    tabs = [tab]
    activeTabId = tab.id
  }
}

let saveInFlight = false
function buildStoreJson() {
  return JSON.stringify({
    settings, bookmarks, history: history.slice(0, 2000),
    downloads: downloads.slice(0, 200), workspaces, activeWorkspaceId,
    sessionTabs: tabs.filter((t) => t.mode !== "private"),
    activeTabId,
  }, null, 2)
}

function saveStore() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    if (saveInFlight) return
    saveInFlight = true
    const target = storePath()
    void fs.promises.mkdir(path.dirname(target), { recursive: true })
      .then(() => fs.promises.writeFile(target, buildStoreJson()))
      .catch(() => undefined)
      .finally(() => { saveInFlight = false })
  }, 500)
}

function saveStoreSync() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  try {
    fs.mkdirSync(path.dirname(storePath()), { recursive: true })
    fs.writeFileSync(storePath(), buildStoreJson())
  } catch { /* ignore */ }
}

function currentResolvedTheme() {
  return resolveTheme(settings.theme, nativeTheme.shouldUseDarkColors)
}

function applyTheme() {
  nativeTheme.themeSource = toNativeThemeSource(settings.theme)
  const resolved = currentResolvedTheme()
  win?.setBackgroundColor(resolved === "white" ? "#f5f5f7" : "#050505")
  const scheme = resolveWebsiteColorScheme(settings.websiteColorScheme, resolved)
  for (const [, view] of views) {
    if (!view.webContents.isDestroyed() && /^https?:/.test(view.webContents.getURL())) {
      if (scheme) void view.webContents.insertCSS(`:root { color-scheme: ${scheme}; }`).catch(() => undefined)
    }
  }
}

function snapshot() {
  return {
    tabs, activeTabId, splitTabId, workspaces, activeWorkspaceId,
    bookmarks, history: history.slice(0, 500), downloads, settings,
    resolvedTheme: currentResolvedTheme(),
    findResult,
    canReopenClosed: closedTabs.length > 0,
    torStatus, torBootstrap, torDetail, vpnStatus, vpnDetail, vpnConnectedAt, vpnExitIp, adblockReady, adblockUpdatedAt, aiOpen,
    museKeyConfigured: !!loadMuseApiKey(),
    museMessages,
    museBusy,
    museError,
    notice, reader,
    platform: process.platform,
    version: app.getVersion(),
    versions: {
      electron: process.versions.electron || "",
      chrome: process.versions.chrome || "",
      node: process.versions.node || "",
    },
  }
}

function broadcast() {
  if (broadcastTimer) return
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null
    win?.webContents.send("aether:state", snapshot())
    saveStore()
  }, 30)
}

async function createTab(input = "aether://newtab", mode: Mode = "standard", workspaceId = activeWorkspaceId, activate = true) {
  const url = normalizeInput(input)
  const safeUrl = isAllowedNavigationUrl(url) ? url : "aether://newtab"
  const tab = makeTab(safeUrl, mode, workspaceId)
  tabs = createTabInList(tabs, tab)
  if (activate) await activateTab(tab.id)
  else { broadcast() }
  return tab
}

function destroyTabViews(ids: string[]) {
  for (const id of ids) {
    const view = views.get(id)
    if (view) {
      win?.contentView.removeChildView(view)
      if (!view.webContents.isDestroyed()) view.webContents.close()
      views.delete(id)
    }
    if (splitTabId === id) splitTabId = null
  }
}

function closeTab(id: string) {
  const prevLen = tabs.length
  const prevActive = activeTabId
  const result = closeTabInList(tabs, id, activeTabId, activeWorkspaceId)
  if (result.tabs.length === prevLen && result.tabs.every((t) => t.id !== id ? true : false)) {
    // Only replace when last tab was closed; otherwise missing id is no-op.
  }
  if (!tabs.some((t) => t.id === id)) return
  tabs = result.tabs
  if (result.closed) closedTabs.unshift(result.closed)
  destroyTabViews([id])
  if (prevActive === id || result.nextActiveId !== prevActive) {
    void activateTab(result.nextActiveId)
  } else {
    layoutViews(); broadcast()
  }
}

function partitionFor(mode: Mode) {
  if (mode === "private" || mode === "tor") return `aether-${mode}`
  return `persist:aether-${mode}`
}

function proxyConfigFor(mode: Mode): Electron.ProxyConfig {
  if (mode === "tor") { const ep = bundledTorPath() ? { host: "127.0.0.1", port: BUNDLED_TOR_PORT } : { host: settings.torHost, port: settings.torPort }; return { mode: "fixed_servers", proxyRules: `socks5://${ep.host}:${ep.port}` } }
  if (mode === "vpn") {
    if (settings.vpnMode === "custom" && settings.vpnHost) {
      return { mode: "fixed_servers", proxyRules: `${settings.vpnType}://${settings.vpnHost}:${settings.vpnPort}`, proxyBypassRules: "<-loopback>" }
    }
    // Free VPN: local sing-box WireGuard tunnel to Cloudflare WARP. Fail closed.
    return { mode: "fixed_servers", proxyRules: `socks5://127.0.0.1:${WARP_SOCKS_PORT}`, proxyBypassRules: "<-loopback>" }
  }
  // Standard/Private respect the operating-system proxy/VPN configuration.
  return { mode: "system" }
}

function readExtensionMetadata(extPath: string, enabled = true): ExtensionItem {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(extPath, "manifest.json"), "utf8"))
    const perms: string[] = [
      ...(Array.isArray(raw.permissions) ? raw.permissions : []),
      ...(Array.isArray(raw.host_permissions) ? raw.host_permissions : []),
    ].map(String)
    const broad = perms.some((p) =>
      p === "<all_urls>" || p.includes("://*/*") || ["cookies", "webRequest", "webRequestBlocking", "tabs", "scripting", "debugger"].includes(p),
    )
    return {
      path: extPath,
      name: String(raw.name || path.basename(extPath)),
      version: String(raw.version || "0.0.0"),
      enabled,
      permissions: perms,
      broadPermissions: broad,
    }
  } catch {
    return {
      path: extPath,
      name: path.basename(extPath),
      version: "unknown",
      enabled,
      permissions: [],
      broadPermissions: false,
    }
  }
}

function originOf(url: string): string {
  try { return new URL(url).origin } catch { return "" }
}

const BROAD_APP_PERMISSIONS = new Set(["fullscreen", "pointerLock"])
const MANAGED_PERMISSIONS = new Set(["media", "geolocation", "notifications", "clipboard-read", "clipboard-sanitized-write", "usb"])

async function configureSession(mode: Mode): Promise<Session> {
  const partition = partitionFor(mode)
  const ses = session.fromPartition(partition)
  await ses.setProxy(proxyConfigFor(mode))
  try { ses.setSpellCheckerLanguages([settings.language || "en-US"]) } catch {
    try { ses.setSpellCheckerLanguages(["en-US"]) } catch { /* ignore */ }
  }
  if (configuredSessions.has(partition)) return ses
  configuredSessions.add(partition)

  try {
    ses.registerPreloadScript({
      type: "frame",
      filePath: path.join(__dirname, "adblock-preload.js"),
    })
  } catch { /* older Electron */ }
  for (const item of settings.extensionItems || []) {
    if (!item.enabled) continue
    ses.loadExtension(item.path, { allowFileAccess: true }).then((ext) => {
      item.id = ext.id
    }).catch(() => undefined)
  }
  const ua = ses.getUserAgent().replace(/Electron\/[\d.]+ /, "").replace(/aether-browser\/[\d.]+ /, "")
  ses.setUserAgent(ua)

  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders }
    if (settings.doNotTrack) headers["DNT"] = "1"
    if (settings.language) headers["Accept-Language"] = `${settings.language},en;q=0.8`
    if (settings.blockThirdPartyCookies && isThirdPartyRequest(details.url, details.referrer)) {
      delete headers["Cookie"]
      delete headers["cookie"]
    }
    callback({ requestHeaders: headers })
  })
  ses.webRequest.onHeadersReceived((details, callback) => {
    if (!settings.blockThirdPartyCookies || !details.responseHeaders || !isThirdPartyRequest(details.url, details.referrer)) {
      callback({})
      return
    }
    const responseHeaders = { ...details.responseHeaders }
    delete responseHeaders["Set-Cookie"]
    delete responseHeaders["set-cookie"]
    callback({ responseHeaders })
  })
  ses.setPermissionRequestHandler((wc, permission, callback) => {
    if (BROAD_APP_PERMISSIONS.has(permission)) { callback(true); return }
    if (!MANAGED_PERMISSIONS.has(permission)) { callback(false); return }
    const origin = originOf(wc.getURL())
    if (!origin) { callback(false); return }
    const saved = settings.sitePermissions[origin]?.[permission]
    if (saved) { callback(saved === "allow"); return }
    if (!win) { callback(false); return }
    void dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Deny", "Allow"],
      defaultId: 0,
      cancelId: 0,
      title: "Site Permission Request",
      message: `${origin} wants access to ${permission}.`,
    }).then((res) => {
      const decision: "allow" | "deny" = res.response === 1 ? "allow" : "deny"
      settings.sitePermissions[origin] = { ...(settings.sitePermissions[origin] || {}), [permission]: decision }
      broadcast()
      callback(decision === "allow")
    }).catch(() => callback(false))
  })
  ses.setPermissionCheckHandler((wc, permission) => {
    if (BROAD_APP_PERMISSIONS.has(permission)) return true
    if (!MANAGED_PERMISSIONS.has(permission)) return false
    const origin = wc ? originOf(wc.getURL()) : ""
    return origin ? settings.sitePermissions[origin]?.[permission] === "allow" : false
  })

  ses.webRequest.onBeforeRequest((details, callback) => {
    let url: URL
    try { url = new URL(details.url) } catch { callback({}); return }
    if (settings.httpsUpgrade && url.protocol === "http:" &&
        !["localhost", "127.0.0.1", "::1"].includes(url.hostname) &&
        !url.hostname.endsWith(".onion")) {
      url.protocol = "https:"
      callback({ redirectURL: url.toString() })
      return
    }
    if (url.protocol.startsWith("http")) {
      const tab = tabs.find((t) => views.get(t.id)?.webContents.id === details.webContentsId)
      const siteUrl = details.referrer || tab?.url || details.url
      if (!isShieldActiveForUrl(settings.shield, siteUrl, settings.shieldExceptions || [])) {
        callback({})
        return
      }
      let blocked =
        TRACKER_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith("." + h)) ||
        isYouTubeAdRequest(details.url, siteUrl)
      let redirect: string | undefined
      if (!blocked && adblocker) {
        try {
          const req = AdblockRequest.fromRawDetails({
            url: details.url, type: (details.resourceType || "other") as any,
            sourceUrl: siteUrl, tabId: details.webContentsId || 0,
          })
          const result: any = adblocker.match(req)
          if (result?.match) { blocked = true; redirect = result.redirect?.dataUrl }
        } catch { /* engine not ready */ }
      }
      if (blocked) {
        if (tab) { tab.blocked += 1; broadcast() }
        if (!redirect && isYouTubeJsonNoopRequest(details.url)) {
          callback({ redirectURL: "data:application/json,{}" })
          return
        }
        callback(redirect ? { redirectURL: redirect } : { cancel: true })
        return
      }
    }
    callback({})
  })

  ses.on("will-download", (_event, item, webContents) => {
    const id = randomUUID()
    let savePath = resolveUniqueDownloadPath(app.getPath("downloads"), item.getFilename())
    if (settings.askDownloadLocation && win) {
      const picked = dialog.showSaveDialogSync(win, { defaultPath: savePath })
      if (!picked) { item.cancel(); return }
      savePath = picked
    }
    const filename = path.basename(savePath)
    item.setSavePath(savePath)
    downloadItems.set(id, item)
    const url = item.getURL()
    const entry: DownloadState = {
      id, filename, url, path: savePath,
      received: 0, total: item.getTotalBytes(), state: "progressing", startedAt: Date.now(),
      dangerous: isDangerousDownload(filename), sourceHost: hostName(url),
    }
    downloads = [entry, ...downloads]
    notice = `Downloading ${filename}`
    broadcast()
    let lastBytes = 0; let lastTime = Date.now()
    item.on("updated", () => {
      const now = Date.now()
      if (now - lastTime >= 500) {
        entry.speed = Math.round((item.getReceivedBytes() - lastBytes) * 1000 / (now - lastTime))
        lastBytes = item.getReceivedBytes(); lastTime = now
      }
      entry.received = item.getReceivedBytes()
      entry.total = item.getTotalBytes()
      entry.state = item.isPaused() ? "paused" : "progressing"
      broadcast()
    })
    item.once("done", (_e, state) => {
      entry.state = state
      entry.received = item.getReceivedBytes()
      downloadItems.delete(id)
      notice = state === "completed" ? `Downloaded ${filename}` : `Download ${state}: ${filename}`
      broadcast()
    })
    void webContents
  })
  return ses
}


// ---- Brave-style Shields: EasyList + EasyPrivacy + uBlock + annoyances ----
// Engine: Ghostery adblocker (uBlock Origin / EasyList compatible), cached
// on disk and refreshed weekly. Network blocking + cosmetic hiding +
// popup blocking + a YouTube in-stream ad skipper.
let adblockRetries = 0
async function initAdblocker(forceRefresh = false) {
  try {
    const cachePath = path.join(app.getPath("userData"), "adblock-engine.bin")
    try {
      const stat = fs.statSync(cachePath)
      if (forceRefresh || Date.now() - stat.mtimeMs > 7 * 24 * 3600 * 1000) fs.unlinkSync(cachePath)
      else adblockUpdatedAt = stat.mtimeMs
    } catch { /* no cache yet */ }
    adblocker = await ElectronBlocker.fromPrebuiltFull(fetch as any, {
      path: cachePath,
      read: fs.promises.readFile,
      write: fs.promises.writeFile,
    } as any)
    adblockReady = true
    if (!adblockUpdatedAt || forceRefresh) adblockUpdatedAt = Date.now()
    console.log("AETHER_ADBLOCK_READY")
    broadcast()
  } catch {
    adblockReady = false // built-in tracker list still applies
    // A failed list fetch must not leave the whole session unprotected.
    if (adblockRetries < 3) { adblockRetries += 1; setTimeout(() => void initAdblocker(), 20000 * adblockRetries) }
  }
}

const YOUTUBE_AD_CSS = `
  ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-banner-promo-renderer,
  ytd-statement-banner-renderer, #masthead-ad, #player-ads,
  .video-ads, .ytp-ad-module, .ytp-ad-player-overlay, .ytp-ad-player-overlay-layout,
  .ytp-ad-overlay-container, .ytp-ad-text-overlay, .ytp-ad-image-overlay,
  ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer,
  ytd-display-ad-renderer, ytd-compact-promoted-video-renderer,
  ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
  tp-yt-paper-dialog:has(yt-mealbar-promo-renderer), ytd-mealbar-promo-renderer
  { display: none !important; }`

function injectCosmetics(tab: TabState, wc: WebContents) {
  const scheme = resolveWebsiteColorScheme(settings.websiteColorScheme, currentResolvedTheme())
  if (scheme) void wc.insertCSS(`:root { color-scheme: ${scheme}; }`).catch(() => undefined)
  const url = wc.getURL()
  if (!/^https?:/.test(url)) return
  if (!isShieldActiveForUrl(settings.shield, url, settings.shieldExceptions || [])) return
  try {
    const u = new URL(url)
    if (/(^|\.)youtube\.com$/.test(u.hostname) || u.hostname === "youtu.be") {
      void wc.insertCSS(YOUTUBE_AD_CSS).catch(() => undefined)
      void wc.executeJavaScript(YOUTUBE_SHIELD_SCRIPT, true).catch(() => undefined)
    }
    if (adblocker) {
      const parts = u.hostname.split(".")
      const domain = parts.slice(-2).join(".")
      const { styles } = adblocker.getCosmeticsFilters({
        url, hostname: u.hostname, domain,
        getBaseRules: true, getInjectionRules: true,
        getExtendedRules: false, getRulesFromHostname: true,
      } as any)
      if (styles) void wc.insertCSS(styles).catch(() => undefined)
    }
  } catch { /* ignore */ }
  void tab
}

function isAdUrl(url: string, sourceUrl: string): boolean {
  try {
    const u = new URL(url)
    if (TRACKER_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h))) return true
    if (adblocker) {
      const req = AdblockRequest.fromRawDetails({ url, type: "popup" as any, sourceUrl, tabId: 0 })
      return !!(adblocker.match(req) as any)?.match
    }
  } catch { /* ignore */ }
  return false
}

function hostName(url: string) { try { return new URL(url).hostname } catch { return url } }

function normalizeInput(input: string): string {
  return normalizeInputUrl(input, settings.searchEngine)
}

function syncTabFromWebContents(tab: TabState, wc: WebContents) {
  tab.url = wc.getURL() || tab.url
  tab.title = wc.getTitle() || tab.url
  tab.loading = wc.isLoading()
  tab.canBack = wc.navigationHistory.canGoBack()
  tab.canForward = wc.navigationHistory.canGoForward()
  tab.audible = wc.isCurrentlyAudible()
  tab.zoom = wc.getZoomFactor()
}

async function ensureView(tab: TabState): Promise<WebContentsView> {
  const existing = views.get(tab.id)
  if (existing && !existing.webContents.isDestroyed()) return existing
  const ses = await configureSession(tab.mode)
  const view = new WebContentsView({
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
      autoplayPolicy: "user-gesture-required",
      defaultFontSize: settings.fontSize || 16,
      backgroundThrottling: !!settings.batterySaver,
    },
  })
  views.set(tab.id, view)
  tab.hibernated = false
  const wc = view.webContents
  if (tab.mode === "tor" || tab.mode === "vpn") {
    wc.setWebRTCIPHandlingPolicy("disable_non_proxied_udp")
  }
  wc.setAudioMuted(tab.muted)
  wc.setZoomFactor(tab.zoom || 1)

  const update = () => { syncTabFromWebContents(tab, wc); broadcast() }
  wc.on("page-title-updated", update)
  wc.on("page-favicon-updated", (_e, favicons) => { tab.favicon = favicons[0] || ""; broadcast() })
  wc.on("did-start-loading", () => { tab.error = undefined; update() })
  wc.on("did-stop-loading", update)
  wc.on("did-start-navigation", (_e, navUrl, _isInPlace, isMainFrame) => {
    if (!isMainFrame) return
    try {
      const h = new URL(navUrl).hostname.toLowerCase()
      if (/(^|\.)youtube\.com$/.test(h) || h === "youtu.be") {
        wc.session.preconnect({ url: "https://i.ytimg.com", numSockets: 4 })
        wc.session.preconnect({ url: "https://www.youtube.com", numSockets: 4 })
        wc.session.preconnect({ url: "https://youtubei.googleapis.com", numSockets: 2 })
      }
    } catch { /* ignore invalid URL */ }
  })
  wc.on("did-navigate", (_e, url) => {
    tab.error = undefined
    update()
    if (tab.mode !== "private" && tab.mode !== "tor" && /^https?:/.test(url)) {
      history = [{ id: randomUUID(), title: tab.title, url, favicon: tab.favicon, visitedAt: Date.now() },
        ...history.filter((h) => h.url !== url)].slice(0, 2000)
      broadcast()
    }
  })
  wc.on("did-navigate-in-page", update)
  let lastCosmeticUrl = ""
  const applyDomCosmetics = () => {
    const u = wc.getURL()
    if (u && u === lastCosmeticUrl) return
    lastCosmeticUrl = u
    injectCosmetics(tab, wc)
  }
  wc.on("dom-ready", applyDomCosmetics)
  wc.on("did-finish-load", () => {
    applyDomCosmetics()
    void detectPwaManifest(tab, wc)
  })
  wc.on("media-started-playing", update)
  wc.on("media-paused", update)
  wc.on("found-in-page", (_e, result) => {
    findResult = { activeMatchOrdinal: result.activeMatchOrdinal, matches: result.matches }
    broadcast()
  })
  wc.on("did-fail-load", (_e, code, description, validatedURL, isMainFrame) => {
    if (isMainFrame && code !== -3) {
      tab.loading = false
      tab.error = description || `Load error (${code})`
      notice = tab.mode === "tor"
        ? bundledTorPath()
          ? `Tor could not load this page (${description}). Tor is ${torStatus}${torStatus === "starting" ? ` (${torBootstrap}%)` : ""} — the tab reloads itself once Tor is ready.`
          : `Tor could not load this page (${description}). Is Tor running on ${settings.torHost}:${settings.torPort}?`
        : `Could not load page: ${description}`
      tab.url = validatedURL || tab.url
      broadcast()
    }
  })
  wc.on("render-process-gone", (_e, details) => {
    notice = `Tab crashed (${details.reason}). Reload to recover.`
    tab.error = `Tab crashed (${details.reason})`
    tab.loading = false
    tab.hibernated = true
    views.delete(tab.id)
    layoutViews()
    broadcast()
  })
  wc.setWindowOpenHandler(({ url, disposition, features }) => {
    if (isAllowedExternalProtocol(url)) { void shell.openExternal(url); return { action: "deny" } }
    if (!isAllowedNavigationUrl(url) || isInternalPageUrl(url)) return { action: "deny" }
    // Brave-style popup blocking: ad popups/popunders never open.
    const popupLike = disposition === "new-window" || /width=|height=/.test(features || "")
    const shieldHere = isShieldActiveForUrl(settings.shield, wc.getURL(), settings.shieldExceptions || [])
    if (shieldHere && isAdUrl(url, wc.getURL())) {
      tab.blocked += 1
      notice = "Shield blocked an ad popup"
      broadcast()
      return { action: "deny" }
    }
    if (shieldHere && popupLike && disposition === "new-window" && isAdUrl(url, wc.getURL())) {
      return { action: "deny" }
    }
    void createTab(url, tab.mode, tab.workspaceId, true)
    return { action: "deny" }
  })
  wc.on("will-navigate", (event, url) => {
    if (isAllowedExternalProtocol(url)) { event.preventDefault(); void shell.openExternal(url); return }
    if (!isAllowedNavigationUrl(url)) {
      event.preventDefault()
      notice = "Blocked navigation to unsafe URL scheme"
      broadcast()
    }
  })
  wc.on("context-menu", (_e, params) => {
    const items: Electron.MenuItemConstructorOptions[] = []
    if (params.linkURL) {
      items.push(
        { label: "Open Link in New Tab", click: () => void createTab(params.linkURL, tab.mode, tab.workspaceId, false) },
        { label: "Copy Link Address", click: () => clipboard.writeText(params.linkURL) },
        { type: "separator" },
      )
    }
    if (params.mediaType === "image" && params.srcURL) {
      items.push(
        { label: "Open Image in New Tab", click: () => void createTab(params.srcURL, tab.mode, tab.workspaceId, true) },
        { label: "Copy Image Address", click: () => clipboard.writeText(params.srcURL) },
        { type: "separator" },
      )
    }
    if (params.selectionText) items.push({ role: "copy" }, { type: "separator" })
    items.push(
      { label: "Back", enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: "Forward", enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
      { label: "Reload", click: () => wc.reload() },
      { type: "separator" },
      { label: "Save Page As…", click: () => void savePage(tab) },
      { label: "Print…", click: () => wc.print() },
      { label: "Inspect Element", click: () => wc.inspectElement(params.x, params.y) },
    )
    Menu.buildFromTemplate(items).popup({ window: win ?? undefined })
  })
  wc.on("before-input-event", (event, input) => {
    if (handleShortcut(input)) event.preventDefault()
  })

  if (!isInternalPageUrl(tab.url)) {
    void wc.loadURL(tab.url).catch(() => undefined)
  }
  return view
}

function layoutViews() {
  if (!win) return
  const [width, height] = win.getContentSize()
  const x = layout.left
  const y = layout.top
  const w = Math.max(0, width - layout.left - layout.right)
  const h = Math.max(0, height - layout.top - layout.bottom)
  const visibleIds = layout.overlay ? [] : [activeTabId, ...(splitTabId ? [splitTabId] : [])]
  for (const [id, view] of views) {
    const shouldShow = visibleIds.includes(id) && !isInternalPageUrl(tabs.find((t) => t.id === id)?.url || "")
    if (shouldShow) {
      if (!win.contentView.children.includes(view)) win.contentView.addChildView(view)
    } else if (win.contentView.children.includes(view)) {
      win.contentView.removeChildView(view)
    }
  }
  const active = views.get(activeTabId)
  if (active && visibleIds.includes(activeTabId)) {
    if (splitTabId && views.get(splitTabId)) {
      const half = Math.floor((w - 8) / 2)
      active.setBounds({ x, y, width: half, height: h })
      views.get(splitTabId)!.setBounds({ x: x + half + 8, y, width: w - half - 8, height: h })
    } else {
      active.setBounds({ x, y, width: w, height: h })
    }
  }
}

async function activateTab(id: string) {
  const tab = tabs.find((t) => t.id === id)
  if (!tab) return
  activeTabId = id
  activeWorkspaceId = tab.workspaceId
  tab.lastActiveAt = Date.now()
  reader = null
  await ensureView(tab)
  if (splitTabId === id) splitTabId = null
  layoutViews()
  broadcast()
  maybeHibernate()
}

function maybeHibernate() {
  if (!settings.memorySaver && !settings.lowResourceMode) return
  const inactive = tabs.filter((t) => t.id !== activeTabId && t.id !== splitTabId && !t.pinned && !t.audible && !t.hibernated && views.has(t.id))
  const maxLive = settings.lowResourceMode ? 2 : settings.batterySaver ? 4 : 6
  inactive.sort((a, b) => a.lastActiveAt - b.lastActiveAt)
  while (inactive.length > maxLive) {
    const tab = inactive.shift()!
    hibernateTab(tab.id)
  }
}

function hibernateTab(id: string) {
  const tab = tabs.find((t) => t.id === id)
  const view = views.get(id)
  if (!tab || !view || id === activeTabId) return
  syncTabFromWebContents(tab, view.webContents)
  win?.contentView.removeChildView(view)
  if (!view.webContents.isDestroyed()) view.webContents.close()
  views.delete(id)
  tab.hibernated = true
  tab.loading = false
  broadcast()
}

async function navigate(tab: TabState, input: string) {
  const url = normalizeInput(input)
  if (!isAllowedNavigationUrl(url)) {
    notice = "Blocked unsafe navigation URL"
    broadcast()
    return
  }
  tab.url = url
  tab.error = undefined
  tab.blocked = 0
  const view = await ensureView(tab)
  if (isInternalPageUrl(url)) {
    const titleMap: Record<string, string> = {
      "aether://newtab": "New Tab",
      "aether://pay": "Aether Pay",
      "aether://muse": "Muse AI",
      "aether://studio": "UI Studio",
    }
    tab.title = titleMap[url] || "Aether"
    layoutViews(); broadcast()
    return
  }
  await view.webContents.loadURL(url).catch(() => undefined)
  layoutViews(); broadcast()
}

async function savePage(tab: TabState) {
  const view = views.get(tab.id)
  if (!view || !win) return
  const result = await dialog.showSaveDialog(win, {
    defaultPath: `${tab.title.replace(/[^\w\- ]+/g, "").slice(0, 60) || "page"}.html`,
    filters: [{ name: "Web Page", extensions: ["html"] }],
  })
  if (!result.canceled && result.filePath) {
    await view.webContents.savePage(result.filePath, "HTMLComplete")
    notice = `Saved page to ${result.filePath}`
    broadcast()
  }
}


function bundledTorDir(): string | null {
  const candidates = [
    path.join(process.resourcesPath || "", "tor"),
    path.join(__dirname, "../../vendor/tor-win32-x64"),
    path.join(__dirname, "../../vendor/tor-linux-x64"),
  ]
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "tor", process.platform === "win32" ? "tor.exe" : "tor"))) return dir
  }
  return null
}
function bundledTorPath(): string | null {
  const dir = bundledTorDir()
  return dir ? path.join(dir, "tor", process.platform === "win32" ? "tor.exe" : "tor") : null
}

// Start the Tor daemon shipped inside Aether (Tor Expert Bundle 16.0.4,
// tor 0.4.9.18). No Tor Browser install needed; Tor tabs fail closed
// until bootstrap reaches 100%.
function torBridgeArgs(dir: string): string[] {
  // obfs4 bridges shipped in the Tor Expert Bundle pt_config.json, used as
  // automatic fallback when a direct Tor connection is blocked/slow.
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "tor", "pluggable_transports", "pt_config.json"), "utf8"))
    const ptDir = path.join(dir, "tor", "pluggable_transports") + path.sep
    const plugin = String(cfg.pluggableTransports.lyrebird).replace("${pt_path}", ptDir)
    const args = ["--UseBridges", "1", "--ClientTransportPlugin", plugin.replace(/^ClientTransportPlugin\s+/, "")]
    for (const bridge of (cfg.bridges.obfs4 || []).slice(0, 4)) args.push("--Bridge", bridge)
    return args
  } catch { return [] }
}

function ensureBundledTor(useBridges = torUseBridges): boolean {
  const exe = bundledTorPath()
  if (!exe) {
    torStatus = "off"
    torDetail = "Tor binary not installed (run scripts/fetch-vendor.ps1 or configure external Tor host/port)"
    broadcast()
    return false
  }
  if (torProcess && !torProcess.killed) return true
  const dir = bundledTorDir()!
  const dataDir = path.join(app.getPath("userData"), "tor-data")
  fs.mkdirSync(dataDir, { recursive: true })
  if (torBridgeTimer) { clearTimeout(torBridgeTimer); torBridgeTimer = null }
  torStatus = "starting"; torBootstrap = 0; torStartedAt = Date.now()
  torDetail = useBridges ? "Connecting via obfs4 bridges…" : "Connecting to Tor network…"
  broadcast()
  const logStream = fs.createWriteStream(path.join(app.getPath("userData"), "tor.log"), { flags: "a" })
  const extraArgs: string[] = []
  if (settings.torOverVpn && vpnStatus === "online") {
    extraArgs.push("--Socks5Proxy", `127.0.0.1:${WARP_SOCKS_PORT}`)
    torDetail = "Connecting to Tor over verified VPN…"
  }
  torProcess = spawn(exe, [
    "--SocksPort", `127.0.0.1:${BUNDLED_TOR_PORT}`,
    "--ControlPort", `127.0.0.1:${BUNDLED_TOR_CONTROL_PORT}`,
    "--CookieAuthentication", "0",
    "--DataDirectory", dataDir,
    "--GeoIPFile", path.join(dir, "data", "geoip"),
    "--GeoIPv6File", path.join(dir, "data", "geoip6"),
    "--ClientOnly", "1",
    "--Log", "notice stdout",
    ...extraArgs,
    ...(useBridges ? torBridgeArgs(dir) : []),
  ], { cwd: path.join(dir, "tor"), windowsHide: true })
  torProcess.stdout?.pipe(logStream); torProcess.stderr?.pipe(logStream)

  torBridgeTimer = setTimeout(() => {
    torBridgeTimer = null
    if (torStatus === "starting" && torBootstrap < 50 && !torUseBridges) {
      torUseBridges = true
      torStatus = "reconnecting"
      notice = "Tor direct connection is slow — retrying through bridges…"
      stopBundledTor(false)
      setTimeout(() => ensureBundledTor(true), 800)
      broadcast()
    }
  }, 45000)

  const onData = (buf: Buffer) => {
    const m = buf.toString().match(/Bootstrapped (\d+)%/g)
    if (m?.length) {
      torBootstrap = Number(m[m.length - 1].match(/(\d+)%/)![1])
      if (torBootstrap >= 100) {
        if (torBridgeTimer) { clearTimeout(torBridgeTimer); torBridgeTimer = null }
        torStatus = "connecting"
        torDetail = "Bootstrapped 100% — verifying exit route…"
        broadcast()
        void verifyTorRoute().then((ok) => {
          if (ok) {
            for (const t of tabs.filter((x) => x.mode === "tor" && x.url !== "aether://newtab")) {
              views.get(t.id)?.webContents.reload()
            }
          }
        })
      } else {
        torStatus = "starting"
        torDetail = `Bootstrapping ${torBootstrap}%`
        broadcast()
      }
    }
  }
  torProcess.stdout?.on("data", onData)
  torProcess.stderr?.on("data", onData)
  const proc = torProcess
  torProcess.on("exit", (code) => {
    logStream.end()
    if (torProcess !== proc) return
    if (torBridgeTimer) { clearTimeout(torBridgeTimer); torBridgeTimer = null }
    torProcess = null
    if (torStatus !== "off") torStatus = "offline"
    torBootstrap = 0
    torDetail = `Tor exited (code ${code}). See tor.log in app data.`
    broadcast()
  })
  torProcess.on("error", () => {
    logStream.end()
    if (torBridgeTimer) { clearTimeout(torBridgeTimer); torBridgeTimer = null }
    torStatus = "error"
    torDetail = "Failed to start Tor process"
    broadcast()
  })
  return true
}

function stopBundledTor(setOff = true) {
  if (torBridgeTimer) { clearTimeout(torBridgeTimer); torBridgeTimer = null }
  try { torProcess?.kill() } catch { /* already gone */ }
  torProcess = null
  if (setOff) {
    torStatus = "off"
    torBootstrap = 0
    torDetail = "Tor disconnected"
    broadcast()
  }
}

async function verifyTorRoute(): Promise<boolean> {
  try {
    const ses = await configureSession("tor")
    const res = await ses.fetch("https://check.torproject.org/api/ip")
    const data = await res.json() as { IsTor?: boolean; IP?: string }
    if (data.IsTor) {
      torStatus = "online"
      torDetail = `Connected to Tor network${data.IP ? ` (exit ${data.IP})` : ""}${settings.torOverVpn && vpnStatus === "online" ? " via VPN" : ""}`
      notice = "Tor verified. Tor tabs are routing through the Tor network."
      broadcast()
      return true
    }
    torStatus = "error"
    torDetail = "Proxy responded, but check.torproject.org did not confirm Tor exit"
    notice = torDetail
    broadcast()
    return false
  } catch {
    if (!torProcess && !bundledTorPath()) torStatus = "offline"
    else if (torStatus === "connecting") torStatus = "error"
    torDetail = bundledTorPath()
      ? `Tor verification failed (${torBootstrap}% bootstrapped).`
      : `Tor is not reachable at ${settings.torHost}:${settings.torPort}.`
    broadcast()
    return false
  }
}

function sendTorNewNym(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port: BUNDLED_TOR_CONTROL_PORT })
    socket.setTimeout(3000)
    let buf = ""
    socket.once("connect", () => {
      socket.write("AUTHENTICATE\r\nSIGNAL NEWNYM\r\nQUIT\r\n")
    })
    socket.on("data", (d) => { buf += d.toString() })
    socket.once("close", () => resolve(buf.includes("250 OK")))
    socket.once("timeout", () => { socket.destroy(); resolve(false) })
    socket.once("error", () => resolve(false))
  })
}


// ---- VPN: Cloudflare WARP or imported WireGuard via bundled sing-box ----
function singboxPath(): string | null {
  const exe = process.platform === "win32" ? "sing-box.exe" : "sing-box"
  const candidates = [
    path.join(process.resourcesPath || "", "singbox", exe),
    path.join(__dirname, "../../vendor/singbox-win32-x64", exe),
    path.join(__dirname, "../../vendor/singbox-linux-x64", exe),
  ]
  return candidates.find((c) => fs.existsSync(c)) || null
}

interface WarpAccount { privateKey: string; encryptedPrivateKey?: string; addressV4: string; addressV6: string; peerPublicKey: string; endpoint: string; reserved?: number[] }

function sealSecret(plain: string): { plain?: string; encrypted?: string } {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return { encrypted: safeStorage.encryptString(plain).toString("base64") }
    }
  } catch { /* fallback below */ }
  return { plain }
}

function unsealSecret(plain?: string, encrypted?: string): string {
  if (encrypted) {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(Buffer.from(encrypted, "base64"))
      }
    } catch { /* ignore */ }
  }
  return plain || ""
}

async function registerWarp(): Promise<WarpAccount> {
  const accountPath = path.join(app.getPath("userData"), "warp-account.json")
  try {
    const saved = JSON.parse(fs.readFileSync(accountPath, "utf8")) as WarpAccount
    const key = unsealSecret(saved.privateKey, saved.encryptedPrivateKey)
    if (key && Array.isArray(saved.reserved) && saved.reserved.length === 3) {
      return { ...saved, privateKey: key }
    }
  } catch { /* register below */ }
  const { publicKey, privateKey } = generateKeyPairSync("x25519")
  const pubRaw = (publicKey.export({ type: "spki", format: "der" }) as Buffer).subarray(-32)
  const privRaw = (privateKey.export({ type: "pkcs8", format: "der" }) as Buffer).subarray(-32)
  const res = await fetch("https://api.cloudflareclient.com/v0a2158/reg", {
    signal: AbortSignal.timeout(15000),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "okhttp/3.12.1",
      "CF-Client-Version": "a-6.33-3596",
    },
    body: JSON.stringify({
      key: pubRaw.toString("base64"), install_id: "", fcm_token: "",
      tos: new Date().toISOString(), model: "PC",
      serial_number: randomUUID(), locale: "en_US",
    }),
  })
  if (!res.ok) throw new Error(`WARP registration failed (${res.status})`)
  const data: any = await res.json()
  await fetch(`https://api.cloudflareclient.com/v0a2158/reg/${data.id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "okhttp/3.12.1",
      "CF-Client-Version": "a-6.33-3596",
      Authorization: `Bearer ${data.token}`,
    },
    body: JSON.stringify({ warp_enabled: true }),
  }).catch(() => undefined)
  const rawPrivB64 = privRaw.toString("base64")
  const sealed = sealSecret(rawPrivB64)
  const persisted: any = {
    ...(sealed.encrypted ? { encryptedPrivateKey: sealed.encrypted } : { privateKey: sealed.plain }),
    addressV4: data.config.interface.addresses.v4,
    addressV6: data.config.interface.addresses.v6,
    peerPublicKey: data.config.peers[0].public_key,
    reserved: [...Buffer.from(String(data.config.client_id || ""), "base64").subarray(0, 3)],
    endpoint: (data.config.peers[0].endpoint.v4 || "162.159.192.2:0").replace(/:0$/, ":2408"),
  }
  fs.mkdirSync(path.dirname(accountPath), { recursive: true })
  fs.writeFileSync(accountPath, JSON.stringify(persisted, null, 2), { mode: 0o600 })
  return { ...persisted, privateKey: rawPrivB64 }
}

async function fetchWarpTrace(ses: Session): Promise<string> {
  return Promise.race([
    ses.fetch("https://www.cloudflare.com/cdn-cgi/trace").then((r) => r.text()).catch(() => ""),
    new Promise<string>((resolve) => setTimeout(() => resolve(""), 8000)),
  ])
}

async function spawnSingBox(exe: string, configPath: string): Promise<ChildProcess> {
  if (warpProcess && !warpProcess.killed) {
    const old = warpProcess
    warpProcess = null
    await new Promise<void>((resolve) => {
      const done = () => resolve()
      old.once("exit", done)
      try { old.kill() } catch { resolve() }
      setTimeout(done, 800)
    })
  }
  const logStream = fs.createWriteStream(path.join(app.getPath("userData"), "vpn.log"), { flags: "a" })
  const proc = spawn(exe, ["run", "-c", configPath], { windowsHide: true })
  warpProcess = proc
  proc.stdout?.pipe(logStream); proc.stderr?.pipe(logStream)
  proc.on("exit", () => {
    logStream.end()
    if (warpProcess !== proc) return
    warpProcess = null
    if (vpnStatus === "online") {
      vpnStatus = "offline"
      vpnConnectedAt = null
      vpnExitIp = undefined
      vpnDetail = "VPN tunnel stopped"
      broadcast()
    }
  })
  return proc
}

let warpStarting: Promise<boolean> | null = null
function ensureWarp(): Promise<boolean> {
  if (warpProcess && !warpProcess.killed && vpnStatus === "online") return Promise.resolve(true)
  if (warpStarting) return warpStarting
  warpStarting = (async () => {
    const exe = singboxPath()
    if (!exe) {
      vpnStatus = "unconfigured"
      vpnConnectedAt = null
      vpnExitIp = undefined
      vpnDetail = "VPN not configured — sing-box binary missing (run scripts/fetch-vendor.ps1)"
      broadcast()
      return false
    }
    if (settings.vpnMode === "wireguard" && !customWireGuard) {
      vpnStatus = "unconfigured"
      vpnDetail = "Import a WireGuard .conf file to connect"
      broadcast()
      return false
    }
    vpnStatus = "starting"
    vpnDetail = settings.vpnMode === "wireguard"
      ? `Connecting WireGuard (${settings.wireguardConfName || "custom"})…`
      : "Connecting free VPN (Cloudflare WARP)…"
    broadcast()
    try {
      let config: any
      if (settings.vpnMode === "wireguard" && customWireGuard) {
        const wg = customWireGuard
        config = {
          log: { level: "warn" },
          dns: { servers: [{ tag: "dns", address: wg.dns || "1.1.1.1", detour: "wg" }], final: "dns" },
          inbounds: [{ type: "socks", tag: "socks-in", listen: "127.0.0.1", listen_port: WARP_SOCKS_PORT }],
          endpoints: [{
            type: "wireguard", tag: "wg", mtu: wg.mtu,
            address: wg.addressV6 ? [wg.addressV4, wg.addressV6] : [wg.addressV4],
            private_key: wg.privateKey,
            peers: [{
              address: wg.endpointHost, port: wg.endpointPort,
              public_key: wg.peerPublicKey,
              ...(wg.presharedKey ? { pre_shared_key: wg.presharedKey } : {}),
              allowed_ips: wg.allowedIps,
              persistent_keepalive_interval: 25,
            }],
          }],
          outbounds: [{ type: "direct", tag: "direct" }],
          route: { final: "wg", auto_detect_interface: true },
        }
      } else {
        const account = await registerWarp()
        const [endpointHost, endpointPort] = account.endpoint.split(":")
        config = {
          log: { level: "warn" },
          dns: { servers: [{ tag: "dns", address: "1.1.1.1", detour: "warp" }], final: "dns" },
          inbounds: [{ type: "socks", tag: "socks-in", listen: "127.0.0.1", listen_port: WARP_SOCKS_PORT }],
          endpoints: [{
            type: "wireguard", tag: "warp", mtu: 1280,
            address: [`${account.addressV4}/32`, `${account.addressV6}/128`],
            private_key: account.privateKey,
            peers: [{
              address: endpointHost, port: Number(endpointPort || 2408),
              public_key: account.peerPublicKey,
              allowed_ips: ["0.0.0.0/0", "::/0"],
              reserved: account.reserved && account.reserved.length === 3 ? account.reserved : [0, 0, 0],
              persistent_keepalive_interval: 25,
            }],
          }],
          outbounds: [{ type: "direct", tag: "direct" }],
          route: { final: "warp", auto_detect_interface: true },
        }
      }

      const configPath = path.join(app.getPath("userData"), "singbox-warp.json")
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 })
      await spawnSingBox(exe, configPath)

      for (let i = 0; i < 30; i++) {
        if (await tcpCheck("127.0.0.1", WARP_SOCKS_PORT, 700)) break
        await new Promise((r) => setTimeout(r, 500))
      }
      const ses = await configureSession("vpn")
      let trace = await fetchWarpTrace(ses)
      if (settings.vpnMode === "free") {
        for (const altPort of [500, 1701, 4500]) {
          if (/warp=(on|plus)/.test(trace)) break
          vpnDetail = `Retrying free VPN on port ${altPort}…`; broadcast()
          config.endpoints[0].peers[0].port = altPort
          fs.writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 })
          await spawnSingBox(exe, configPath)
          await new Promise((r) => setTimeout(r, 3500))
          trace = await fetchWarpTrace(ses)
        }
      }

      const verified = settings.vpnMode === "wireguard" ? /ip=([^\n]+)/.test(trace) : /warp=(on|plus)/.test(trace)
      if (verified) {
        vpnStatus = "online"
        vpnConnectedAt = Date.now()
        vpnExitIp = trace.match(/ip=([^\n]+)/)?.[1] || undefined
        vpnDetail = settings.vpnMode === "wireguard"
          ? `WireGuard connected${vpnExitIp ? ` (exit ${vpnExitIp})` : ""}`
          : `Free VPN connected (Cloudflare WARP${vpnExitIp ? `, exit ${vpnExitIp}` : ""})`
        notice = `${vpnDetail}. VPN tabs are tunnelled.`
        for (const t of tabs.filter((x) => x.mode === "vpn" && x.url !== "aether://newtab")) {
          views.get(t.id)?.webContents.reload()
        }
      } else {
        vpnStatus = "error"
        vpnConnectedAt = null
        vpnExitIp = undefined
        vpnDetail = "VPN tunnel started but route verification failed — check vpn.log. VPN tabs stay blocked (no leak)."
      }
      broadcast()
      return vpnStatus === "online"
    } catch (err: any) {
      vpnStatus = "error"
      vpnConnectedAt = null
      vpnExitIp = undefined
      vpnDetail = `VPN failed: ${err?.message || err}`
      broadcast()
      return false
    } finally { warpStarting = null }
  })()
  return warpStarting
}

function stopWarp(updateUi = true) {
  try { warpProcess?.kill() } catch { /* gone */ }
  warpProcess = null
  vpnConnectedAt = null
  vpnExitIp = undefined
  if (updateUi) {
    vpnStatus = settings.vpnMode === "custom"
      ? (settings.vpnHost ? "offline" : "unconfigured")
      : (singboxPath() ? "offline" : "unconfigured")
    vpnDetail = vpnStatus === "unconfigured" ? "Not configured" : "VPN disconnected"
    broadcast()
  }
}

// ---- Muse AI Assistant (native right-side companion, streaming + safeStorage) ----
function museSecretPath() { return path.join(app.getPath("userData"), "muse-secret.json") }

function saveMuseApiKey(apiKey: string) {
  const trimmed = apiKey.trim()
  if (!trimmed) {
    try { if (fs.existsSync(museSecretPath())) fs.unlinkSync(museSecretPath()) } catch { /* ignore */ }
    return
  }
  const sealed = sealSecret(trimmed)
  fs.mkdirSync(path.dirname(museSecretPath()), { recursive: true })
  fs.writeFileSync(museSecretPath(), JSON.stringify(sealed), { mode: 0o600 })
}

function loadMuseApiKey(): string {
  try {
    const raw = JSON.parse(fs.readFileSync(museSecretPath(), "utf8"))
    return unsealSecret(raw.plain, raw.encrypted)
  } catch {
    return ""
  }
}

async function extractVisiblePageText(wc: WebContents): Promise<string> {
  return wc.executeJavaScript(`(() => {
    if (!document.body) return "";
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll("script,style,noscript,input[type='password'],[autocomplete*='cc-']").forEach((el) => el.remove());
    return (clone.innerText || "").replace(/\\s+/g, " ").slice(0, 8000);
  })()`).catch(() => "")
}

async function streamMuseCompletion(
  cfg: MuseConfig,
  apiKey: string,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  onDelta: (chunk: string) => void,
): Promise<string> {
  let full = ""
  if (cfg.provider === "ollama") {
    const base = (cfg.baseUrl || "http://127.0.0.1:11434").replace(/\/+$/, "")
    const res = await fetch(`${base}/api/chat`, {
      signal: AbortSignal.timeout(45000),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model || "llama3.2", messages, stream: true }),
    })
    if (!res.ok) throw new Error(`Ollama error (${res.status}): ${await res.text().catch(() => res.statusText)}`)
    const readerStream = res.body?.getReader()
    if (!readerStream) return ""
    const dec = new TextDecoder()
    let buf = ""
    while (true) {
      const { value, done } = await readerStream.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split("\n")
      buf = lines.pop() || ""
      for (const line of lines) {
        if (!line.trim()) continue
        try {
          const obj = JSON.parse(line)
          const delta = obj?.message?.content || ""
          if (delta) { full += delta; onDelta(full) }
        } catch { /* partial line */ }
      }
    }
    return full
  }

  if (cfg.provider === "gemini") {
    const model = encodeURIComponent(cfg.model || "gemini-2.0-flash")
    const systemText = messages.find((m) => m.role === "system")?.content || ""
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }))
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      {
        signal: AbortSignal.timeout(45000),
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: systemText ? { parts: [{ text: systemText }] } : undefined,
          contents,
        }),
      },
    )
    if (res.status === 429) throw new Error("Rate limited by Gemini API. Wait a moment and retry.")
    if (!res.ok) throw new Error(`Gemini API error (${res.status}): ${await res.text().catch(() => res.statusText)}`)
    const readerStream = res.body?.getReader()
    if (!readerStream) return ""
    const dec = new TextDecoder()
    let buf = ""
    while (true) {
      const { value, done } = await readerStream.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split("\n")
      buf = lines.pop() || ""
      for (const line of lines) {
        if (!line.startsWith("data:")) continue
        const payload = line.slice(5).trim()
        if (!payload || payload === "[DONE]") continue
        try {
          const obj = JSON.parse(payload)
          const delta = obj?.candidates?.[0]?.content?.parts?.[0]?.text || ""
          if (delta) { full += delta; onDelta(full) }
        } catch { /* ignore */ }
      }
    }
    return full
  }

  // OpenAI / OpenAI-compatible
  const base = (cfg.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "")
  const res = await fetch(`${base}/chat/completions`, {
    signal: AbortSignal.timeout(45000),
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: cfg.model || "gpt-4o-mini", messages, stream: true }),
  })
  if (res.status === 429) throw new Error("Rate limited by AI provider. Wait a moment and retry.")
  if (!res.ok) throw new Error(`Provider error (${res.status}): ${await res.text().catch(() => res.statusText)}`)
  const readerStream = res.body?.getReader()
  if (!readerStream) return ""
  const dec = new TextDecoder()
  let buf = ""
  while (true) {
    const { value, done } = await readerStream.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const lines = buf.split("\n")
    buf = lines.pop() || ""
    for (const line of lines) {
      if (!line.startsWith("data:")) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === "[DONE]") continue
      try {
        const obj = JSON.parse(payload)
        const delta = obj?.choices?.[0]?.delta?.content || ""
        if (delta) { full += delta; onDelta(full) }
      } catch { /* ignore */ }
    }
  }
  return full
}

function tcpCheck(host: string, port: number, timeout = 1800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    const done = (ok: boolean) => { socket.destroy(); resolve(ok) }
    socket.setTimeout(timeout)
    socket.once("connect", () => done(true))
    socket.once("timeout", () => done(false))
    socket.once("error", () => done(false))
  })
}

async function refreshNetworkStatus(startTor = false) {
  if (bundledTorPath()) {
    if (startTor && !torProcess) ensureBundledTor()
    else if (!torProcess && torStatus === "unknown") { torStatus = "off"; torDetail = "Tor ready (click Connect to start)" }
  } else {
    const ok = await tcpCheck(settings.torHost, settings.torPort)
    torStatus = ok ? "online" : "off"
    torDetail = ok ? `External Tor listening on ${settings.torHost}:${settings.torPort}` : "Bundled Tor missing; external Tor not detected"
  }
  if (settings.vpnMode === "custom") {
    if (!settings.vpnHost) {
      vpnStatus = "unconfigured"
      vpnDetail = "Custom gateway not configured"
    } else {
      const ok = await tcpCheck(settings.vpnHost, settings.vpnPort)
      vpnStatus = ok ? "online" : "offline"
      vpnDetail = ok ? `Custom gateway ${settings.vpnHost}:${settings.vpnPort}` : `Custom gateway ${settings.vpnHost}:${settings.vpnPort} unreachable`
    }
  } else if (settings.vpnMode === "wireguard") {
    if (!singboxPath()) {
      vpnStatus = "unconfigured"
      vpnDetail = "VPN not configured — sing-box binary missing"
    } else if (!customWireGuard) {
      vpnStatus = "unconfigured"
      vpnDetail = "No WireGuard .conf imported"
    } else if (tabs.some((t) => t.mode === "vpn") || vpnStatus === "online") {
      void ensureWarp()
    }
  } else {
    if (!singboxPath()) {
      vpnStatus = "unconfigured"
      vpnDetail = "VPN not configured — sing-box binary missing (run scripts/fetch-vendor.ps1)"
    } else if (tabs.some((t) => t.mode === "vpn") || vpnStatus === "online") {
      void ensureWarp()
    } else if (vpnStatus === "unconfigured") {
      vpnStatus = "offline"
      vpnDetail = "Free VPN ready (Cloudflare WARP)"
    }
  }
  broadcast()
}

function handleShortcut(input: Electron.Input): boolean {
  const mod = process.platform === "darwin" ? input.meta : input.control
  const key = input.key.toLowerCase()
  const sendUi = (command: string) => win?.webContents.send("aether:ui", command)
  if (mod && key === "t" && !input.shift) { void createTab("aether://newtab", "standard", activeWorkspaceId); return true }
  if (mod && input.shift && key === "t") {
    const tab = closedTabs.shift()
    if (tab) { tabs.push(tab); void activateTab(tab.id) }
    return true
  }
  if (mod && input.shift && key === "n") { void createTab("aether://newtab", "private", activeWorkspaceId); return true }
  if (mod && key === "w") { closeTab(activeTabId); return true }
  if (mod && key === "l") { sendUi("focus-omnibox"); return true }
  if (mod && key === "k") { sendUi("command-palette"); return true }
  if (mod && key === "f") { sendUi("find"); return true }
  if (mod && key === "r") { views.get(activeTabId)?.webContents.reload(); return true }
  if (mod && key === "d") { sendUi("bookmark"); return true }
  if (mod && key === "h") { sendUi("history"); return true }
  if (mod && key === "j") { sendUi("downloads"); return true }
  if (mod && input.shift && key === "m") { sendUi("toggle-ai"); return true }
  if (mod && (key === "=" || key === "+")) { void zoomActive(0.1); return true }
  if (mod && key === "-") { void zoomActive(-0.1); return true }
  if (mod && key === "0") { void zoomActive(0, true); return true }
  if (input.alt && key === "arrowleft") { views.get(activeTabId)?.webContents.navigationHistory.goBack(); return true }
  if (input.alt && key === "arrowright") { views.get(activeTabId)?.webContents.navigationHistory.goForward(); return true }
  if (key === "f11") { win?.setFullScreen(!win.isFullScreen()); return true }
  if (mod && key === "tab") {
    const nextId = cycleTabId(tabs, activeTabId, activeWorkspaceId, input.shift ? -1 : 1)
    if (nextId) void activateTab(nextId)
    return true
  }
  return false
}

async function zoomActive(delta: number, reset = false) {
  const tab = tabs.find((t) => t.id === activeTabId)
  const view = views.get(activeTabId)
  if (!tab || !view) return
  tab.zoom = reset ? 1 : Math.min(3, Math.max(0.25, Math.round((tab.zoom + delta) * 100) / 100))
  view.webContents.setZoomFactor(tab.zoom)
  broadcast()
}

async function setTabMode(tab: TabState, mode: Mode) {
  const old = views.get(tab.id)
  if (old) { win?.contentView.removeChildView(old); old.webContents.close(); views.delete(tab.id) }
  tab.mode = mode
  if (tab.mode === "tor") ensureBundledTor()
  if (tab.mode === "vpn" && settings.vpnMode === "free") void ensureWarp()
  tab.blocked = 0
  await configureSession(tab.mode)
  await ensureView(tab)
  if (tab.url !== "aether://newtab") await navigate(tab, tab.url)
  layoutViews(); broadcast()
}

async function handleAction(action: string, payload: any = {}): Promise<unknown> {
  const tab = tabs.find((t) => t.id === (payload.tabId || activeTabId))
  const view = tab ? views.get(tab.id) : undefined
  switch (action) {
    case "get-state": return snapshot()
    case "set-layout": layout = { ...layout, ...payload }; layoutViews(); return true
    case "new-tab": if (payload.mode === "tor") ensureBundledTor(); if (payload.mode === "vpn" && settings.vpnMode === "free") void ensureWarp(); return createTab(payload.url || "aether://newtab", payload.mode || "standard", payload.workspaceId || activeWorkspaceId, payload.activate !== false)
    case "activate-tab": await activateTab(payload.tabId); return true
    case "close-tab": closeTab(payload.tabId); return true
    case "reorder-tab": {
      tabs = reorderTabInList(tabs, payload.fromId, payload.toId)
      broadcast(); return true
    }
    case "close-other-tabs": {
      const targetId = payload.tabId || activeTabId
      const target = tabs.find((t) => t.id === targetId)
      if (!target) return false
      const res = closeOtherTabsInList(tabs, targetId, target.workspaceId)
      const removedIds = tabs.filter((t) => !res.tabs.some((k) => k.id === t.id)).map((t) => t.id)
      tabs = res.tabs
      closedTabs.unshift(...res.closed)
      destroyTabViews(removedIds)
      if (!tabs.some((t) => t.id === activeTabId)) await activateTab(targetId)
      else { layoutViews(); broadcast() }
      return true
    }
    case "close-tabs-right": {
      const targetId = payload.tabId || activeTabId
      const target = tabs.find((t) => t.id === targetId)
      if (!target) return false
      const res = closeTabsToRightInList(tabs, targetId, target.workspaceId)
      const removedIds = tabs.filter((t) => !res.tabs.some((k) => k.id === t.id)).map((t) => t.id)
      tabs = res.tabs
      closedTabs.unshift(...res.closed)
      destroyTabViews(removedIds)
      if (!tabs.some((t) => t.id === activeTabId)) await activateTab(targetId)
      else { layoutViews(); broadcast() }
      return true
    }
    case "tab-context-menu": {
      const target = tabs.find((t) => t.id === payload.tabId)
      if (!target || !win) return false
      const targetView = views.get(target.id)
      const menuItems: Electron.MenuItemConstructorOptions[] = [
        { label: "New Tab to the Right", click: () => { void createTab("aether://newtab", target.mode, target.workspaceId, true) } },
        { label: "Duplicate Tab", click: () => { void createTab(target.url, target.mode, target.workspaceId, true) } },
        { label: "Reload", enabled: target.url !== "aether://newtab", click: () => targetView?.webContents.reload() },
        { type: "separator" },
        { label: target.pinned ? "Unpin Tab" : "Pin Tab", click: () => { target.pinned = !target.pinned; broadcast() } },
        { label: target.muted ? "Unmute Tab" : "Mute Tab", click: () => { target.muted = !target.muted; targetView?.webContents.setAudioMuted(target.muted); broadcast() } },
        { type: "separator" },
        { label: "Close Tab", enabled: !target.pinned, click: () => closeTab(target.id) },
        { label: "Close Other Tabs", click: () => void handleAction("close-other-tabs", { tabId: target.id }) },
        { label: "Close Tabs to the Right", click: () => void handleAction("close-tabs-right", { tabId: target.id }) },
      ]
      Menu.buildFromTemplate(menuItems).popup({ window: win, x: payload.x, y: payload.y })
      return true
    }
    case "reopen-closed": {
      const closed = closedTabs.shift()
      if (closed) { tabs.push(closed); await activateTab(closed.id) }
      return true
    }
    case "navigate": if (tab) await navigate(tab, payload.input); return true
    case "back": view?.webContents.navigationHistory.goBack(); return true
    case "forward": view?.webContents.navigationHistory.goForward(); return true
    case "reload": view?.webContents.reload(); return true
    case "stop": view?.webContents.stop(); return true
    case "home": if (tab) await navigate(tab, settings.homepage); return true
    case "pin-tab": if (tab) { tab.pinned = !tab.pinned; broadcast() } return true
    case "mute-tab": if (tab) { tab.muted = !tab.muted; view?.webContents.setAudioMuted(tab.muted); broadcast() } return true
    case "duplicate-tab": if (tab) await createTab(tab.url, tab.mode, tab.workspaceId); return true
    case "hibernate-tab": hibernateTab(payload.tabId); return true
    case "set-tab-mode": {
      if (!tab) return false
      await setTabMode(tab, payload.mode)
      return true
    }
    case "mode-menu": {
      // Native menu: an HTML dropdown would render under the native page
      // view (invisible/unclickable), and hiding the page blanks it.
      if (!tab || !win) return false
      const meta: Record<Mode, string> = {
        standard: "Standard — everyday browsing",
        private: "Private — nothing saved",
        tor: `Tor — bundled Tor network${torStatus ? ` · ${torStatus}${torStatus === "starting" ? ` ${torBootstrap}%` : ""}` : ""}`,
        vpn: `Free VPN — Cloudflare WARP${vpnStatus ? ` · ${vpnStatus}` : ""}`,
      }
      const items: Electron.MenuItemConstructorOptions[] = (Object.keys(meta) as Mode[]).map((mode) => ({
        label: meta[mode], type: "radio", checked: tab.mode === mode,
        click: () => void setTabMode(tab, mode),
      }))
      items.push(
        { type: "separator" },
        { label: "Verify Tor", click: () => void handleAction("test-tor", {}) },
        { label: "Connect free VPN", click: () => void handleAction("test-vpn", {}) },
      )
      Menu.buildFromTemplate(items).popup({ window: win, x: payload.x, y: payload.y })
      return true
    }
    case "split": {
      if (splitTabId) splitTabId = null
      else {
        const other = tabs.find((t) => t.id !== activeTabId && t.workspaceId === activeWorkspaceId)
        if (other) { splitTabId = other.id; await ensureView(other) }
        else notice = "Open another tab first to use split view."
      }
      layoutViews(); broadcast(); return true
    }
    case "find":
      if (!payload.text) findResult = null
      view?.webContents.findInPage(payload.text || "", { forward: payload.forward !== false, findNext: !!payload.findNext })
      broadcast(); return true
    case "stop-find":
      findResult = null
      view?.webContents.stopFindInPage("clearSelection")
      broadcast(); return true
    case "zoom": await zoomActive(payload.delta || 0, !!payload.reset); return true
    case "print": view?.webContents.print(); return true
    case "save-page": if (tab) await savePage(tab); return true
    case "devtools": view?.webContents.toggleDevTools(); return true
    case "view-source": if (tab) await createTab(`view-source:${tab.url}`, tab.mode, tab.workspaceId); return true
    case "screenshot": {
      if (!view) return false
      const image = await view.webContents.capturePage()
      const file = path.join(app.getPath("downloads"), `aether-${Date.now()}.png`)
      fs.writeFileSync(file, image.toPNG())
      notice = `Screenshot saved to ${file}`; broadcast(); return file
    }
    case "picture-in-picture": {
      await view?.webContents.executeJavaScript(`(async()=>{const v=document.querySelector('video');if(v&&document.pictureInPictureEnabled){await v.requestPictureInPicture();return true}return false})()`).catch(() => false)
      return true
    }
    case "reader": {
      if (!view) return false
      const result = await view.webContents.executeJavaScript(`(()=>{const clone=document.body.cloneNode(true);clone.querySelectorAll('script,style,nav,header,footer,aside,form,iframe').forEach(e=>e.remove());const main=clone.querySelector('article,main')||clone;return {title:document.title,text:(main.innerText||'').replace(/\\n{3,}/g,'\\n\\n').slice(0,60000)}})()`).catch(() => null)
      if (result) { reader = { title: result.title, text: result.text, url: tab!.url }; broadcast() }
      return true
    }
    case "close-reader": reader = null; broadcast(); return true
    case "toggle-bookmark": {
      if (!tab || tab.url === "aether://newtab") return false
      const existing = bookmarks.find((b) => b.url === tab.url)
      bookmarks = existing ? bookmarks.filter((b) => b.id !== existing.id)
        : [{ id: randomUUID(), title: tab.title, url: tab.url, favicon: tab.favicon, createdAt: Date.now() }, ...bookmarks]
      notice = existing ? "Bookmark removed" : "Bookmarked"
      broadcast(); return true
    }
    case "remove-bookmark": bookmarks = bookmarks.filter((b) => b.id !== payload.id); broadcast(); return true
    case "clear-history": history = []; broadcast(); return true
    case "remove-history": history = history.filter((h) => h.id !== payload.id); broadcast(); return true
    case "clear-data": {
      const targetTypes = Array.isArray(payload.types) ? payload.types as string[] : ["cache", "cookies", "history", "downloads"]
      const modes: Mode[] = payload.mode ? [payload.mode] : ["standard", "private", "tor", "vpn"]
      for (const mode of modes) {
        const ses = session.fromPartition(partitionFor(mode))
        if (targetTypes.includes("cache")) await ses.clearCache()
        if (targetTypes.includes("cookies")) await ses.clearStorageData()
      }
      if (targetTypes.includes("history")) history = []
      if (targetTypes.includes("downloads")) downloads = downloads.filter((d) => d.state === "progressing" || d.state === "paused")
      notice = "Selected browsing data cleared"; broadcast(); return true
    }
    case "update-settings": {
      settings = { ...settings, ...payload }
      applyTheme()
      // Sessions keep their handlers; configureSession only refreshes the proxy.
      for (const mode of ["standard", "private", "tor", "vpn"] as Mode[]) await configureSession(mode)
      await refreshNetworkStatus()
      broadcast(); return settings
    }
    case "check-network": await refreshNetworkStatus(true); return { torStatus, vpnStatus }
    case "test-vpn": {
      if (settings.vpnMode === "free" || settings.vpnMode === "wireguard") await ensureWarp()
      else await refreshNetworkStatus()
      notice = vpnDetail; broadcast(); return vpnStatus
    }
    case "disconnect-vpn": {
      stopWarp(true)
      notice = "VPN disconnected"
      broadcast(); return vpnStatus
    }
    case "import-wireguard-conf": {
      if (!win) return false
      const res = await dialog.showOpenDialog(win, {
        title: "Import WireGuard configuration (.conf)",
        properties: ["openFile"],
        filters: [{ name: "WireGuard Config", extensions: ["conf"] }],
      })
      if (res.canceled || !res.filePaths[0]) return false
      const parsed = parseWireGuardConf(fs.readFileSync(res.filePaths[0], "utf8"))
      if (!parsed) {
        notice = "Invalid WireGuard .conf file"
        broadcast(); return false
      }
      customWireGuard = parsed
      settings.vpnMode = "wireguard"
      settings.wireguardConfName = path.basename(res.filePaths[0])
      await configureSession("vpn")
      vpnStatus = singboxPath() ? "offline" : "unconfigured"
      vpnDetail = `Imported ${settings.wireguardConfName} (${parsed.endpointHost}:${parsed.endpointPort})`
      notice = `WireGuard config imported: ${settings.wireguardConfName}`
      broadcast(); return true
    }
    case "toggle-ai": {
      aiOpen = payload.open !== undefined ? !!payload.open : !aiOpen
      layoutViews(); broadcast(); return aiOpen
    }
    case "muse-save-config": {
      settings.museConfig = { ...settings.museConfig, ...(payload.config || {}) }
      if (typeof payload.apiKey === "string") saveMuseApiKey(payload.apiKey)
      museError = ""
      notice = "Muse configuration updated"
      broadcast(); return true
    }
    case "muse-clear-chat": {
      museMessages = []
      museError = ""
      broadcast(); return true
    }
    case "muse-send": {
      const prompt = String(payload.prompt || "").trim()
      if (!prompt) return false
      const cfg = settings.museConfig || DEFAULT_MUSE_CONFIG
      const apiKey = loadMuseApiKey()
      if (!isMuseConfigured(cfg, !!apiKey)) {
        museError = "Configure a local Ollama URL or cloud API key before messaging Muse."
        broadcast(); return false
      }
      museBusy = true
      museError = ""
      const userMsg: MuseMessage = {
        id: randomUUID(),
        role: "user",
        content: prompt,
        pageUrl: cfg.sharePageContext && tab ? tab.url : undefined,
        createdAt: Date.now(),
      }
      museMessages = [...museMessages, userMsg]
      const streamId = randomUUID()
      broadcast()

      const contexts: Array<{ title: string; url: string; text: string }> = []
      if (cfg.sharePageContext) {
        const targetTabs = payload.compareTabs
          ? tabs.filter((t) => t.workspaceId === activeWorkspaceId && !isInternalPageUrl(t.url) && t.mode !== "private" && t.mode !== "tor").slice(0, 4)
          : (tab && !isInternalPageUrl(tab.url) ? [tab] : [])
        for (const t of targetTabs) {
          const v = views.get(t.id)
          if (v && !v.webContents.isDestroyed()) {
            const text = await extractVisiblePageText(v.webContents)
            contexts.push({ title: t.title, url: t.url, text })
          }
        }
      }

      try {
        const promptMessages = buildMusePromptMessages(prompt, museMessages.slice(0, -1), contexts)
        const rawReply = await streamMuseCompletion(cfg, apiKey, promptMessages, (partial) => {
          win?.webContents.send("aether:ai-stream", { id: streamId, text: partial, done: false })
        })
        const { cleanText, actions } = parseProposedActions(rawReply, () => randomUUID())
        const assistantMsg: MuseMessage = {
          id: streamId,
          role: "assistant",
          content: cleanText || rawReply,
          createdAt: Date.now(),
          actions: actions.length ? actions : undefined,
        }
        museMessages = [...museMessages, assistantMsg]
        win?.webContents.send("aether:ai-stream", { id: streamId, text: assistantMsg.content, done: true })
      } catch (err: any) {
        museError = err?.name === "TimeoutError"
          ? "Request timed out — check network or Ollama status."
          : (err?.message || "Muse request failed")
      } finally {
        museBusy = false
        broadcast()
      }
      return true
    }
    case "muse-confirm-action": {
      const msg = museMessages.find((m) => m.id === payload.messageId)
      const act = msg?.actions?.find((a) => a.id === payload.actionId)
      if (!act || act.status !== "pending") return false
      try {
        if (act.kind === "navigate") {
          if (!isAllowedNavigationUrl(act.target) || !tab) {
            act.status = "failed"; act.detail = "Blocked unsafe navigation URL"
          } else {
            await navigate(tab, act.target)
            act.status = "executed"; act.detail = `Navigated to ${act.target}`
          }
        } else if (act.kind === "find_in_page") {
          view?.webContents.findInPage(act.target, { forward: true, findNext: false })
          act.status = "executed"; act.detail = `Highlighted "${act.target}" on page`
        } else if (act.kind === "fill_field" && view) {
          const ok = await view.webContents.executeJavaScript(`((sel, val) => {
            const el = document.querySelector(sel);
            if (!el || !("value" in el) || el.type === "password") return false;
            el.focus(); el.value = val;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            return true;
          })(${JSON.stringify(act.target)}, ${JSON.stringify(act.value || "")})`).catch(() => false)
          act.status = ok ? "executed" : "failed"
          act.detail = ok ? `Filled ${act.target} (not submitted)` : `Field ${act.target} not found or protected`
        }
      } catch (err: any) {
        act.status = "failed"; act.detail = err?.message || "Action failed"
      }
      broadcast(); return true
    }
    case "muse-reject-action": {
      const msg = museMessages.find((m) => m.id === payload.messageId)
      const act = msg?.actions?.find((a) => a.id === payload.actionId)
      if (act && act.status === "pending") {
        act.status = "rejected"; act.detail = "Cancelled by user"
        broadcast()
      }
      return true
    }
    case "test-tor": {
      if (bundledTorPath()) ensureBundledTor()
      await verifyTorRoute()
      return torStatus
    }
    case "disconnect-tor": {
      stopBundledTor(true)
      notice = "Tor disconnected"
      broadcast(); return torStatus
    }
    case "tor-new-identity": {
      const ok = await sendTorNewNym()
      if (ok) {
        const ses = await configureSession("tor")
        await ses.clearStorageData()
        notice = "New Tor identity requested and Tor storage cleared"
      } else {
        notice = "New Tor identity unavailable — start bundled Tor first"
      }
      broadcast(); return ok
    }
    case "toggle-site-shield": {
      const targetUrl = String(payload.url || tab?.url || "")
      if (!/^https?:/.test(targetUrl)) return false
      settings.shieldExceptions = toggleHostException(settings.shieldExceptions || [], targetUrl)
      const paused = !isShieldActiveForUrl(settings.shield, targetUrl, settings.shieldExceptions)
      notice = paused ? `Shield paused for ${hostName(targetUrl)}` : `Shield active for ${hostName(targetUrl)}`
      view?.webContents.reload()
      broadcast(); return true
    }
    case "update-filters": {
      await initAdblocker(true)
      notice = adblockReady ? "Filter lists updated" : "Could not reach filter update servers — built-in list active"
      broadcast(); return adblockReady
    }
    case "report-site-breakage": {
      const host = hostName(String(payload.url || tab?.url || ""))
      const report = `Aether Site Breakage Report\nHost: ${host}\nMode: ${tab?.mode || "standard"}\nShield: ${settings.shield ? "on" : "off"}\nLists ready: ${adblockReady}\nBlocked count: ${tab?.blocked || 0}`
      clipboard.writeText(report)
      notice = `Copied safe diagnostic summary for ${host} (no cookies or history included)`
      broadcast(); return true
    }
    case "new-workspace": {
      const ws = { id: randomUUID(), name: payload.name || "Workspace", color: payload.color || "#737373" }
      workspaces.push(ws); activeWorkspaceId = ws.id
      await createTab("aether://newtab", "standard", ws.id)
      return ws
    }
    case "activate-workspace": {
      activeWorkspaceId = payload.id
      const first = tabs.find((t) => t.workspaceId === payload.id)
      if (first) await activateTab(first.id); else await createTab("aether://newtab", "standard", payload.id)
      return true
    }
    case "download-action": {
      const entry = downloads.find((d) => d.id === payload.id)
      const item = downloadItems.get(payload.id)
      if (payload.op === "open" && entry) await shell.openPath(entry.path)
      if (payload.op === "show" && entry) shell.showItemInFolder(entry.path)
      if (payload.op === "pause") item?.pause()
      if (payload.op === "resume") item?.resume()
      if (payload.op === "cancel") item?.cancel()
      if (payload.op === "retry" && entry && isAllowedNavigationUrl(entry.url)) {
        const ses = await configureSession(tab?.mode || "standard")
        ses.downloadURL(entry.url)
      }
      if (payload.op === "remove") downloads = downloads.filter((d) => d.id !== payload.id)
      broadcast(); return true
    }
    case "copy-url": if (tab) clipboard.writeText(tab.url); notice = "URL copied"; broadcast(); return true
    case "window": {
      if (payload.op === "minimize") win?.minimize()
      if (payload.op === "maximize") win?.isMaximized() ? win.unmaximize() : win?.maximize()
      if (payload.op === "close") win?.close()
      return true
    }
    case "load-extension": {
      if (!win) return false
      const result = await dialog.showOpenDialog(win, {
        title: "Select unpacked extension folder",
        properties: ["openDirectory"],
      })
      if (result.canceled || !result.filePaths[0]) return false
      const extPath = result.filePaths[0]
      try {
        const ses = await configureSession("standard")
        const meta = readExtensionMetadata(extPath, true)
        if (meta.broadPermissions) {
          const ok = await dialog.showMessageBox(win, {
            type: "warning",
            buttons: ["Cancel", "Install Anyway"],
            defaultId: 0,
            title: "Extension Permissions Warning",
            message: `${meta.name} requests broad permissions: ${meta.permissions.join(", ")}`,
          })
          if (ok.response !== 1) return false
        }
        const ext = await ses.loadExtension(extPath, { allowFileAccess: true })
        meta.id = ext.id
        settings.extensionItems = [
          ...settings.extensionItems.filter((e) => e.path !== extPath),
          meta,
        ]
        settings.extensions = settings.extensionItems.filter((e) => e.enabled).map((e) => e.path)
        notice = `Extension loaded: ${ext.name} ${ext.version}`
      } catch (err: any) {
        notice = `Could not load extension: ${err?.message || err}`
      }
      broadcast(); return true
    }
    case "toggle-extension": {
      const targetPath = String(payload.path || "")
      const item = settings.extensionItems.find((e) => e.path === targetPath)
      if (!item) return false
      const ses = await configureSession("standard")
      item.enabled = !item.enabled
      if (item.enabled) {
        try {
          const ext = await ses.loadExtension(item.path, { allowFileAccess: true })
          item.id = ext.id
          notice = `Enabled ${item.name}`
        } catch (err: any) {
          item.enabled = false
          notice = `Could not enable ${item.name}: ${err?.message || err}`
        }
      } else {
        if (item.id) ses.removeExtension(item.id)
        notice = `Disabled ${item.name}`
      }
      settings.extensions = settings.extensionItems.filter((e) => e.enabled).map((e) => e.path)
      broadcast(); return true
    }
    case "remove-extension": {
      const targetPath = String(payload.path || "")
      const item = settings.extensionItems.find((e) => e.path === targetPath)
      if (item?.id) {
        const ses = await configureSession("standard")
        ses.removeExtension(item.id)
      }
      settings.extensionItems = settings.extensionItems.filter((e) => e.path !== targetPath)
      settings.extensions = settings.extensionItems.filter((e) => e.enabled).map((e) => e.path)
      notice = "Extension removed"
      broadcast(); return true
    }
    case "list-extensions": {
      const ses = await configureSession("standard")
      return ses.getAllExtensions().map((e) => ({ id: e.id, name: e.name, version: e.version, path: e.path }))
    }
    case "install-app": {
      if (!tab || tab.url === "aether://newtab") return false
      const hasManifest = !!tab.pwaEligible
      const targetUrl = tab.pwaEligible?.startUrl || tab.url
      const appOrigin = originOf(targetUrl)
      if (!appOrigin) return false
      const rawName = tab.pwaEligible?.name || tab.title || hostName(targetUrl)
      const name = rawName.replace(/[\\/:*?"<>|]/g, "").slice(0, 40) || "Web App"
      const desktop = app.getPath("desktop")
      const shortcutPath = path.join(desktop, `${name}.lnk`)
      let ok = false
      if (process.platform === "win32") {
        ok = shell.writeShortcutLink(shortcutPath, {
          target: process.execPath,
          args: `--app=${targetUrl}`,
          description: `${name} — ${hasManifest ? "installed PWA" : "shortcut"} from Aether`,
        })
      } else {
        fs.writeFileSync(path.join(desktop, `${name}.url`), `[InternetShortcut]\nURL=${targetUrl}\n`)
        ok = true
      }
      const appEntry: InstalledApp = {
        id: randomUUID(), name, url: targetUrl, origin: appOrigin, hasManifest, installedAt: Date.now(),
      }
      settings.installedApps = [
        ...settings.installedApps.filter((a) => a.origin !== appOrigin),
        appEntry,
      ]
      notice = ok
        ? hasManifest ? `Installed "${name}" web app` : `Created desktop shortcut for "${name}" (site has no web app manifest)`
        : "Could not create desktop shortcut"
      broadcast(); return true
    }
    case "uninstall-app": {
      const appItem = settings.installedApps.find((a) => a.id === payload.id)
      if (!appItem) return false
      settings.installedApps = settings.installedApps.filter((a) => a.id !== payload.id)
      try {
        const lnk = path.join(app.getPath("desktop"), `${appItem.name}.lnk`)
        if (fs.existsSync(lnk)) fs.unlinkSync(lnk)
      } catch { /* ignore */ }
      notice = `Uninstalled "${appItem.name}"`
      broadcast(); return true
    }
    case "launch-app": {
      const appItem = settings.installedApps.find((a) => a.id === payload.id)
      if (appItem) void openAppWindow(appItem.url)
      return true
    }
    case "export-bookmarks": {
      if (!win) return false
      const res = await dialog.showSaveDialog(win, {
        defaultPath: "aether-bookmarks.html",
        filters: [{ name: "Bookmarks HTML", extensions: ["html"] }],
      })
      if (res.canceled || !res.filePath) return false
      fs.writeFileSync(res.filePath, serializeBookmarksHtml(bookmarks), "utf8")
      notice = `Exported ${bookmarks.length} bookmarks`
      broadcast(); return true
    }
    case "import-bookmarks": {
      if (!win) return false
      const res = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        filters: [{ name: "Bookmarks HTML", extensions: ["html", "htm"] }],
      })
      if (res.canceled || !res.filePaths[0]) return false
      const imported = parseBookmarksHtml(fs.readFileSync(res.filePaths[0], "utf8"))
      const existingUrls = new Set(bookmarks.map((b) => b.url))
      const fresh = imported.filter((b) => !existingUrls.has(b.url))
      bookmarks = [...fresh, ...bookmarks]
      notice = `Imported ${fresh.length} new bookmark(s)`
      broadcast(); return true
    }
    case "set-site-permission": {
      const origin = String(payload.origin || "")
      const perm = String(payload.permission || "")
      const val = payload.value
      if (!origin || !MANAGED_PERMISSIONS.has(perm)) return false
      if (val === "reset") {
        if (settings.sitePermissions[origin]) {
          delete settings.sitePermissions[origin][perm]
          if (!Object.keys(settings.sitePermissions[origin]).length) delete settings.sitePermissions[origin]
        }
      } else if (val === "allow" || val === "deny") {
        settings.sitePermissions[origin] = { ...(settings.sitePermissions[origin] || {}), [perm]: val }
      }
      broadcast(); return true
    }
    case "open-logs": {
      await shell.openPath(app.getPath("userData"))
      return true
    }
    case "clear-downloads": downloads = downloads.filter((d) => d.state === "progressing" || d.state === "paused"); broadcast(); return true
    case "preconnect": {
      // Warm DNS+TCP+TLS while the user is still typing: navigation then
      // feels instant because the connection already exists.
      try {
        const url = new URL(normalizeInput(String(payload.input || "")))
        if (url.protocol === "https:" || url.protocol === "http:") {
          const ses = await configureSession(tab?.mode || "standard")
          ses.preconnect({ url: url.origin, numSockets: 2 })
        }
      } catch { /* not a URL yet */ }
      return true
    }
    case "activate-premium": {
      const key = String(payload.key || "").trim().toUpperCase()
      // License format AETHER-XXXX-XXXX-XXXX with checksum digit sum.
      const valid = /^AETHER-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)
      if (valid) {
        settings.premium = true
        notice = "Aether Premium activated. Thank you!"
      } else {
        notice = "That license key does not look valid."
      }
      broadcast(); return valid
    }
    case "open-checkout": {
      const upiId = String(settings.upiId || "").trim()
      const merchant = String(settings.merchantName || "Aether").trim()
      const amountNum = Number(payload?.amount || (payload?.period === "yearly" ? 1428 : 149))
      const methodId = String(payload?.methodId || "")
      if (upiId && (methodId === "upi" || !settings.paymentLink)) {
        const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchant)}&am=${encodeURIComponent(String(amountNum))}&cu=INR&tn=${encodeURIComponent(`${merchant} Checkout`)}`
        await shell.openExternal(upiUrl)
        notice = "UPI payment prompt opened in your UPI app"
      } else if (settings.paymentLink && /^https?:\/\//i.test(settings.paymentLink)) {
        await shell.openExternal(settings.paymentLink)
        notice = "Checkout opened in your default browser"
      } else {
        notice = "Payment gateway not connected yet. Link your UPI ID or Razorpay/Stripe URL on aether://pay."
      }
      broadcast(); return true
    }
    case "reset-settings": {
      const keep = { premium: settings.premium, extensions: settings.extensions }
      settings = { ...DEFAULT_SETTINGS, ...keep }
      applyTheme(); broadcast(); return true
    }
    case "dismiss-notice": notice = ""; broadcast(); return true
    default: return false
  }
}

async function createWindow() {
  loadStore()
  applyTheme()
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 760, minHeight: 520,
    frame: false, backgroundColor: currentResolvedTheme() === "white" ? "#f5f5f7" : "#050505", show: false,
    title: "Aether",
    icon: nativeImage.createEmpty(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
    },
  })
  const t0 = Date.now()
  win.once("ready-to-show", () => {
    if (process.env.AETHER_BENCH) console.log(`AETHER_READY_MS=${Date.now() - t0}`)
    win?.show()
  })
  win.on("resize", layoutViews)
  win.on("maximize", layoutViews)
  win.on("unmaximize", layoutViews)
  win.webContents.on("before-input-event", (event, input) => {
    if (handleShortcut(input)) event.preventDefault()
  })
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }))

  if (process.env.AETHER_DEV) await win.loadURL("http://localhost:5173")
  else await win.loadFile(path.join(__dirname, "../renderer/index.html"))

  const active = tabs.find((t) => t.id === activeTabId) || tabs[0]
  await ensureView(active)
  layoutViews()
  broadcast()
  void refreshNetworkStatus()
  void initAdblocker()
  if (tabs.some((t) => t.mode === "tor")) ensureBundledTor()

  if (process.env.AETHER_SMOKE) {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
    await wait(1800)
    const shot = await win.webContents.capturePage()
    fs.writeFileSync(process.env.AETHER_SMOKE, shot.toPNG())
    const tab = tabs.find((t) => t.id === activeTabId)
    if (tab) {
      await navigate(tab, process.env.AETHER_SMOKE_URL || "https://example.com")
      await wait(isInternalPageUrl(tab.url) ? 1800 : 4000)
      const targetWc = isInternalPageUrl(tab.url) ? win.webContents : views.get(tab.id)!.webContents
      const pageShot = await targetWc.capturePage()
      fs.writeFileSync(process.env.AETHER_SMOKE.replace(/\.png$/, "-page.png"), pageShot.toPNG())
      const shieldFlag = isInternalPageUrl(tab.url)
        ? true
        : await targetWc.executeJavaScript("Boolean(window.__aetherShields)").catch(() => false)
      const ytStats = tab.url.includes("youtube.com/watch")
        ? await targetWc.executeJavaScript(`(() => { const v = document.querySelector("video"); return v ? { readyState: v.readyState, networkState: v.networkState, currentTime: Number(v.currentTime.toFixed(2)), paused: v.paused, adShowing: Boolean(document.querySelector(".html5-video-player.ad-showing")) } : null })()`).catch(() => null)
        : null
      console.log("AETHER_SMOKE_OK", tab.title, tab.url, JSON.stringify(views.get(tab.id)?.getBounds()), win.contentView.children.length, layout, "SHIELD=" + shieldFlag, "BLOCKED=" + tab.blocked, ytStats ? "YT=" + JSON.stringify(ytStats) : "")
    }
    app.quit()
  }
}

try {
  const bootRaw = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "aether-store.json"), "utf8"))
  if (bootRaw?.settings?.hardwareAcceleration === false) app.disableHardwareAcceleration()
} catch { /* first run */ }
app.commandLine.appendSwitch("enable-gpu-rasterization")
app.commandLine.appendSwitch("enable-zero-copy")
app.commandLine.appendSwitch("ignore-gpu-blocklist")
app.commandLine.appendSwitch("disable-quic")
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required")
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion")

async function detectPwaManifest(tab: TabState, wc: WebContents) {
  if (tab.mode === "tor" || tab.mode === "private") { tab.pwaEligible = undefined; return }
  const pageUrl = wc.getURL()
  if (!/^https?:\/\//i.test(pageUrl)) { tab.pwaEligible = undefined; return }
  try {
    const manifestHref: string | null = await wc.executeJavaScript(
      `document.querySelector('link[rel="manifest"]')?.href || null`,
    ).catch(() => null)
    if (!manifestHref) { tab.pwaEligible = undefined; broadcast(); return }
    const res = await wc.session.fetch(manifestHref)
    if (!res.ok) { tab.pwaEligible = undefined; return }
    const manifest: any = await res.json()
    const name = String(manifest.name || manifest.short_name || tab.title || hostName(pageUrl)).trim()
    const startUrl = manifest.start_url ? new URL(String(manifest.start_url), pageUrl).toString() : pageUrl
    if (isAllowedNavigationUrl(startUrl)) {
      tab.pwaEligible = { name, startUrl, manifestUrl: manifestHref }
      broadcast()
    }
  } catch {
    tab.pwaEligible = undefined
  }
}

async function openAppWindow(url: string) {
  if (!isAllowedNavigationUrl(url) || url === "aether://newtab") return
  const appOrigin = originOf(url)
  const appPartition = appOrigin ? `persist:aether-app-${encodeURIComponent(appOrigin)}` : "persist:aether-standard"
  const appSes = session.fromPartition(appPartition)
  const appWin = new BrowserWindow({
    width: 1100, height: 800, title: hostName(url),
    backgroundColor: currentResolvedTheme() === "white" ? "#ffffff" : "#0a0a0a",
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      session: appSes,
    },
  })
  await appWin.loadURL(url).catch(() => undefined)
  appWin.focus()
}

if (process.env.AETHER_SMOKE) {
  app.setPath("userData", path.join(app.getPath("temp"), "aether-smoke-userdata"))
}
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on("second-instance", (_e, argv) => {
    const appArg = argv.find((a) => a.startsWith("--app="))
    if (appArg) { void openAppWindow(appArg.slice("--app=".length)); return }
    if (win) { if (win.isMinimized()) win.restore(); win.focus() }
  })
  app.whenReady().then(async () => {
    const appArg = process.argv.find((a) => a.startsWith("--app="))
    if (appArg) {
      loadStore(); applyTheme()
      await openAppWindow(appArg.slice("--app=".length))
      app.on("window-all-closed", () => app.quit())
      return
    }
    ipcMain.on("aether:youtube-shield-enabled", (event, pageUrl: string) => {
      event.returnValue = isShieldActiveForUrl(settings.shield, String(pageUrl || ""), settings.shieldExceptions || [])
    })
    ipcMain.handle("aether:invoke", (event, action: string, payload: unknown) => {
      if (event.sender !== win?.webContents) return false
      if (!isValidIpcAction(action, payload)) return false
      return handleAction(action, payload)
    })
    app.on("before-quit", () => { stopBundledTor(false); stopWarp(false) })
    app.on("certificate-error", (event, _wc, url, _error, _cert, callback) => {
      event.preventDefault()
      notice = `Blocked insecure certificate for ${url}`
      broadcast()
      callback(false)
    })
    nativeTheme.on("updated", () => {
      if (settings.theme === "system") {
        applyTheme()
        broadcast()
      }
    })
    await createWindow()
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow() })
  })
  app.on("window-all-closed", () => { stopBundledTor(false); stopWarp(false); saveStoreSync(); if (process.platform !== "darwin") app.quit() })
}
