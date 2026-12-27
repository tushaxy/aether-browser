// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MotionConfig } from "motion/react"
import { SoundProvider } from "@/components/hop/hop-sound"
import { PremiumGateway } from "../src/renderer/components/PremiumGateway"
import { PayPage } from "../src/renderer/components/PayPage"
import { MuseWorkspace } from "../src/renderer/components/MuseWorkspace"
import { UIStudioPanel } from "../src/renderer/components/UIStudioPanel"
import { DownloadsPanel } from "../src/renderer/components/DownloadsPanel"
import type { BrowserState } from "../src/renderer/types"

function makeState(overrides: Partial<BrowserState> = {}): BrowserState {
  return {
    tabs: [
      {
        id: "t1",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        title: "YouTube",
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
        blocked: 14,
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
    version: "6.1.0",
    versions: { electron: "35.0.0", chrome: "134.0.0", node: "22.0.0" },
    ...overrides,
  }
}

describe("Hop UI, UI Stacks, and Kobra integration", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("renders Hop UI PremiumGateway cleanly without collecting sensitive card/PIN fields", () => {
    const invoke = vi.fn(async () => true)
    const state = makeState()
    render(
      <MotionConfig reducedMotion="always">
        <SoundProvider>
          <PremiumGateway state={state} invoke={invoke} />
        </SoundProvider>
      </MotionConfig>,
    )

    expect(screen.getByRole("heading", { name: "Aether Premium" })).toBeTruthy()
    expect(screen.getByText("Gateway setup required")).toBeTruthy()
    expect(screen.getByText("Payment link not connected")).toBeTruthy()
    expect(screen.getByText(/Continue with Aether Premium/i)).toBeTruthy()
    expect(screen.queryByPlaceholderText(/upi pin|atm pin|card number|cvv/i)).toBeNull()
  })

  it("supports switching to Hop UI License tab, Kobra InputOTP, and activating a license key", async () => {
    const invoke = vi.fn(async () => true)
    const state = makeState()
    render(
      <MotionConfig reducedMotion="always">
        <SoundProvider>
          <PremiumGateway state={state} invoke={invoke} />
        </SoundProvider>
      </MotionConfig>,
    )

    fireEvent.click(screen.getByRole("tab", { name: "License Key" }))
    const input = screen.getByPlaceholderText("AETHER-XXXX-XXXX-XXXX")
    fireEvent.change(input, { target: { value: "aether-test-1234-abcd" } })
    fireEvent.click(screen.getByRole("button", { name: /Activate Premium/i }))

    expect(invoke).toHaveBeenCalledWith("activate-premium", { key: "AETHER-TEST-1234-ABCD" })
  })

  it("renders UIStudioPanel across Telemetry (UI Stacks), Kobra, and Hop UI tabs", () => {
    const invoke = vi.fn(async () => true)
    const state = makeState()
    render(
      <MotionConfig reducedMotion="always">
        <SoundProvider>
          <UIStudioPanel state={state} invoke={invoke} />
        </SoundProvider>
      </MotionConfig>,
    )

    expect(screen.getByText("Aether UI Studio")).toBeTruthy()
    expect(screen.getByText("Tabs by privacy mode")).toBeTruthy()

    fireEvent.click(screen.getByRole("tab", { name: /Kobra/i }))
    expect(screen.getByText(/Kobra Orbs & Text Shimmer/i)).toBeTruthy()

    fireEvent.click(screen.getByRole("tab", { name: /Hop UI/i }))
    expect(screen.getByText(/Hop UI checkout ready/i)).toBeTruthy()
  })

  it("renders DownloadsPanel with UI Stacks Tabs and EmptyState", () => {
    const invoke = vi.fn(async () => true)
    render(
      <MotionConfig reducedMotion="always">
        <DownloadsPanel downloads={[]} invoke={invoke} />
      </MotionConfig>,
    )

    expect(screen.getByText("No downloads yet")).toBeTruthy()
    expect(screen.getByRole("tab", { name: /Completed/i })).toBeTruthy()
  })

  it("renders full-canvas PayPage allowing the owner to link their own UPI ID without collecting PIN/card data", () => {
    const invoke = vi.fn(async () => true)
    const state = makeState()
    render(
      <MotionConfig reducedMotion="always">
        <SoundProvider>
          <PayPage state={state} invoke={invoke} />
        </SoundProvider>
      </MotionConfig>,
    )

    expect(screen.getByRole("heading", { name: "Aether Pay" })).toBeTruthy()
    expect(screen.getByText(/Your UPI & Gateway Setup/i)).toBeTruthy()
    expect(screen.queryByPlaceholderText(/upi pin|atm pin|card number|cvv/i)).toBeNull()

    fireEvent.change(screen.getByLabelText("Your UPI ID"), { target: { value: "tushar@okaxis" } })
    fireEvent.click(screen.getByRole("button", { name: /Save Payment Details/i }))

    expect(invoke).toHaveBeenCalledWith("update-settings", {
      upiId: "tushar@okaxis",
      merchantName: "Aether",
      paymentLink: "",
    })
  })

  it("renders full-canvas MuseWorkspace with provider setup, Kobra Orb, and empty onboarding", () => {
    const invoke = vi.fn(async () => true)
    const state = makeState()
    render(
      <MotionConfig reducedMotion="always">
        <MuseWorkspace state={state} activeTab={state.tabs[0]} invoke={invoke} />
      </MotionConfig>,
    )

    expect(screen.getByRole("heading", { name: "Muse AI" })).toBeTruthy()
    expect(screen.getByText(/Ask anything or compare open tabs/i)).toBeTruthy()
  })
})
