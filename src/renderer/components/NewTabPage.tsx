import { useEffect, useState } from "react"
import { motion } from "motion/react"
import {
  Bookmark, Clock3, Gauge, Globe2, Lock, MoonStar, Plus, Search,
  ShieldCheck, SlidersHorizontal, X, Zap,
} from "lucide-react"
import type { BrowserState, Mode, NewTabBackground, ShortcutItem, TabState } from "../types"

interface NewTabPageProps {
  state: BrowserState
  activeTab: TabState
  omnibox: string
  setOmnibox: (value: string) => void
  go: (input: string) => void
  invoke: (action: string, payload?: unknown) => Promise<any>
  modeMeta: Record<Mode, { label: string; hint: string; icon: any }>
}

function HeroClock() {
  const [clock, setClock] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  const greeting = clock.getHours() < 12 ? "Good morning" : clock.getHours() < 18 ? "Good afternoon" : "Good evening"
  return (
    <>
      <h1>{greeting}</h1>
      <p className="date">
        {clock.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })} ·{" "}
        {clock.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
      </p>
    </>
  )
}

const BACKGROUNDS: Array<{ id: NewTabBackground; label: string }> = [
  { id: "radial", label: "Soft Glow" },
  { id: "minimal", label: "Minimal" },
  { id: "grid", label: "Hairline Grid" },
  { id: "contrast", label: "High Contrast" },
]

