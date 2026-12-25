import { useState, type RefObject } from "react"
import {
  AlertTriangle, BookOpen, Bookmark, Camera, Clock3, CreditCard, Crown, Download,
  ExternalLink, Pin, Printer, RefreshCw, Trash2, Upload, X,
} from "lucide-react"
import type { BrowserState, Mode, TabState } from "../types"
import { DownloadsPanel } from "./DownloadsPanel"
import { NetworkPanel } from "./NetworkPanel"
import { isShieldActiveForUrl } from "../../main/network"

export type Panel = "none" | "history" | "bookmarks" | "downloads" | "settings" | "shield" | "network" | "notes" | "ai" | "premium"

function hostOf(url: string) {
  try { return new URL(url).hostname } catch { return url }
}
function originOf(url: string) {
  try { return new URL(url).origin } catch { return "" }
}
function Row({ label, value }: { label: string; value: string }) {
  return <div className="info-row"><span>{label}</span><strong>{value}</strong></div>
}

interface SidePanelContentProps {
  panel: Exclude<Panel, "none">
  state: BrowserState
  activeTab: TabState
  notes: string
  setNotes: (v: string) => void
  go: (input: string) => void
  invoke: (action: string, payload?: unknown) => Promise<any>
  modeMeta: Record<Mode, { label: string; hint: string; icon: any }>
  aiHeadRef: RefObject<HTMLDivElement | null>
}

