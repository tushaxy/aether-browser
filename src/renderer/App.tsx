import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowLeft, ArrowRight, BookOpen, Bookmark, Camera, Check, ChevronDown,
  Clock3, Columns2, Command, Download, EyeOff, FileText, Globe2, History,
  Home, Lock, Minus, MoonStar, NotebookPen, Pin, Plus, Printer, RotateCw,
  Search, Settings, Shield, ShieldCheck, Sparkles, Square, Star, Trash2,
  Sun, Moon, Volume2, VolumeX, X, Zap, Crown, CreditCard, Gauge, BatteryCharging,
} from "lucide-react"
import type { BrowserState, Mode, TabState } from "./types"

const invoke = (action: string, payload?: unknown) => window.aether.invoke(action, payload)
type Panel = "none" | "history" | "bookmarks" | "downloads" | "settings" | "shield" | "notes" | "ai" | "premium"

const MODE_META: Record<Mode, { label: string; hint: string; icon: any }> = {
  standard: { label: "Standard", hint: "Fast, shielded browsing", icon: Globe2 },
  private: { label: "Private", hint: "Nothing saved locally", icon: EyeOff },
  tor: { label: "Tor", hint: "Bundled Tor, auto-connects", icon: MoonStar },
  vpn: { label: "VPN", hint: "Free VPN (Cloudflare WARP)", icon: ShieldCheck },
}

const SHORTCUTS = [
  { name: "YouTube", url: "https://youtube.com", color: "#ff0033" },
  { name: "GitHub", url: "https://github.com", color: "#e6edf3" },
  { name: "ChatGPT", url: "https://chatgpt.com", color: "#10a37f" },
  { name: "X", url: "https://x.com", color: "#ffffff" },
  { name: "Reddit", url: "https://reddit.com", color: "#ff4500" },
  { name: "Wikipedia", url: "https://wikipedia.org", color: "#c8ccd1" },
]

