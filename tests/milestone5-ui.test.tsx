// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MusePanel } from "../src/renderer/components/MusePanel"
import type { BrowserState } from "../src/renderer/types"

function makeMuseState(overrides: Partial<BrowserState> = {}): BrowserState {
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
        mode: "standard",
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
      museConfig: { provider: "openai", model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1", sharePageContext: false },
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
    torDetail: "",
    vpnStatus: "unconfigured",
    vpnDetail: "",
    vpnConnectedAt: null,
    adblockReady: true,
    adblockUpdatedAt: null,
    aiOpen: true,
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

describe("MusePanel UI", () => {
  beforeEach(() => {
    ;(window as any).aether = {
      invoke: vi.fn(async () => true),
      onState: () => () => {},
      onUiCommand: () => () => {},
      onAiStream: () => () => {},
    }
  })

  afterEach(() => cleanup())

  it("shows provider setup when cloud key is missing and never fakes a ready chat", () => {
    const invoke = vi.fn(async () => true)
    const state = makeMuseState()
    render(<MusePanel state={state} activeTab={state.tabs[0]} invoke={invoke} />)

    expect(screen.getByText("Muse Provider Setup")).toBeTruthy()
    expect(screen.getByText(/Page sharing off/i)).toBeTruthy()
    expect(screen.queryByPlaceholderText(/Ask Muse about this page/i)).toBeNull()
  })

  it("renders action confirmation cards and requires explicit user approval", () => {
    const invoke = vi.fn(async () => true)
    const state = makeMuseState({
      museKeyConfigured: true,
      museMessages: [
        {
          id: "m1",
          role: "assistant",
          content: "Should I open MDN?",
          createdAt: 1,
          actions: [
            {
              id: "a1",
              kind: "navigate",
              label: "Open MDN Docs",
              target: "https://developer.mozilla.org",
              status: "pending",
            },
          ],
        },
      ],
    })
    render(<MusePanel state={state} activeTab={state.tabs[0]} invoke={invoke} />)

    fireEvent.click(screen.getByRole("button", { name: /Allow once/i }))
    expect(invoke).toHaveBeenCalledWith("muse-confirm-action", { messageId: "m1", actionId: "a1" })
  })
})
