import { useState, type RefObject } from "react"
import {
  BookOpen, Bookmark, Camera, Clock3, CreditCard, Crown, Download,
  Pin, Printer, Trash2, X,
} from "lucide-react"
import type { BrowserState, Mode, TabState } from "../types"

export type Panel = "none" | "history" | "bookmarks" | "downloads" | "settings" | "shield" | "notes" | "ai" | "premium"

function hostOf(url: string) {
  try { return new URL(url).hostname } catch { return url }
}
function formatBytes(n: number) {
  if (!n) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`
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
              {h.favicon ? <img src={h.favicon} alt="" /> : <Clock3 size={15} />}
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
    return (
      <div className="panel-body downloads-panel">
        <div className="downloads-head">
          <span>{state.downloads.length} download{state.downloads.length === 1 ? "" : "s"}</span>
          {state.downloads.length > 0 && (
            <button onClick={() => invoke("clear-downloads")}>Clear finished</button>
          )}
        </div>
        {state.downloads.map((d) => {
          const pct = d.total > 0 ? Math.min(100, Math.round(d.received / d.total * 100)) : 0
          const ext = (d.filename.split(".").pop() || "").toUpperCase().slice(0, 4)
          return (
            <div className={`download-card ${d.state}`} key={d.id}>
              <div className="download-icon">{ext || "FILE"}</div>
              <div className="download-main">
                <strong title={d.filename}>{d.filename}</strong>
                <small>
                  {d.state === "progressing"
                    ? `${pct}% · ${formatBytes(d.received)}${d.total ? ` of ${formatBytes(d.total)}` : ""}${d.speed ? ` · ${formatBytes(d.speed)}/s` : ""}`
                    : d.state === "completed" ? `${formatBytes(d.received)} · Completed`
                    : `${d.state} · ${formatBytes(d.received)}`}
                </small>
                {d.state === "progressing" && (
                  <div className="progress"><span style={{ width: `${pct}%` }} /></div>
                )}
                <div className="row-actions">
                  {d.state === "completed" && <><button onClick={() => invoke("download-action", { id: d.id, op: "open" })}>Open</button><button onClick={() => invoke("download-action", { id: d.id, op: "show" })}>Show in folder</button></>}
                  {d.state === "progressing" && <button onClick={() => invoke("download-action", { id: d.id, op: "pause" })}>Pause</button>}
                  {d.state === "paused" && <button onClick={() => invoke("download-action", { id: d.id, op: "resume" })}>Resume</button>}
                  {(d.state === "progressing" || d.state === "paused") && <button onClick={() => invoke("download-action", { id: d.id, op: "cancel" })}>Cancel</button>}
                  <button onClick={() => invoke("download-action", { id: d.id, op: "remove" })}>Remove</button>
                </div>
              </div>
            </div>
          )
        })}
        {!state.downloads.length && (
          <div className="downloads-empty">
            <Download size={28} />
            <strong>No downloads yet</strong>
            <p>Files you download will appear here with progress and speed.</p>
          </div>
        )}
      </div>
    )
  }

  if (panel === "notes") {
    return (
      <div className="panel-body">
        <textarea className="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Private local notes…" />
        <p className="empty">Stored only on this device.</p>
      </div>
    )
  }

  if (panel === "shield") {
    return (
      <div className="panel-body shield-panel">
        <div className="score">{Math.max(40, 100 - activeTab.blocked * 2)}<small>privacy score</small></div>
        <Row label="Site" value={hostOf(activeTab.url)} />
        <Row label="Mode" value={modeMeta[activeTab.mode].label} />
        <Row label="Connection" value={activeTab.url.startsWith("https://") ? "Encrypted HTTPS" : "Not HTTPS"} />
        <Row label="Ads & trackers blocked" value={String(activeTab.blocked)} />
        <Row label="Shields" value={state.adblockReady ? "EasyList + uBlock lists active" : "Built-in list (lists loading…)"} />
        <Row label="Zoom" value={`${Math.round(activeTab.zoom * 100)}%`} />
        <div className="grid-actions">
          <button onClick={() => invoke("copy-url")}>Copy URL</button>
          <button onClick={() => invoke("screenshot")}><Camera size={14} /> Screenshot</button>
          <button onClick={() => invoke("print")}><Printer size={14} /> Print</button>
          <button onClick={() => invoke("reader")}><BookOpen size={14} /> Reader</button>
          <button onClick={() => invoke("pin-tab")}><Pin size={14} /> {activeTab.pinned ? "Unpin" : "Pin"} tab</button>
          <button onClick={() => invoke("duplicate-tab")}>Duplicate tab</button>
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
  return <SettingsPanel state={state} invoke={invoke} />
}

const ACCENTS = [
  { label: "Monochrome", value: "#f5f5f7" },
  { label: "Graphite Blue", value: "#3b82f6" },
  { label: "Emerald", value: "#10b981" },
  { label: "Amber", value: "#f59e0b" },
]

function SettingsPanel({ state, invoke }: { state: BrowserState; invoke: (a: string, p?: unknown) => Promise<any> }) {
  const s = state.settings
  const update = (patch: Partial<typeof s>) => invoke("update-settings", patch)
  const Toggle = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
    <label className="toggle-row"><span>{label}</span>
      <button type="button" role="switch" aria-checked={value} className={`toggle ${value ? "on" : ""}`} onClick={() => onChange(!value)}><span /></button>
    </label>
  )
  return (
    <div className="panel-body settings">
      <h3>Privacy</h3>
      <Toggle label="Brave-style Shields (ads, trackers, popups)" value={s.shield} onChange={(v) => update({ shield: v })} />
      <Toggle label="Upgrade HTTP to HTTPS" value={s.httpsUpgrade} onChange={(v) => update({ httpsUpgrade: v })} />
      <Toggle label="Memory saver / tab hibernation" value={s.memorySaver} onChange={(v) => update({ memorySaver: v })} />
      <Toggle label="Restore session on launch" value={s.restoreSession} onChange={(v) => update({ restoreSession: v })} />
      <button className="danger-btn" onClick={() => invoke("clear-data")}><Trash2 size={14} /> Clear cache, cookies & site data</button>

      <h3>Tor</h3>
      <p className="hint">Status: <strong>{state.torStatus}{state.torStatus === "starting" ? ` (${state.torBootstrap}%)` : ""}</strong>. Tor is bundled inside Aether and starts automatically — no Tor Browser install needed. Tor tabs never fall back to a direct connection.</p>
      <div className="field-grid">
        <label>Host<input value={s.torHost} onChange={(e) => update({ torHost: e.target.value })} /></label>
        <label>Port<input type="number" value={s.torPort} onChange={(e) => update({ torPort: Number(e.target.value) })} /></label>
      </div>
      <button className="primary-btn" onClick={() => invoke("test-tor")}>Verify Tor connection</button>

      <h3>VPN</h3>
      <p className="hint">Status: <strong>{state.vpnStatus}</strong> — {state.vpnDetail}. Free VPN uses Cloudflare WARP over WireGuard: no account, no payment, auto-connects on VPN tabs and fails closed if the tunnel drops.</p>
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
      <p className="hint">Load unpacked Chrome extensions (folder with manifest.json). They run in Standard tabs and are restored on launch.</p>
      {(s.extensions || []).map((extPath) => (
        <div className="list-row" key={extPath}>
          <button><span><strong>{extPath.split(/[\\/]/).pop()}</strong><small>{extPath}</small></span></button>
          <button className="icon-btn tiny" aria-label="Remove extension" onClick={() => update({ extensions: s.extensions.filter((e) => e !== extPath) })}><X size={13} /></button>
        </div>
      ))}
      <button className="primary-btn" onClick={() => invoke("load-extension")}>Load unpacked extension…</button>

      <h3>Install app</h3>
      <p className="hint">Install the current website as an app: a desktop shortcut that opens it in its own Aether window, like Chrome/Brave.</p>
      <button className="primary-btn" onClick={() => invoke("install-app")}>Install current site as app</button>

      <h3>Diagnostics</h3>
      <p className="hint">Tor: <strong>{state.torStatus}</strong> — {state.torDetail}<br />VPN: <strong>{state.vpnStatus}</strong> — {state.vpnDetail}</p>
      <button className="primary-btn" onClick={() => invoke("open-logs")}>Open logs folder (tor.log / vpn.log)</button>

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
      <label className="field">Homepage<input value={s.homepage} onChange={(e) => update({ homepage: e.target.value })} /></label>

      <h3>Privacy & security</h3>
      <Toggle label="Block third-party cookies" value={s.blockThirdPartyCookies} onChange={(v) => update({ blockThirdPartyCookies: v })} />
      <Toggle label="Send a Do Not Track request" value={s.doNotTrack} onChange={(v) => update({ doNotTrack: v })} />
      <p className="hint">Site permissions (camera, microphone, location, notifications) are denied by default in Aether — safer than Chrome's ask-first model.</p>

      <h3>Downloads</h3>
      <Toggle label="Ask where to save each file" value={s.askDownloadLocation} onChange={(v) => update({ askDownloadLocation: v })} />

      <h3>Languages</h3>
      <label className="field">Browser language
        <select value={s.language} onChange={(e) => update({ language: e.target.value })}>
          <option value="en-IN">English (India)</option><option value="en-US">English (US)</option>
          <option value="hi-IN">हिन्दी</option><option value="en-GB">English (UK)</option>
        </select>
      </label>

      <h3>Accessibility</h3>
      <label className="field">Font size: {s.fontSize}px
        <input type="range" min={12} max={24} value={s.fontSize} onChange={(e) => update({ fontSize: Number(e.target.value) })} />
      </label>

      <h3>System & performance</h3>
      <Toggle label="Hardware acceleration (GPU)" value={s.hardwareAcceleration} onChange={(v) => update({ hardwareAcceleration: v })} />
      <Toggle label="Battery saver (throttle background tabs)" value={s.batterySaver} onChange={(v) => update({ batterySaver: v })} />

      <h3>Premium</h3>
      <label className="field">Payment link (Razorpay / Stripe)<input value={s.paymentLink} placeholder="https://rzp.io/l/…" onChange={(e) => update({ paymentLink: e.target.value })} /></label>

      <h3>Reset</h3>
      <button className="danger-btn" onClick={() => invoke("reset-settings")}><Trash2 size={14} /> Reset settings to defaults</button>
      <p className="hint">Aether {state.version} · Chromium engine · Shields, Tor, free VPN and Muse AI built in.</p>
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
        <p>{premium ? "Premium is active on this device. Thank you for supporting Aether." : "The finest browser, unlocked. Ad-free, Tor and free VPN stay free forever — Premium adds power features."}</p>
      </div>
      <div className="plan-card">
        <span>Free</span><strong>₹0</strong>
        <ul><li>Ad-free Shields</li><li>Bundled Tor</li><li>Free WARP VPN</li><li>Muse AI sidebar</li></ul>
      </div>
      <div className="plan-card featured">
        <span>Premium</span><strong>₹149<small>/month</small></strong>
        <ul><li>Everything in Free</li><li>Per-site auto privacy modes</li><li>Price-drop & page-change watcher</li><li>Acting Muse AI on pages</li><li>Priority updates</li></ul>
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
