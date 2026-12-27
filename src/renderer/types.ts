export type Mode = "standard" | "private" | "tor" | "vpn"

export interface TabState {
  id: string; url: string; title: string; favicon: string; loading: boolean
  canBack: boolean; canForward: boolean; pinned: boolean; muted: boolean
  audible: boolean; mode: Mode; workspaceId: string; hibernated: boolean
  blocked: number; zoom: number; error?: string
  pwaEligible?: { name: string; startUrl: string; manifestUrl: string }
  createdAt: number; lastActiveAt: number
}
export interface Workspace { id: string; name: string; color: string }
export interface Bookmark { id: string; title: string; url: string; favicon: string; createdAt: number }
export interface HistoryItem { id: string; title: string; url: string; favicon: string; visitedAt: number }
export interface DownloadState {
  id: string; filename: string; url: string; path: string
  received: number; total: number; state: string; startedAt: number; speed?: number
  dangerous?: boolean; sourceHost?: string
}
export interface ExtensionItem {
  path: string; id?: string; name: string; version: string; enabled: boolean
  permissions: string[]; broadPermissions: boolean
}
export interface InstalledApp {
  id: string; name: string; url: string; origin: string; hasManifest: boolean; installedAt: number
}
export interface ShortcutItem { id: string; name: string; url: string }
export type ThemePreference = "black" | "white" | "system"
export type WebsiteColorScheme = "match" | "default" | "light" | "dark"
export type NewTabBackground = "minimal" | "radial" | "grid" | "contrast"

export type MuseProvider = "openai" | "gemini" | "ollama"
export interface MuseConfig {
  provider: MuseProvider; model: string; baseUrl: string; sharePageContext: boolean
}
export interface MuseActionProposal {
  id: string; kind: "navigate" | "find_in_page" | "fill_field"; label: string
  target: string; value?: string; status: "pending" | "approved" | "rejected" | "executed" | "failed"; detail?: string
}
export interface MuseMessage {
  id: string; role: "user" | "assistant"; content: string; pageUrl?: string; createdAt: number; actions?: MuseActionProposal[]
}

export interface Settings {
  searchEngine: "duckduckgo" | "google" | "brave" | "bing"
  homepage: string; accent: string; theme: ThemePreference; websiteColorScheme: WebsiteColorScheme
  newTabBackground: NewTabBackground; showRecentOnNewTab: boolean; shortcuts: ShortcutItem[]
  density: "comfortable" | "compact"
  verticalTabs: boolean; bookmarksBar: boolean; shield: boolean
  httpsUpgrade: boolean; blockThirdPartyCookies: boolean; memorySaver: boolean
  torHost: string; torPort: number
  vpnType: "socks5" | "http" | "https"; vpnHost: string; vpnPort: number; vpnMode: "free" | "custom" | "wireguard"; uiVersion: number; extensions: string[]
  wireguardConfName?: string; torOverVpn: boolean; shieldExceptions: string[]
  extensionItems: ExtensionItem[]; installedApps: InstalledApp[]
  sitePermissions: Record<string, Record<string, "allow" | "deny">>
  museConfig: MuseConfig
  fontSize: number; hardwareAcceleration: boolean; batterySaver: boolean; lowResourceMode: boolean
  doNotTrack: boolean; askDownloadLocation: boolean
  language: string; startupBehavior: "restore" | "newtab" | "homepage"
  premium: boolean; paymentLink: string; upiId?: string; merchantName?: string
  restoreSession: boolean
}
export interface BrowserState {
  tabs: TabState[]; activeTabId: string; splitTabId: string | null
  workspaces: Workspace[]; activeWorkspaceId: string
  bookmarks: Bookmark[]; history: HistoryItem[]; downloads: DownloadState[]
  settings: Settings; resolvedTheme: "black" | "white"
  findResult: { activeMatchOrdinal: number; matches: number } | null
  canReopenClosed: boolean
  torStatus: "off" | "unknown" | "starting" | "connecting" | "online" | "reconnecting" | "offline" | "error"; torBootstrap: number; torDetail: string
  vpnStatus: "unconfigured" | "starting" | "online" | "offline" | "error"; vpnDetail: string; vpnConnectedAt: number | null; vpnExitIp?: string
  adblockReady: boolean; adblockUpdatedAt: number | null; aiOpen: boolean
  museKeyConfigured: boolean; museMessages: MuseMessage[]; museBusy: boolean; museError: string
  notice: string; reader: { title: string; text: string; url: string } | null
  platform: string; version: string
  versions: { electron: string; chrome: string; node: string }
}

declare global {
  interface Window {
    aether: {
      invoke: (action: string, payload?: unknown) => Promise<any>
      onState: (callback: (state: BrowserState) => void) => () => void
      onUiCommand: (callback: (command: string) => void) => () => void
      onAiStream?: (callback: (chunk: { id: string; text: string; done: boolean }) => void) => () => void
    }
  }
}
