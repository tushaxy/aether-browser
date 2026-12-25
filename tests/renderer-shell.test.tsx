// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react"
import App from "../src/renderer/App"
import type { BrowserState } from "../src/renderer/types"

function makeState(overrides: Partial<BrowserState> = {}): BrowserState {
  return {
    tabs: [
      {
        id: "tab-1",
        url: "aether://newtab",
        title: "New Tab",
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
    activeTabId: "tab-1",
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
      shortcuts: [
        { id: "github", name: "GitHub", url: "https://github.com" },
      ],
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
    torStatus: "offline",
    torBootstrap: 0,
    torDetail: "",
    vpnStatus: "unconfigured",
    vpnDetail: "",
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

describe("Aether browser shell regressions", () => {
  let invokeMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    invokeMock = vi.fn(async (action: string) => {
      if (action === "get-state") return makeState()
      return true
    })
    ;(window as any).aether = {
      invoke: invokeMock,
      onState: () => () => {},
      onUiCommand: () => () => {},
    }
    ;(window as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    }
  })

  afterEach(() => {
    cleanup()
  })

  it("renders top tab strip and fires new-tab when clicking + button repeatedly", async () => {
    render(<App />)
    const plusBtn = await screen.findByRole("button", { name: "New tab" })
    fireEvent.click(plusBtn)
    fireEvent.click(plusBtn)
    const calls = invokeMock.mock.calls.filter(([a]) => a === "new-tab")
    expect(calls).toHaveLength(2)
  })

  it("never passes overlay: true when opening side panels like Downloads or Settings", async () => {
    render(<App />)
    const dlBtn = await screen.findByTitle("Downloads")
    fireEvent.click(dlBtn)
    await waitFor(() => {
      const layoutCalls = invokeMock.mock.calls.filter(([a]) => a === "set-layout")
      expect(layoutCalls.length).toBeGreaterThan(0)
      for (const [, payload] of layoutCalls) {
        expect((payload as any).overlay).toBe(false)
      }
    })
  })

  it("does not leak New Tab shortcut favicon requests to Google servers", async () => {
    const { container } = render(<App />)
    await screen.findByRole("button", { name: "New tab" })
    const imgs = Array.from(container.querySelectorAll("img"))
    const externalGoogle = imgs.filter((img) => img.getAttribute("src")?.includes("google.com/s2/favicons"))
    expect(externalGoogle).toHaveLength(0)
  })

  it("supports drag-and-drop tab reordering and right-click context menu", async () => {
    const t2 = {
      ...makeState().tabs[0],
      id: "tab-2",
      url: "https://example.com",
      title: "Example",
    }
    invokeMock = vi.fn(async (action: string) => {
      if (action === "get-state") return makeState({ tabs: [makeState().tabs[0], t2] })
      return true
    })
    ;(window as any).aether.invoke = invokeMock
    render(<App />)
    const tab1 = await screen.findByTitle(/New Tab\s+aether:\/\/newtab/)
    const tab2 = await screen.findByTitle(/Example\s+https:\/\/example\.com/)

    fireEvent.contextMenu(tab2, { clientX: 200, clientY: 20 })
    expect(invokeMock).toHaveBeenCalledWith("tab-context-menu", { tabId: "tab-2", x: 200, y: 20 })

    fireEvent.dragStart(tab1)
    fireEvent.dragOver(tab2)
    fireEvent.drop(tab2)
    expect(invokeMock).toHaveBeenCalledWith("reorder-tab", { fromId: "tab-1", toId: "tab-2" })
  })
})