function hostOf(url: string) {
  try { return new URL(url).hostname } catch { return url }
}
function formatBytes(n: number) {
  if (!n) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`
}

export default function App() {
  const [state, setState] = useState<BrowserState | null>(null)
  const [omnibox, setOmnibox] = useState("")
  const [omniboxFocused, setOmniboxFocused] = useState(false)
  const [panel, setPanel] = useState<Panel>("none")
  const [palette, setPalette] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState("")
  const [findOpen, setFindOpen] = useState(false)
  const [findText, setFindText] = useState("")
  const [notes, setNotes] = useState(() => localStorage.getItem("aether-notes") || "")
  const [newWorkspace, setNewWorkspace] = useState("")
  const [clock, setClock] = useState(new Date())
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null)
  const omniboxRef = useRef<HTMLInputElement>(null)
  const topChromeRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const findBarRef = useRef<HTMLDivElement>(null)
  const aiHeadRef = useRef<HTMLDivElement>(null)
  const suggestionsRef = useRef<HTMLDivElement>(null)
  const toastRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    invoke("get-state").then(setState)
    const offState = window.aether.onState(setState)
    const offUi = window.aether.onUiCommand((command) => {
      if (command === "focus-omnibox") { omniboxRef.current?.focus(); omniboxRef.current?.select() }
      if (command === "command-palette") setPalette(true)
      if (command === "find") setFindOpen(true)
      if (command === "bookmark") invoke("toggle-bookmark")
      if (command === "history") setPanel((p) => p === "history" ? "none" : "history")
      if (command === "downloads") setPanel((p) => p === "downloads" ? "none" : "downloads")
    })
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => { offState(); offUi(); clearInterval(timer) }
  }, [])

  const activeTab = state?.tabs.find((t) => t.id === state.activeTabId)
  const workspaceTabs = useMemo(
    () => state?.tabs.filter((t) => t.workspaceId === state.activeWorkspaceId) || [],
    [state],
  )
  const isNewTab = activeTab?.url === "aether://newtab"
  const bookmarked = !!activeTab && state?.bookmarks.some((b) => b.url === activeTab.url)

  useEffect(() => {
    if (!omniboxFocused && activeTab) setOmnibox(isNewTab ? "" : activeTab.url)
  }, [activeTab?.url, omniboxFocused, isNewTab])

  useEffect(() => { localStorage.setItem("aether-notes", notes) }, [notes])

  const suggestions = useMemo(() => {
    if (!state || !omniboxFocused || omnibox.length < 2) return []
    const q = omnibox.toLowerCase()
    const items = [
      ...state.bookmarks.map((b) => ({ title: b.title, url: b.url, kind: "Bookmark" })),
      ...state.history.map((h) => ({ title: h.title, url: h.url, kind: "History" })),
    ]
    const seen = new Set<string>()
    return items.filter((i) => {
      if (seen.has(i.url)) return false
      seen.add(i.url)
      return i.title.toLowerCase().includes(q) || i.url.toLowerCase().includes(q)
    }).slice(0, 6)
  }, [state, omnibox, omniboxFocused])

  // The page is a native view composited above this HTML, so measure chrome
  // bounds dynamically with ResizeObserver (matching Windows DPI scaling and
  // density changes) rather than hardcoding pixel heights.
  useEffect(() => {
    if (!state) return
    const pushLayout = () => {
      const topRect = topChromeRef.current?.getBoundingClientRect()
      const sideRect = sidebarRef.current?.getBoundingClientRect()
      const panelRect = panelRef.current?.getBoundingClientRect()
      const findRect = findBarRef.current?.getBoundingClientRect()
      const aiRect = aiHeadRef.current?.getBoundingClientRect()
      const sugRect = suggestionsRef.current?.getBoundingClientRect()
      const toastRect = toastRef.current?.getBoundingClientRect()

      const fallbackTop = (state.settings.verticalTabs ? 56 : 108) + (state.settings.bookmarksBar ? 34 : 0)
      const measuredTop = topRect && topRect.height > 0 ? Math.ceil(topRect.bottom) : fallbackTop
      const sugPad = sugRect && sugRect.height > 0
        ? Math.ceil(sugRect.height + 10)
        : (suggestions.length ? suggestions.length * 54 + 12 : 0)
      const measuredLeft = state.settings.verticalTabs
        ? (sideRect && sideRect.width > 0 ? Math.ceil(sideRect.width) : (window.innerWidth <= 980 ? 204 : 248))
        : 0
      const measuredRight = panel !== "none"
        ? (panelRect && panelRect.width > 0 ? Math.ceil(panelRect.width) : (panel === "ai" ? 400 : 372))
        : 0
      const findBottom = findOpen ? (findRect && findRect.height > 0 ? Math.ceil(findRect.height) : 48) : 0
      const toastBottom = state.notice ? (toastRect && toastRect.height > 0 ? Math.ceil(toastRect.height + 28) : 72) : 0
      const aiTop = aiRect && aiRect.bottom > 0 ? Math.ceil(aiRect.bottom) : 220

      invoke("set-layout", {
        top: measuredTop + sugPad,
        left: measuredLeft,
        right: measuredRight,
        bottom: findBottom + toastBottom,
        aiTop,
        overlay: palette || !!state.reader,
      })
    }

    pushLayout()
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(pushLayout) : null
    for (const el of [topChromeRef.current, sidebarRef.current, panelRef.current, findBarRef.current, aiHeadRef.current, suggestionsRef.current, toastRef.current]) {
      if (el && ro) ro.observe(el)
    }
    window.addEventListener("resize", pushLayout)
    return () => {
      ro?.disconnect()
      window.removeEventListener("resize", pushLayout)
    }
  }, [state?.settings.verticalTabs, state?.settings.bookmarksBar, state?.settings.density, panel, findOpen, palette, state?.reader, state?.notice, suggestions.length])

  const toggleAi = useCallback(() => {
    setPanel((p) => {
      const next = p === "ai" ? "none" : "ai"
      invoke("toggle-ai", { open: next === "ai" })
      return next
    })
  }, [])

  const go = useCallback((input: string) => {
    setOmniboxFocused(false)
    invoke("navigate", { input })
  }, [])

  if (!state || !activeTab) return <div className="boot"><Sparkles /> Starting Aether…</div>

  const commands = [
    { label: "New tab", hint: "Ctrl+T", run: () => invoke("new-tab") },
    { label: "New private tab", hint: "Ctrl+Shift+N", run: () => invoke("new-tab", { mode: "private" }) },
    { label: "New Tor tab", hint: state.torStatus, run: () => invoke("new-tab", { mode: "tor" }) },
    { label: "New VPN tab", hint: state.vpnStatus, run: () => invoke("new-tab", { mode: "vpn" }) },
    { label: "Split view", hint: "Two pages", run: () => invoke("split") },
    { label: "Reader mode", hint: "Clean text", run: () => invoke("reader") },
    { label: "Screenshot", hint: "Save PNG", run: () => invoke("screenshot") },
    { label: "Picture in picture", hint: "Video", run: () => invoke("picture-in-picture") },
    { label: "History", hint: "Ctrl+H", run: () => setPanel("history") },
    { label: "Downloads", hint: "Ctrl+J", run: () => setPanel("downloads") },
    { label: "Settings", hint: "Privacy + VPN", run: () => setPanel("settings") },
    { label: "Clear browsing data", hint: "All modes", run: () => invoke("clear-data") },
    ...workspaceTabs.map((t) => ({ label: `Switch to ${t.title}`, hint: hostOf(t.url), run: () => invoke("activate-tab", { tabId: t.id }) })),
  ].filter((c) => c.label.toLowerCase().includes(paletteQuery.toLowerCase()))

  const tabButton = (tab: TabState) => (
    <motion.div
      layout key={tab.id}
      draggable
      onDragStart={(e: any) => {
        setDraggingTabId(tab.id)
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", tab.id) }
      }}
      onDragOver={(e: any) => { e.preventDefault() }}
      onDrop={(e: any) => {
        e.preventDefault()
        const fromId = draggingTabId || e.dataTransfer?.getData("text/plain")
        if (fromId && fromId !== tab.id) invoke("reorder-tab", { fromId, toId: tab.id })
        setDraggingTabId(null)
      }}
      onDragEnd={() => setDraggingTabId(null)}
      onContextMenu={(e) => {
        e.preventDefault()
        invoke("tab-context-menu", { tabId: tab.id, x: Math.round(e.clientX), y: Math.round(e.clientY) })
      }}
      className={`tab ${tab.id === state.activeTabId ? "active" : ""} ${tab.pinned ? "pinned" : ""} ${draggingTabId === tab.id ? "dragging" : ""}`}
      onClick={() => invoke("activate-tab", { tabId: tab.id })}
      onAuxClick={(e) => { if (e.button === 1 && !tab.pinned) invoke("close-tab", { tabId: tab.id }) }}
      title={`${tab.title}\n${tab.url}${tab.error ? `\nError: ${tab.error}` : ""}`}
    >
      {tab.loading ? <span className="spinner" /> : tab.favicon
        ? <img src={tab.favicon} alt="" />
        : <Globe2 size={14} />}
      {!tab.pinned && <span className="tab-title">{tab.title}</span>}
      {tab.error && <span className="mode-dot error" title={tab.error} />}
      {tab.mode !== "standard" && <span className={`mode-dot ${tab.mode}`} />}
      {tab.hibernated && <MoonStar size={12} className="dim" />}
      {tab.audible && (
        <button className="icon-btn tiny" aria-label={tab.muted ? "Unmute tab" : "Mute tab"} onClick={(e) => { e.stopPropagation(); invoke("mute-tab", { tabId: tab.id }) }}>
          {tab.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>
      )}
      {!tab.pinned && (
        <button className="icon-btn tiny tab-close" aria-label="Close tab"
          onClick={(e) => { e.stopPropagation(); invoke("close-tab", { tabId: tab.id }) }}>
          <X size={13} />
        </button>
      )}
    </motion.div>
  )

  return (
    <div className={`shell density-${state.settings.density}`} data-theme={state.settings.theme} style={{ ["--accent" as any]: state.settings.accent }}>
      
      {state.settings.verticalTabs && (
        <aside ref={sidebarRef} className="sidebar">
          <div className="brand drag">
            <div className="logo">A</div>
            <div><strong>Aether</strong><span>{state.torStatus === "online" ? "Tor ready" : state.torStatus === "starting" ? `Tor ${state.torBootstrap}%` : "Premium privacy"}</span></div>
          </div>
          <div className="workspaces">
            {state.workspaces.map((ws) => (
              <button key={ws.id} className={ws.id === state.activeWorkspaceId ? "active" : ""}
                onClick={() => invoke("activate-workspace", { id: ws.id })} title={ws.name}>
                <span style={{ background: ws.color }} />{ws.name}
              </button>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (newWorkspace.trim()) { invoke("new-workspace", { name: newWorkspace.trim() }); setNewWorkspace("") } }}>
              <input value={newWorkspace} onChange={(e) => setNewWorkspace(e.target.value)} placeholder="New workspace" />
              <button aria-label="Add workspace"><Plus size={14} /></button>
            </form>
          </div>
          <button className="new-tab-btn" onClick={() => invoke("new-tab")}><Plus size={16} /> New Tab <kbd>Ctrl T</kbd></button>
          <nav className="vertical-tabs">{workspaceTabs.map(tabButton)}</nav>
          <div className="sidebar-foot">
            <button onClick={() => setPanel(panel === "notes" ? "none" : "notes")}><NotebookPen size={16} /> Notes</button>
            <button onClick={() => setPanel(panel === "settings" ? "none" : "settings")}><Settings size={16} /> Settings</button>
          </div>
        </aside>
      )}

      <main className="main-col">
        <div ref={topChromeRef} className="top-chrome">
          {!state.settings.verticalTabs && (
            <div className="tab-strip drag">
              <div className="logo small">A</div>
              <div className="tabs-scroll no-drag">{workspaceTabs.map(tabButton)}</div>
              <button type="button" className="icon-btn new-tab-plus no-drag" onClick={() => invoke("new-tab")} aria-label="New tab"><Plus size={16} /></button>
              <div className="spacer" />
              <WindowControls />
            </div>
          )}

          <header className="toolbar drag">
            <div className="nav-btns no-drag">
              <button className="icon-btn" disabled={!activeTab.canBack} onClick={() => invoke("back")} aria-label="Back"><ArrowLeft size={17} /></button>
              <button className="icon-btn" disabled={!activeTab.canForward} onClick={() => invoke("forward")} aria-label="Forward"><ArrowRight size={17} /></button>
              <button className="icon-btn" onClick={() => invoke(activeTab.loading ? "stop" : "reload")} aria-label="Reload">
                {activeTab.loading ? <X size={16} /> : <RotateCw size={16} />}
              </button>
              <button className="icon-btn" onClick={() => invoke("home")} aria-label="Home"><Home size={16} /></button>
            </div>

            <div className="omnibox-wrap no-drag">
              <div className={`omnibox ${omniboxFocused ? "focused" : ""}`}>
                <button className="site-icon" onClick={() => setPanel(panel === "shield" ? "none" : "shield")} title="Site privacy">
                  {activeTab.url.startsWith("https://") ? <Lock size={14} /> : activeTab.mode === "tor" ? <MoonStar size={14} /> : <Globe2 size={14} />}
                </button>
                <input
                  ref={omniboxRef} value={omnibox} spellCheck={false}
                  placeholder="Search or enter address — try a .onion in Tor mode"
                  onFocus={() => setOmniboxFocused(true)}
                  onBlur={() => setTimeout(() => setOmniboxFocused(false), 150)}
                  onChange={(e) => setOmnibox(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") go(omnibox); if (e.key === "Escape") omniboxRef.current?.blur() }}
                />
                {activeTab.blocked > 0 && <span className="blocked-pill"><Shield size={12} /> {activeTab.blocked}</span>}
                <button className="icon-btn tiny" onClick={() => invoke("toggle-bookmark")} aria-label="Bookmark">
                  <Star size={15} fill={bookmarked ? "currentColor" : "none"} />
                </button>
              </div>
              {suggestions.length > 0 && (
                <div ref={suggestionsRef} className="suggestions">
                  {suggestions.map((s) => (
                    <button key={s.url} onMouseDown={() => go(s.url)}>
                      <Search size={14} /><span><strong>{s.title}</strong><small>{s.url}</small></span><em>{s.kind}</em>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="toolbar-actions no-drag">
              <div className="mode-wrap">
                <button className={`mode-btn ${activeTab.mode}`} title="Tab privacy mode"
                  onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); invoke("mode-menu", { x: Math.round(r.left), y: Math.round(r.bottom + 6) }) }}>
                  {(() => { const Icon = MODE_META[activeTab.mode].icon; return <Icon size={15} /> })()}
                  {MODE_META[activeTab.mode].label}<ChevronDown size={13} />
                </button>
              </div>
              <button className="icon-btn" title="Split view" onClick={() => invoke("split")}><Columns2 size={16} /></button>
              <button className="icon-btn" title="Reader mode" onClick={() => invoke("reader")}><BookOpen size={16} /></button>
              <button className="icon-btn" title="Downloads" onClick={() => setPanel(panel === "downloads" ? "none" : "downloads")}><Download size={16} /></button>
              <button className="icon-btn" title="History" onClick={() => setPanel(panel === "history" ? "none" : "history")}><History size={16} /></button>
              <button className="icon-btn" title={state.settings.theme === "black" ? "White palette" : "Black palette"} onClick={() => invoke("update-settings", { theme: state.settings.theme === "black" ? "white" : "black", accent: state.settings.theme === "black" ? "#111111" : "#ffffff" })}>{state.settings.theme === "black" ? <Sun size={16} /> : <Moon size={16} />}</button>
              <button className={`icon-btn ${panel === "ai" ? "active" : ""}`} title="Muse AI" onClick={toggleAi}><Sparkles size={16} /></button>
              <button className={`icon-btn ${state.settings.premium ? "premium-on" : ""}`} title="Aether Premium" onClick={() => setPanel(panel === "premium" ? "none" : "premium")}><Crown size={16} /></button>
              <button className="icon-btn" title="Command palette" onClick={() => setPalette(true)}><Command size={16} /></button>
              {state.settings.verticalTabs && <WindowControls />}
            </div>
            {activeTab.loading && <div className="load-bar" />}
          </header>

          {state.settings.bookmarksBar && (
            <div className="bookmarks-bar">
              {state.bookmarks.slice(0, 14).map((b) => (
                <button key={b.id} onClick={() => go(b.url)}>{b.favicon && <img src={b.favicon} alt="" />}{b.title}</button>
              ))}
              {!state.bookmarks.length && <span>Bookmarks will appear here</span>}
            </div>
          )}
        </div>

        <section className="content">
          {isNewTab && (
            <div className="newtab">
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", bounce: .18, duration: .7 }} className="hero">
                <p className="eyebrow">Aether</p>
                <h1>{clock.getHours() < 12 ? "Good morning" : clock.getHours() < 18 ? "Good afternoon" : "Good evening"}</h1>
                <p className="date">{clock.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })} · {clock.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
                <form className="hero-search" onSubmit={(e) => { e.preventDefault(); go(omnibox) }}>
                  <Search size={19} />
                  <input value={omnibox} onChange={(e) => setOmnibox(e.target.value)} placeholder="Search the web, enter a site, or paste a .onion address" autoFocus />
                  <kbd>Enter</kbd>
                </form>
                <div className="shortcuts">
                  {SHORTCUTS.map((s, i) => (
                    <motion.button key={s.name} initial={{ opacity: 0, y: 14, scale: .94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", bounce: .32, duration: .55, delay: .04 * i }}
                      whileHover={{ y: -4, scale: 1.04 }} whileTap={{ scale: .96 }}
                      onClick={() => go(s.url)}>
                      <span className="fav-tile"><b>{s.name[0]}</b></span>{s.name}
                    </motion.button>
                  ))}
                </div>
                <div className="start-grid">
                  <div className="start-card">
                    <h4><ShieldCheck size={15} /> Privacy report</h4>
                    <strong className="big-num">{state.tabs.reduce((n, t) => n + (t.blocked || 0), 0)}</strong>
                    <p>ads & trackers blocked this session. You never saw them.</p>
                  </div>
                  <div className="start-card">
                    <h4><Gauge size={15} /> Performance</h4>
                    <strong className="big-num">{state.tabs.filter((t) => t.hibernated).length}/{state.tabs.length}</strong>
                    <p>tabs hibernated to save memory & battery. Preconnect warms sites while you type.</p>
                  </div>
                  <div className="start-card">
                    <h4><Clock3 size={15} /> Continue</h4>
                    {state.history.slice(0, 3).map((h) => (
                      <button key={h.id} className="continue-row" onClick={() => go(h.url)}>{h.favicon && <img src={h.favicon} alt="" />}<span>{h.title}</span></button>
                    ))}
                    {!state.history.length && <p>Your recent pages will appear here.</p>}
                  </div>
                </div>
                <div className="mode-cards">
                  {(Object.keys(MODE_META) as Mode[]).map((mode) => {
                    const Icon = MODE_META[mode].icon
                    return (
                      <button key={mode} className={activeTab.mode === mode ? "active" : ""}
                        onClick={() => invoke("set-tab-mode", { mode })}>
                        <Icon size={20} /><strong>{MODE_META[mode].label}</strong><small>{MODE_META[mode].hint}</small>
                        {mode === "tor" && <em>{state.torStatus}</em>}
                        {mode === "vpn" && <em>{state.vpnStatus}</em>}
                      </button>
                    )
                  })}
                </div>
                <div className="privacy-strip">
                  <span><ShieldCheck size={15} /> Tracker shield {state.settings.shield ? "on" : "off"}</span>
                  <span><Lock size={15} /> HTTPS upgrade {state.settings.httpsUpgrade ? "on" : "off"}</span>
                  <span><Zap size={15} /> {state.tabs.filter((t) => t.hibernated).length} tabs hibernated</span>
                </div>
              </motion.div>
            </div>
          )}
          {state.splitTabId && <div className="split-divider" />}
        </section>

        {findOpen && (
          <div ref={findBarRef} className="find-bar">
            <Search size={15} />
            <input autoFocus value={findText} placeholder="Find in page"
              onChange={(e) => { setFindText(e.target.value); invoke("find", { text: e.target.value }) }}
              onKeyDown={(e) => { if (e.key === "Enter") invoke("find", { text: findText, findNext: true }); if (e.key === "Escape") { setFindOpen(false); invoke("stop-find") } }} />
            <button onClick={() => invoke("find", { text: findText, forward: false, findNext: true })}>Prev</button>
            <button onClick={() => invoke("find", { text: findText, findNext: true })}>Next</button>
            <button className="icon-btn" onClick={() => { setFindOpen(false); invoke("stop-find") }}><X size={15} /></button>
          </div>
        )}
      </main>

      <AnimatePresence>
        {panel !== "none" && (
          <motion.aside ref={panelRef} className={`panel ${panel === "ai" ? "ai-panel" : ""}`} initial={{ x: 380, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 380, opacity: 0 }} transition={{ type: "spring", bounce: .12, duration: .5 }}>
            <div className="panel-head">
              <strong>{panel === "ai" ? "Muse AI" : panel[0].toUpperCase() + panel.slice(1)}</strong>
              <button className="icon-btn" onClick={() => { if (panel === "ai") invoke("toggle-ai", { open: false }); setPanel("none") }}><X size={16} /></button>
            </div>
            {panel === "history" && (
              <div className="panel-body">
                <button className="danger-btn" onClick={() => invoke("clear-history")}><Trash2 size={14} /> Clear history</button>
                {state.history.map((h) => (
                  <div className="list-row" key={h.id}>
                    <button onClick={() => go(h.url)}>{h.favicon ? <img src={h.favicon} alt="" /> : <Clock3 size={15} />}<span><strong>{h.title}</strong><small>{h.url}</small></span></button>
                    <button className="icon-btn tiny" onClick={() => invoke("remove-history", { id: h.id })}><X size={13} /></button>
                  </div>
                ))}
                {!state.history.length && <p className="empty">No history yet. Private and Tor tabs are never saved here.</p>}
              </div>
            )}
            {panel === "bookmarks" && (
              <div className="panel-body">
                {state.bookmarks.map((b) => (
                  <div className="list-row" key={b.id}>
                    <button onClick={() => go(b.url)}><Bookmark size={15} /><span><strong>{b.title}</strong><small>{b.url}</small></span></button>
                    <button className="icon-btn tiny" onClick={() => invoke("remove-bookmark", { id: b.id })}><X size={13} /></button>
                  </div>
                ))}
                {!state.bookmarks.length && <p className="empty">Press Ctrl+D or the star to bookmark a page.</p>}
              </div>
            )}
            {panel === "downloads" && (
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
            )}
            {panel === "notes" && (
              <div className="panel-body">
                <textarea className="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Private local notes…" />
                <p className="empty">Stored only on this device.</p>
              </div>
            )}
            {panel === "shield" && (
              <div className="panel-body shield-panel">
                <div className="score">{Math.max(40, 100 - activeTab.blocked * 2)}<small>privacy score</small></div>
                <Row label="Site" value={hostOf(activeTab.url)} />
                <Row label="Mode" value={MODE_META[activeTab.mode].label} />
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
            )}
            {panel === "ai" && (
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
            )}
            {panel === "premium" && <PremiumPanel state={state} />}
            {panel === "settings" && <SettingsPanel state={state} />}
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {palette && (
          <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPalette(false)}>
            <motion.div className="palette" initial={{ y: -16, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -16, scale: .98 }} onClick={(e) => e.stopPropagation()}>
              <div className="palette-input"><Command size={18} /><input autoFocus value={paletteQuery} onChange={(e) => setPaletteQuery(e.target.value)} placeholder="Type a command or tab…" /></div>
              <div className="palette-list">
                {commands.slice(0, 12).map((c) => (
                  <button key={c.label} onClick={() => { setPalette(false); setPaletteQuery(""); c.run() }}>
                    <span>{c.label}</span><kbd>{c.hint}</kbd>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {state.reader && (
          <motion.div className="reader" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}>
            <button className="icon-btn reader-close" onClick={() => invoke("close-reader")}><X size={18} /></button>
            <article><p>{hostOf(state.reader.url)}</p><h1>{state.reader.title}</h1><pre>{state.reader.text}</pre></article>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {state.notice && (
          <motion.button ref={toastRef} className="toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
            onClick={() => invoke("dismiss-notice")}>{state.notice}</motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

function WindowControls() {
  return (
    <div className="window-controls no-drag">
      <button onClick={() => invoke("window", { op: "minimize" })} aria-label="Minimize"><Minus size={15} /></button>
      <button onClick={() => invoke("window", { op: "maximize" })} aria-label="Maximize"><Square size={12} /></button>
      <button className="close" onClick={() => invoke("window", { op: "close" })} aria-label="Close"><X size={15} /></button>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="info-row"><span>{label}</span><strong>{value}</strong></div>
}

function SettingsPanel({ state }: { state: BrowserState }) {
  const s = state.settings
  const update = (patch: Partial<typeof s>) => invoke("update-settings", patch)
  const Toggle = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
    <label className="toggle-row"><span>{label}</span>
      <button className={`toggle ${value ? "on" : ""}`} onClick={() => onChange(!value)}><span /></button>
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
          <button className="icon-btn tiny" onClick={() => update({ extensions: s.extensions.filter((e) => e !== extPath) })}><X size={13} /></button>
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
      <div className="field">Colour palette
        <div className="palette-options">
          <button className={s.theme === "black" ? "active" : ""} onClick={() => update({ theme: "black", accent: "#ffffff" })}>
            <span className="swatch black"><i /><i /><i /></span><strong>Black</strong><small>Graphite chrome, white actions</small>
          </button>
          <button className={s.theme === "white" ? "active" : ""} onClick={() => update({ theme: "white", accent: "#111111" })}>
            <span className="swatch white"><i /><i /><i /></span><strong>White</strong><small>Paper chrome, black actions</small>
          </button>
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
      <p className="hint">Aether 6.0 · Chromium engine · Shields, Tor, free VPN and Muse AI built in.</p>
    </div>
  )
}

function PremiumPanel({ state }: { state: BrowserState }) {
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