export function SidePanelContent({
  panel, state, activeTab, notes, setNotes, go, invoke, modeMeta, aiHeadRef,
}: SidePanelContentProps) {
  if (panel === "history") {
    return (
      <div className="panel-body">
        <button className="danger-btn" onClick={() => invoke("clear-history")}><Trash2 size={14} /> Clear history</button>
        {state.history.map((h) => (
          <div className="list-row" key={h.id}>
            <button onClick={() => go(h.url)}>
              {h.favicon ? <img src={h.favicon} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }} /> : <Clock3 size={15} />}
              <span><strong>{h.title}</strong><small>{h.url}</small></span>
            </button>
            <button className="icon-btn tiny" aria-label="Remove history entry" onClick={() => invoke("remove-history", { id: h.id })}><X size={13} /></button>
          </div>
        ))}
        {!state.history.length && <p className="empty">No history yet. Private and Tor tabs are never saved here.</p>}
      </div>
    )
  }

  if (panel === "bookmarks") {
    return (
      <div className="panel-body">
        <div className="row-actions" style={{ marginBottom: 12 }}>
          <button onClick={() => invoke("import-bookmarks")}><Upload size={13} /> Import HTML</button>
          <button onClick={() => invoke("export-bookmarks")}><Download size={13} /> Export HTML</button>
        </div>
        {state.bookmarks.map((b) => (
          <div className="list-row" key={b.id}>
            <button onClick={() => go(b.url)}>
              <Bookmark size={15} />
              <span><strong>{b.title}</strong><small>{b.url}</small></span>
            </button>
            <button className="icon-btn tiny" aria-label="Remove bookmark" onClick={() => invoke("remove-bookmark", { id: b.id })}><X size={13} /></button>
          </div>
        ))}
        {!state.bookmarks.length && <p className="empty">Press Ctrl+D or the star to bookmark a page.</p>}
      </div>
    )
  }

  if (panel === "downloads") {
    return <DownloadsPanel downloads={state.downloads} invoke={invoke} />
  }

  if (panel === "notes") {
    return (
      <div className="panel-body">
        <textarea className="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Private local notes…" />
        <p className="empty">Stored only on this device.</p>
      </div>
    )
  }

  if (panel === "network") {
    return <NetworkPanel state={state} activeTab={activeTab} invoke={invoke} />
  }

  if (panel === "shield") {
    const siteOrigin = originOf(activeTab.url)
    const perms = siteOrigin ? (state.settings.sitePermissions?.[siteOrigin] || {}) : {}
    const shieldOnSite = isShieldActiveForUrl(state.settings.shield, activeTab.url, state.settings.shieldExceptions || [])
    return (
      <div className="panel-body shield-panel">
        <div className="score">{Math.max(40, 100 - activeTab.blocked * 2)}<small>privacy score</small></div>
        <Row label="Site" value={hostOf(activeTab.url)} />
        <Row label="Shield on this site" value={shieldOnSite ? "Active" : "Paused"} />
        <Row label="Mode" value={modeMeta[activeTab.mode].label} />
        <Row label="Connection" value={activeTab.url.startsWith("https://") ? "Encrypted HTTPS" : "Not HTTPS"} />
        <Row label="Ads & trackers blocked" value={String(activeTab.blocked)} />
        <Row label="Filter lists" value={state.adblockReady ? "EasyList + uBlock + EasyPrivacy" : "Built-in tracker list"} />
        <Row label="Last updated" value={state.adblockUpdatedAt ? new Date(state.adblockUpdatedAt).toLocaleDateString() : "Not cached"} />
        <Row label="Zoom" value={`${Math.round(activeTab.zoom * 100)}%`} />
        <div className="row-actions" style={{ marginTop: 10 }}>
          {/^https?:/.test(activeTab.url) && (
            <button onClick={() => invoke("toggle-site-shield", { url: activeTab.url })}>
              {shieldOnSite ? "Pause Shield on site" : "Resume Shield on site"}
            </button>
          )}
          <button onClick={() => invoke("update-filters")}><RefreshCw size={12} /> Update filters</button>
          {/^https?:/.test(activeTab.url) && (
            <button onClick={() => invoke("report-site-breakage", { url: activeTab.url })}>Report broken site</button>
          )}
        </div>
        <p className="hint" style={{ marginTop: 8 }}>
          First-party or server-stitched ads may not be removable on every site; Aether never bypasses DRM or paid subscriptions.
        </p>
        {siteOrigin && (
          <div className="perm-box">
            <strong>Site permissions ({hostOf(activeTab.url)})</strong>
            {["media", "geolocation", "notifications", "clipboard-read", "usb"].map((perm) => (
              <label key={perm} className="perm-row">
                <span>{perm}</span>
                <select
                  value={perms[perm] || "ask"}
                  onChange={(e) => invoke("set-site-permission", {
                    origin: siteOrigin,
                    permission: perm,
                    value: e.target.value === "ask" ? "reset" : e.target.value,
                  })}
                >
                  <option value="ask">Ask (default deny)</option>
                  <option value="allow">Allow</option>
                  <option value="deny">Deny</option>
                </select>
              </label>
            ))}
          </div>
        )}
        <div className="grid-actions">
          <button onClick={() => invoke("copy-url")}>Copy URL</button>
          <button onClick={() => invoke("screenshot")}><Camera size={14} /> Screenshot</button>
          <button onClick={() => invoke("print")}><Printer size={14} /> Print</button>
          <button onClick={() => invoke("reader")}><BookOpen size={14} /> Reader</button>
          <button onClick={() => invoke("pin-tab")}><Pin size={14} /> {activeTab.pinned ? "Unpin" : "Pin"} tab</button>
          <button onClick={() => invoke("duplicate-tab")}>Duplicate tab</button>
          <button onClick={() => invoke("install-app")}>
            <ExternalLink size={14} /> {activeTab.pwaEligible ? `Install ${activeTab.pwaEligible.name}` : "Create shortcut"}
          </button>
        </div>
      </div>
    )
  }

  if (panel === "ai") {
    return (
      <div ref={aiHeadRef} className="ai-head">
        <p>Sign in with your Muse account below. Muse can read and work with the page you are on:</p>
        <div className="grid-actions">
          <button onClick={() => invoke("ai-ask", { prompt: "Summarize this page in simple points." })}>Summarize page</button>
          <button onClick={() => invoke("ai-ask", { prompt: "Explain this page like I am a beginner." })}>Explain simply</button>
          <button onClick={() => invoke("ai-ask", { prompt: "What are the key facts and numbers on this page?" })}>Key facts</button>
          <button onClick={() => invoke("ai-ask", { prompt: "Translate this page to Hindi." })}>Translate to Hindi</button>
        </div>
        <p className="empty">Buttons copy the page + question — paste into Muse with Ctrl+V.</p>
      </div>
    )
  }

  if (panel === "premium") return <PremiumPanel state={state} invoke={invoke} />
  return <SettingsPanel state={state} activeTab={activeTab} invoke={invoke} />
}

const ACCENTS = [
  { label: "Monochrome", value: "#f5f5f7" },
  { label: "Graphite Blue", value: "#3b82f6" },
  { label: "Emerald", value: "#10b981" },
  { label: "Amber", value: "#f59e0b" },
]