export function NewTabPage({ state, activeTab, omnibox, setOmnibox, go, invoke, modeMeta }: NewTabPageProps) {
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [shortcutName, setShortcutName] = useState("")
  const [shortcutUrl, setShortcutUrl] = useState("")

  const shortcuts: ShortcutItem[] = state.settings.shortcuts?.length ? state.settings.shortcuts : []
  const bg = state.settings.newTabBackground || "radial"

  const addShortcut = (e: React.FormEvent) => {
    e.preventDefault()
    const name = shortcutName.trim()
    const rawUrl = shortcutUrl.trim()
    if (!name || !rawUrl) return
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    const next = [...shortcuts, { id: `${Date.now()}`, name: name.slice(0, 24), url }]
    void invoke("update-settings", { shortcuts: next })
    setShortcutName("")
    setShortcutUrl("")
  }

  const removeShortcut = (id: string) => {
    void invoke("update-settings", { shortcuts: shortcuts.filter((s) => s.id !== id) })
  }

  return (
    <div className={`newtab bg-${bg}`}>
      <div className="newtab-top-actions">
        <button
          type="button"
          className={`customize-btn ${customizeOpen ? "active" : ""}`}
          onClick={() => setCustomizeOpen((v) => !v)}
          aria-expanded={customizeOpen}
        >
          <SlidersHorizontal size={14} /> Customize
        </button>
      </div>

      {customizeOpen && (
        <div className="newtab-customize" role="region" aria-label="Customize start page">
          <div className="customize-section">
            <span>Background</span>
            <div className="chip-row">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={bg === b.id ? "active" : ""}
                  onClick={() => invoke("update-settings", { newTabBackground: b.id })}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          <label className="customize-toggle">
            <span>Show recently visited sites</span>
            <input
              type="checkbox"
              checked={state.settings.showRecentOnNewTab !== false}
              onChange={(e) => invoke("update-settings", { showRecentOnNewTab: e.target.checked })}
            />
          </label>
          <form className="shortcut-form" onSubmit={addShortcut}>
            <input
              aria-label="Shortcut label"
              value={shortcutName}
              onChange={(e) => setShortcutName(e.target.value)}
              placeholder="Shortcut label (e.g. Docs)"
            />
            <input
              aria-label="Shortcut URL"
              value={shortcutUrl}
              onChange={(e) => setShortcutUrl(e.target.value)}
              placeholder="https://example.com"
            />
            <button type="submit" aria-label="Add shortcut"><Plus size={14} /> Add</button>
          </form>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", bounce: 0.14, duration: 0.55 }}
        className="hero"
      >
        <p className="eyebrow">Aether</p>
        <HeroClock />
        <form className="hero-search" onSubmit={(e) => { e.preventDefault(); go(omnibox) }}>
          <Search size={19} />
          <input
            aria-label="Search the web or enter address"
            value={omnibox}
            onChange={(e) => setOmnibox(e.target.value)}
            placeholder="Search the web, enter a site, or paste a .onion address"
            autoFocus
          />
          <kbd>Enter</kbd>
        </form>

        <div className="shortcuts">
          {shortcuts.map((s, i) => (
            <div key={s.id} className="shortcut-item">
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", bounce: 0.24, duration: 0.45, delay: 0.03 * i }}
                whileHover={{ y: -3, scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => go(s.url)}
              >
                <span className="fav-tile"><b>{s.name[0]?.toUpperCase() || "A"}</b></span>
                {s.name}
              </motion.button>
              {customizeOpen && (
                <button
                  type="button"
                  className="shortcut-remove"
                  aria-label={`Remove ${s.name} shortcut`}
                  onClick={() => removeShortcut(s.id)}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="start-grid">
          <div className="start-card">
            <h4><ShieldCheck size={15} /> Privacy report</h4>
            <strong className="big-num">{state.tabs.reduce((n, t) => n + (t.blocked || 0), 0)}</strong>
            <p>requests blocked by Aether Shield in open tabs this session.</p>
          </div>
          <div className="start-card">
            <h4><Gauge size={15} /> Memory & speed</h4>
            <strong className="big-num">{state.tabs.filter((t) => t.hibernated).length}/{state.tabs.length}</strong>
            <p>tabs suspended to save memory. Link preconnect warms targets on input.</p>
          </div>
          <div className="start-card">
            <h4>{state.settings.showRecentOnNewTab !== false ? <><Clock3 size={15} /> Continue</> : <><Bookmark size={15} /> Bookmarks</>}</h4>
            {state.settings.showRecentOnNewTab !== false ? (
              state.history.length > 0 ? (
                state.history.slice(0, 3).map((h) => (
                  <button key={h.id} type="button" className="continue-row" onClick={() => go(h.url)}>
                    {h.favicon ? <img src={h.favicon} alt="" /> : <Globe2 size={14} />}
                    <span>{h.title}</span>
                  </button>
                ))
              ) : state.bookmarks.length > 0 ? (
                state.bookmarks.slice(0, 3).map((b) => (
                  <button key={b.id} type="button" className="continue-row" onClick={() => go(b.url)}>
                    <Bookmark size={14} /><span>{b.title}</span>
                  </button>
                ))
              ) : (
                <p>Clean slate — your recent pages and bookmarks will appear here.</p>
              )
            ) : state.bookmarks.length > 0 ? (
              state.bookmarks.slice(0, 3).map((b) => (
                <button key={b.id} type="button" className="continue-row" onClick={() => go(b.url)}>
                  <Bookmark size={14} /><span>{b.title}</span>
                </button>
              ))
            ) : (
              <p>Recent history is hidden. Press Ctrl+D on any page to pin a bookmark here.</p>
            )}
          </div>
        </div>

        <div className="mode-cards">
          {(Object.keys(modeMeta) as Mode[]).map((mode) => {
            const Icon = modeMeta[mode].icon
            return (
              <button
                key={mode}
                type="button"
                className={activeTab.mode === mode ? "active" : ""}
                onClick={() => invoke("set-tab-mode", { mode })}
              >
                <Icon size={20} />
                <strong>{modeMeta[mode].label}</strong>
                <small>{modeMeta[mode].hint}</small>
                {mode === "tor" && <em>{state.torStatus}</em>}
                {mode === "vpn" && <em>{state.vpnStatus}</em>}
              </button>
            )
          })}
        </div>

        <div className="privacy-strip">
          <span><ShieldCheck size={15} /> Shield {state.settings.shield ? "on" : "off"}</span>
          <span><Lock size={15} /> HTTPS upgrade {state.settings.httpsUpgrade ? "on" : "off"}</span>
          <span><MoonStar size={15} /> Theme {state.settings.theme}</span>
          <span><Zap size={15} /> {state.tabs.filter((t) => t.hibernated).length} suspended</span>
        </div>

        <div className="uikit-surface mt-5 flex flex-row flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => go("aether://pay")} className="rounded-full border border-[var(--border)] bg-surface px-4 py-1.5 text-[12.5px] font-medium hover:bg-subtle">
            Open Aether Pay & UPI
          </button>
          <button type="button" onClick={() => go("aether://muse")} className="rounded-full border border-[var(--border)] bg-surface px-4 py-1.5 text-[12.5px] font-medium hover:bg-subtle">
            Open Muse AI Workspace
          </button>
          <button type="button" onClick={() => go("aether://studio")} className="rounded-full border border-[var(--border)] bg-surface px-4 py-1.5 text-[12.5px] font-medium hover:bg-subtle">
            UI Kit Studio
          </button>
        </div>
      </motion.div>
    </div>
  )
}
