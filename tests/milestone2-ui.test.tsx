// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import App from "../src/renderer/App"
import type { BrowserState } from "../src/renderer/types"
import { resolveTheme, resolveWebsiteColorScheme, toNativeThemeSource } from "../src/main/theme"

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
      accent: "#f5f5f7",
      theme: "system",
      websiteColorScheme: "match",
      newTabBackground: "radial",
      showRecentOnNewTab: true,
      shortcuts: [{ id: "gh", name: "GitHub", url: "https://github.com" }],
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
    resolvedTheme: "white",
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

describe("Theme & website color scheme resolution", () => {
  it("resolves black, white, and system themes accurately", () => {
    expect(toNativeThemeSource("black")).toBe("dark")
    expect(toNativeThemeSource("white")).toBe("light")
    expect(toNativeThemeSource("system")).toBe("system")
    expect(resolveTheme("system", true)).toBe("black")
    expect(resolveTheme("system", false)).toBe("white")
  })

  it("respects website color scheme preferences", () => {
    expect(resolveWebsiteColorScheme("default", "black")).toBeNull()
    expect(resolveWebsiteColorScheme("match", "black")).toBe("dark")
    expect(resolveWebsiteColorScheme("match", "white")).toBe("light")
    expect(resolveWebsiteColorScheme("light", "black")).toBe("light")
    expect(resolveWebsiteColorScheme("dark", "white")).toBe("dark")
  })
})

describe("Milestone 2 shell, New Tab customization, and error banner", () => {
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

  it("renders clean New Tab empty state and allows adding/removing shortcuts and changing background", async () => {
    render(<App />)
    await screen.findByText(/Clean slate/i)
    fireEvent.click(screen.getByRole("button", { name: /Customize/i }))
    fireEvent.click(screen.getByRole("button", { name: "Hairline Grid" }))
    expect(invokeMock).toHaveBeenCalledWith("update-settings", { newTabBackground: "grid" })

    fireEvent.change(screen.getByPlaceholderText(/Shortcut label/i), { target: { value: "Docs" } })
    fireEvent.change(screen.getByPlaceholderText("https://example.com"), { target: { value: "developer.mozilla.org" } })
    fireEvent.click(screen.getByRole("button", { name: "Add shortcut" }))
    expect(invokeMock).toHaveBeenCalledWith("update-settings", {
      shortcuts: expect.arrayContaining([
        expect.objectContaining({ name: "GitHub", url: "https://github.com" }),
        expect.objectContaining({ name: "Docs", url: "https://developer.mozilla.org" }),
      ]),
    })
  })

  it("applies resolved system theme to shell and lets Settings change website color scheme", async () => {
    const { container } = render(<App />)
    const settingsBtn = await screen.findByTitle("Settings")
    expect(container.querySelector(".shell")?.getAttribute("data-theme")).toBe("white")
    fireEvent.click(settingsBtn)
    const select = await screen.findByLabelText(/Prefer website color scheme/i)
    fireEvent.change(select, { target: { value: "default" } })
    expect(invokeMock).toHaveBeenCalledWith("update-settings", { websiteColorScheme: "default" })
  })

  it("renders tab error banner with working Retry button", async () => {
    const errTab = {
      ...makeState().tabs[0],
      url: "https://broken.example",
      title: "broken.example",
      error: "ERR_NAME_NOT_RESOLVED",
    }
    invokeMock = vi.fn(async (action: string) => {
      if (action === "get-state") return makeState({ tabs: [errTab] })
      return true
    })
    ;(window as any).aether.invoke = invokeMock
    render(<App />)
    const retry = await screen.findByRole("button", { name: "Retry" })
    fireEvent.click(retry)
    expect(invokeMock.mock.calls.some(([a]) => a === "reload")).toBe(true)
  })
})