function SettingsPanel({
  state,
  activeTab,
  invoke,
}: {
  state: BrowserState
  activeTab: TabState
  invoke: (a: string, p?: unknown) => Promise<any>
}) {
  const s = state.settings
  const [clearCache, setClearCache] = useState(true)
  const [clearCookies, setClearCookies] = useState(true)
  const [clearHistory, setClearHistory] = useState(false)
  const [clearDownloads, setClearDownloads] = useState(false)

  const update = (patch: Partial<typeof s>) => invoke("update-settings", patch)
  const Toggle = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
    <label className="toggle-row"><span>{label}</span>
      <button type="button" role="switch" aria-checked={value} className={`toggle ${value ? "on" : ""}`} onClick={() => onChange(!value)}><span /></button>
    </label>
  )

  const clearTypes = [
    clearCache && "cache",
    clearCookies && "cookies",
    clearHistory && "history",
    clearDownloads && "downloads",
  ].filter(Boolean)

  const extItems = s.extensionItems?.length
    ? s.extensionItems
    : (s.extensions || []).map((p) => ({
      path: p, name: p.split(/[\\/]/).pop() || p, version: "", enabled: true, permissions: [], broadPermissions: false,
    }))

  return (
    <div className="panel-body settings">
      <h3>Privacy</h3>
      <Toggle label="Aether Shield (ads, trackers, popups)" value={s.shield} onChange={(v) => update({ shield: v })} />
      <Toggle label="Upgrade HTTP to HTTPS" value={s.httpsUpgrade} onChange={(v) => update({ httpsUpgrade: v })} />
      <Toggle label="Block third-party cookies" value={s.blockThirdPartyCookies} onChange={(v) => update({ blockThirdPartyCookies: v })} />
      <Toggle label="Send Do Not Track header" value={s.doNotTrack} onChange={(v) => update({ doNotTrack: v })} />
      <div className="clear-box">
        <strong>Clear browsing data</strong>
        <label><input type="checkbox" checked={clearCache} onChange={(e) => setClearCache(e.target.checked)} /> Cached images & files</label>
        <label><input type="checkbox" checked={clearCookies} onChange={(e) => setClearCookies(e.target.checked)} /> Cookies & site data</label>
        <label><input type="checkbox" checked={clearHistory} onChange={(e) => setClearHistory(e.target.checked)} /> Browsing history</label>
        <label><input type="checkbox" checked={clearDownloads} onChange={(e) => setClearDownloads(e.target.checked)} /> Finished downloads list</label>
        <button className="danger-btn" disabled={!clearTypes.length} onClick={() => invoke("clear-data", { types: clearTypes })}>
          <Trash2 size={14} /> Clear selected data
        </button>
      </div>

      <h3>Tor</h3>
      <p className="hint">Status: <strong>{state.torStatus}{state.torStatus === "starting" ? ` (${state.torBootstrap}%)` : ""}</strong>. Tor tabs never fall back to a direct connection.</p>
      <div className="field-grid">
        <label>Host<input value={s.torHost} onChange={(e) => update({ torHost: e.target.value })} /></label>
        <label>Port<input type="number" value={s.torPort} onChange={(e) => update({ torPort: Number(e.target.value) })} /></label>
      </div>
      <button className="primary-btn" onClick={() => invoke("test-tor")}>Verify Tor connection</button>

      <h3>VPN</h3>
      <p className="hint">Status: <strong>{state.vpnStatus}</strong> — {state.vpnDetail}.</p>
      <label className="field">VPN type
        <select value={s.vpnMode} onChange={(e) => update({ vpnMode: e.target.value as any })}>
          <option value="free">Free VPN (Cloudflare WARP)</option>
          <option value="custom">Custom gateway (my own server)</option>
        </select>
      </label>
      <button className="primary-btn" onClick={() => invoke("test-vpn")}>Connect / verify free VPN</button>
      <div className="field-grid">
        <label>Type
          <select value={s.vpnType} onChange={(e) => update({ vpnType: e.target.value as any })}>
            <option value="socks5">SOCKS5</option><option value="http">HTTP</option><option value="https">HTTPS</option>
          </select>
        </label>
        <label>Port<input type="number" value={s.vpnPort} onChange={(e) => update({ vpnPort: Number(e.target.value) })} /></label>
      </div>
      <label className="field">Gateway host<input value={s.vpnHost} placeholder="vpn.example.com" onChange={(e) => update({ vpnHost: e.target.value })} /></label>
      <button className="primary-btn" onClick={() => invoke("check-network")}>Check Tor + VPN status</button>

      <h3>Extensions</h3>
      <p className="hint">Supports unpacked Chromium extensions (folder with manifest.json) in Standard tabs. Chrome Web Store direct install is not supported.</p>
      {extItems.map((ext) => (
        <div className="ext-card" key={ext.path}>
          <div>
            <strong>{ext.name} {ext.version && <small>v{ext.version}</small>}</strong>
            <small>{ext.path}</small>
            {ext.broadPermissions && (
              <span className="warn-pill"><AlertTriangle size={11} /> Broad permissions ({ext.permissions.slice(0, 3).join(", ")})</span>
            )}
          </div>
          <div className="row-actions">
            <button onClick={() => invoke("toggle-extension", { path: ext.path })}>
              {ext.enabled ? "Disable" : "Enable"}
            </button>
            <button onClick={() => invoke("remove-extension", { path: ext.path })}>Remove</button>
          </div>
        </div>
      ))}
      <button className="primary-btn" onClick={() => invoke("load-extension")}>Load unpacked extension…</button>

      <h3>Installed web apps</h3>
      <p className="hint">
        {activeTab.pwaEligible
          ? `"${activeTab.pwaEligible.name}" provides a Web App Manifest and can be installed as an isolated app window.`
          : "Visit a site with a Web App Manifest to install it as an app, or create a desktop shortcut for the current page."}
      </p>
      <button className="primary-btn" onClick={() => invoke("install-app")}>
        {activeTab.pwaEligible ? `Install "${activeTab.pwaEligible.name}" app` : "Create desktop shortcut for current site"}
      </button>
      {(s.installedApps || []).map((appItem) => (
        <div className="list-row" key={appItem.id}>
          <button onClick={() => invoke("launch-app", { id: appItem.id })}>
            <ExternalLink size={14} />
            <span>
              <strong>{appItem.name} · {appItem.hasManifest ? "Web App" : "Shortcut"}</strong>
              <small>{appItem.url}</small>
            </span>
          </button>
          <button className="icon-btn tiny" aria-label={`Uninstall ${appItem.name}`} onClick={() => invoke("uninstall-app", { id: appItem.id })}><X size={13} /></button>
        </div>
      ))}

      <h3>Bookmarks & data portability</h3>
      <div className="row-actions">
        <button onClick={() => invoke("import-bookmarks")}><Upload size={13} /> Import bookmarks (HTML)</button>
        <button onClick={() => invoke("export-bookmarks")}><Download size={13} /> Export bookmarks (HTML)</button>
      </div>

      <h3>Appearance & browsing</h3>
      <Toggle label="Vertical tabs" value={s.verticalTabs} onChange={(v) => update({ verticalTabs: v })} />
      <Toggle label="Bookmarks bar" value={s.bookmarksBar} onChange={(v) => update({ bookmarksBar: v })} />
      <label className="field">Search engine
        <select value={s.searchEngine} onChange={(e) => update({ searchEngine: e.target.value as any })}>
          <option value="duckduckgo">DuckDuckGo</option><option value="google">Google</option>
          <option value="brave">Brave</option><option value="bing">Bing</option>
        </select>
      </label>
      <div className="field">Theme
        <div className="palette-options three-col">
          <button type="button" className={s.theme === "black" ? "active" : ""} onClick={() => update({ theme: "black" })}>
            <span className="swatch black"><i /><i /><i /></span><strong>Dark</strong><small>Graphite chrome</small>
          </button>
          <button type="button" className={s.theme === "white" ? "active" : ""} onClick={() => update({ theme: "white" })}>
            <span className="swatch white"><i /><i /><i /></span><strong>Light</strong><small>Paper chrome</small>
          </button>
          <button type="button" className={s.theme === "system" ? "active" : ""} onClick={() => update({ theme: "system" })}>
            <span className="swatch system"><i /><i /><i /></span><strong>System</strong><small>Follow Windows</small>
          </button>
        </div>
      </div>
      <label className="field">Prefer website color scheme
        <select value={s.websiteColorScheme || "match"} onChange={(e) => update({ websiteColorScheme: e.target.value as any })}>
          <option value="match">Match browser theme</option>
          <option value="default">Website default</option>
          <option value="light">Always light</option>
          <option value="dark">Always dark</option>
        </select>
      </label>
      <p className="hint">Uses standard CSS color-scheme hints; some websites only support their own default appearance.</p>
      <div className="field">Accent highlight
        <div className="accent-swatches">
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              type="button"
              className={`accent-chip ${s.accent === a.value ? "active" : ""}`}
              onClick={() => update({ accent: a.value })}
              aria-label={a.label}
              title={a.label}
            >
              <span style={{ background: a.value }} />
              <small>{a.label}</small>
            </button>
          ))}
        </div>
      </div>
      <label className="field">Density
        <select value={s.density} onChange={(e) => update({ density: e.target.value as any })}>
          <option value="comfortable">Comfortable</option><option value="compact">Compact</option>
        </select>
      </label>

      <h3>On startup</h3>
      <label className="field">Startup behaviour
        <select value={s.startupBehavior} onChange={(e) => update({ startupBehavior: e.target.value as any })}>
          <option value="restore">Continue where you left off</option>
          <option value="newtab">Open the start page</option>
          <option value="homepage">Open a specific page</option>
        </select>
      </label>
      <Toggle label="Restore session tabs when using Continue" value={s.restoreSession} onChange={(v) => update({ restoreSession: v })} />
      <label className="field">Homepage<input value={s.homepage} onChange={(e) => update({ homepage: e.target.value })} /></label>

      <h3>Downloads</h3>
      <Toggle label="Ask where to save each file" value={s.askDownloadLocation} onChange={(v) => update({ askDownloadLocation: v })} />

      <h3>Languages</h3>
      <label className="field">Browser & spellcheck language
        <select value={s.language} onChange={(e) => update({ language: e.target.value })}>
          <option value="en-IN">English (India)</option><option value="en-US">English (US)</option>
          <option value="hi-IN">हिन्दी</option><option value="en-GB">English (UK)</option>
        </select>
      </label>

      <h3>Accessibility</h3>
      <label className="field">Default page font size (new tabs): {s.fontSize}px
        <input type="range" min={12} max={24} value={s.fontSize} onChange={(e) => update({ fontSize: Number(e.target.value) })} />
      </label>

      <h3>System & performance</h3>
      <Toggle label="Memory saver / tab suspension" value={s.memorySaver} onChange={(v) => update({ memorySaver: v })} />
      <Toggle label="Battery saver (throttle background tabs)" value={s.batterySaver} onChange={(v) => update({ batterySaver: v })} />
      <Toggle label="Hardware acceleration (GPU, restart required)" value={s.hardwareAcceleration} onChange={(v) => update({ hardwareAcceleration: v })} />

      <h3>Diagnostics & About</h3>
      <p className="hint">
        Tor: <strong>{state.torStatus}</strong> — {state.torDetail}<br />
        VPN: <strong>{state.vpnStatus}</strong> — {state.vpnDetail}
      </p>
      <button className="primary-btn" onClick={() => invoke("open-logs")}>Open logs folder (tor.log / vpn.log)</button>
      <p className="hint">
        Aether {state.version} · Electron {state.versions?.electron || "—"} · Chromium {state.versions?.chrome || "—"} · Node {state.versions?.node || "—"}
      </p>

      <h3>Premium</h3>
      <label className="field">Payment link (Razorpay / Stripe)<input value={s.paymentLink} placeholder="https://rzp.io/l/…" onChange={(e) => update({ paymentLink: e.target.value })} /></label>

      <h3>Reset</h3>
      <button className="danger-btn" onClick={() => invoke("reset-settings")}><Trash2 size={14} /> Reset settings to defaults</button>
    </div>
  )
}

