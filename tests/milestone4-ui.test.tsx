// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { NetworkPanel } from "../src/renderer/components/NetworkPanel"
import type { BrowserState } from "../src/renderer/types"

function makeNetState(overrides: Partial<BrowserState> = {}): BrowserState {
  return {
    tabs: [
      {
        id: "t1",
        url: "https://example.com",
        title: "Example",
        favicon: "",
        loading: false,
        canBack: false,
        canForward: false,
        pinned: false,
        muted: false,
        audible: false,
        mode: "vpn",
        workspaceId: "personal",
        hibernated: false,
        blocked: 0,
        zoom: 1,
        createdAt: 1,
        lastActiveAt: 1,
      },
    ],
    activeTabId: "t1",
    splitTabId: null,
    workspaces: [{ id: "personal", name: "Personal", color: "#737373" }],
    activeWorkspaceId: "personal",
    bookmarks: [],
    history: [],
    downloads: [],
    settings: {
      searchEngine: "duckduckgo",
      homepage: "aether://newtab",
      accent: "#ffffff",
      theme: "black",
      websiteColorScheme: "match",
      newTabBackground: "radial",
      showRecentOnNewTab: true,
      shortcuts: [],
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
      museConfig: { provider: "ollama", model: "llama3.2", baseUrl: "http://127.0.0.1:11434", sharePageContext: false },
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
      restoreSession: true,
    },
    resolvedTheme: "black",
    findResult: null,
    canReopenClosed: false,
    torStatus: "off",
    torBootstrap: 0,
    torDetail: "Tor is off",
    vpnStatus: "unconfigured",
    vpnDetail: "VPN not configured",
    vpnConnectedAt: null,
    adblockReady: true,
    adblockUpdatedAt: null,
    aiOpen: false,
    museKeyConfigured: false,
    museMessages: [],
    museBusy: false,
    museError: "",
    notice: "",
    reader: null,
    platform: "win32",
    version: "6.1.0",
    versions: { electron: "35.0.0", chrome: "134.0.0", node: "22.0.0" },
    ...overrides,
  }
}

describe("NetworkPanel UI", () => {
  afterEach(() => cleanup())

  it("shows honest fail-closed unconfigured state and invokes Tor/VPN actions", () => {
    const invoke = vi.fn(async () => true)
    const state = makeNetState()
    render(<NetworkPanel state={state} activeTab={state.tabs[0]} invoke={invoke} />)

    expect(screen.getByText("VPN (Fail-closed)")).toBeTruthy()
    expect(screen.getByText("unconfigured")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Connect Tor" }))
    expect(invoke).toHaveBeenCalledWith("test-tor")

    fireEvent.click(screen.getByRole("button", { name: "Connect VPN" }))
    expect(invoke).toHaveBeenCalledWith("test-vpn")

    fireEvent.click(screen.getByRole("button", { name: /Import \.conf/i }))
    expect(invoke).toHaveBeenCalledWith("import-wireguard-conf")
  })
})