function PremiumPanel({ state, invoke }: { state: BrowserState; invoke: (a: string, p?: unknown) => Promise<any> }) {
  const [key, setKey] = useState("")
  const premium = state.settings.premium
  return (
    <div className="panel-body premium-panel">
      <div className="premium-hero">
        <Crown size={30} />
        <h3>Aether Premium</h3>
        <p>{premium ? "Premium is active on this device. Thank you for supporting Aether." : "The finest browser, unlocked. Ad-free, Tor and free VPN stay free forever."}</p>
      </div>
      <div className="plan-card">
        <span>Free</span><strong>₹0</strong>
        <ul><li>Ad-free Shields</li><li>Bundled Tor</li><li>Free WARP VPN</li><li>Muse AI sidebar</li></ul>
      </div>
      <div className="plan-card featured">
        <span>Premium</span><strong>₹149<small>/month</small></strong>
        <ul><li>Everything in Free</li><li>Priority updates</li><li>Support Aether development</li></ul>
        {!premium && <button className="primary-btn" onClick={() => invoke("open-checkout")}><CreditCard size={15} /> Pay with UPI / card</button>}
      </div>
      {!premium && (
        <>
          <label className="field">Already paid? Enter license key
            <input value={key} placeholder="AETHER-XXXX-XXXX-XXXX" onChange={(e) => setKey(e.target.value)} />
          </label>
          <button className="primary-btn" onClick={() => invoke("activate-premium", { key })}>Activate Premium</button>
          <p className="hint">Payments run through Razorpay/Stripe (UPI, cards, netbanking). Connect your payment link in Settings → Premium to start accepting money.</p>
        </>
      )}
    </div>
  )
}
