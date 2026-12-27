import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, ChevronDown, Columns2, Command,
  Crown, Download, EyeOff, Globe2, History, Home, Lock, Minus, Moon, MoonStar,
  NotebookPen, Plus, RotateCcw, RotateCw, Search, Settings, Shield, ShieldAlert, ShieldCheck,
  Sparkles, Square, Star, Sun, Volume2, VolumeX, X,
} from "lucide-react"
import type { BrowserState, Mode, TabState } from "./types"
import { NewTabPage } from "./components/NewTabPage"
import type { Panel } from "./components/SidePanels"
import { SoundProvider as HopSoundProvider } from "@/components/hop/hop-sound"

const SidePanelContent = lazy(() => import("./components/SidePanels").then((m) => ({ default: m.SidePanelContent })))
const PayPage = lazy(() => import("./components/PayPage").then((m) => ({ default: m.PayPage })))
const MuseWorkspace = lazy(() => import("./components/MuseWorkspace").then((m) => ({ default: m.MuseWorkspace })))
const UIStudioPanel = lazy(() => import("./components/UIStudioPanel").then((m) => ({ default: m.UIStudioPanel })))

const invoke = (action: string, payload?: unknown) => window.aether.invoke(action, payload)

const MODE_META: Record<Mode, { label: string; hint: string; icon: any }> = {
  standard: { label: "Standard", hint: "Fast, shielded browsing", icon: Globe2 },
  private: { label: "Private", hint: "Nothing saved locally", icon: EyeOff },
  tor: { label: "Tor", hint: "Bundled Tor, auto-connects", icon: MoonStar },
  vpn: { label: "VPN", hint: "Free VPN (Cloudflare WARP)", icon: ShieldCheck },
}

function hostOf(url: string) {
  try { return new URL(url).hostname } catch { return url }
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
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null)
  const [aiWidth, setAiWidth] = useState(400)
  const omniboxRef = useRef<HTMLInputElement>(null)
  const topChromeRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const findBarRef = useRef<HTMLDivElement>(null)
  const aiHeadRef = useRef<HTMLDivElement>(null)
  const suggestionsRef = useRef<HTMLDivElement>(null)
  const toastRef = useRef<HTMLButtonElement>(null)
  const tabsScrollRef = useRef<HTMLDivElement>(null)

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
      if (command === "toggle-ai") setPanel((p) => { const next = p === "ai" ? "none" : "ai"; invoke("toggle-ai", { open: next === "ai" }); return next })
    })
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === "k") { e.preventDefault(); setPalette((v) => !v) }
      else if (mod && k === "l") { e.preventDefault(); omniboxRef.current?.focus(); omniboxRef.current?.select() }
      else if (mod && k === "t" && !e.shiftKey) { e.preventDefault(); invoke("new-tab") }
      else if (mod && e.shiftKey && k === "t") { e.preventDefault(); invoke("reopen-closed") }
      else if (mod && e.shiftKey && k === "n") { e.preventDefault(); invoke("new-tab", { mode: "private" }) }
      else if (mod && k === "f") { e.preventDefault(); setFindOpen(true) }
      else if (mod && k === "d") { e.preventDefault(); invoke("toggle-bookmark") }
      else if (mod && k === "h") { e.preventDefault(); setPanel((p) => p === "history" ? "none" : "history") }
      else if (mod && k === "j") { e.preventDefault(); setPanel((p) => p === "downloads" ? "none" : "downloads") }
      else if (e.key === "Escape") { setPalette(false) }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => { offState(); offUi(); window.removeEventListener("keydown", onKeyDown) }
  }, [])

  const activeTab = state?.tabs.find((t) => t.id === state.activeTabId)
  const workspaceTabs = useMemo(
    () => state?.tabs.filter((t) => t.workspaceId === state.activeWorkspaceId) || [],
    [state],
  )
  const isNewTab = activeTab?.url === "aether://newtab"
  const isPayPage = activeTab?.url === "aether://pay"
  const isMusePage = activeTab?.url === "aether://muse"
  const isStudioPage = activeTab?.url === "aether://studio"
  const isInternalPage = isNewTab || isPayPage || isMusePage || isStudioPage
  const bookmarked = !!activeTab && state?.bookmarks.some((b) => b.url === activeTab.url)

  useEffect(() => {
    if (!omniboxFocused && activeTab) setOmnibox(isNewTab ? "" : activeTab.url)
  }, [activeTab?.url, omniboxFocused, isNewTab])

  useEffect(() => { localStorage.setItem("aether-notes", notes) }, [notes])

  // Warm DNS/TLS while typing a probable domain in the omnibox.
  useEffect(() => {
    if (!omniboxFocused || !omnibox.includes(".")) return
    const t = setTimeout(() => { void invoke("preconnect", { input: omnibox }) }, 220)
    return () => clearTimeout(t)
  }, [omnibox, omniboxFocused])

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
  }, [state?.settings.verticalTabs, state?.settings.bookmarksBar, state?.settings.density, activeTab?.error, panel, aiWidth, findOpen, palette, state?.reader, state?.notice, suggestions.length])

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

  const effectiveTheme = state?.resolvedTheme || (state?.settings.theme === "white" ? "white" : "black")

  useEffect(() => {
    document.documentElement.classList.toggle("dark", effectiveTheme === "black")
  }, [effectiveTheme])

  if (!state || !activeTab) return <div className="boot"><Globe2 size={18} /> Starting Aether…</div>

  const effectiveAccent = state.settings.accent || (effectiveTheme === "white" ? "#111111" : "#f5f5f7")

  const cycleTheme = () => {
    const next = state.settings.theme === "black" ? "white" : state.settings.theme === "white" ? "system" : "black"
    void invoke("update-settings", { theme: next })
  }

  const commands = [
    { label: "New tab", hint: "Ctrl+T", run: () => invoke("new-tab") },
    { label: "New private tab", hint: "Ctrl+Shift+N", run: () => invoke("new-tab", { mode: "private" }) },
    { label: "Reopen closed tab", hint: "Ctrl+Shift+T", run: () => invoke("reopen-closed") },
    { label: "New Tor tab", hint: state.torStatus, run: () => invoke("new-tab", { mode: "tor" }) },
    { label: "New VPN tab", hint: state.vpnStatus, run: () => invoke("new-tab", { mode: "vpn" }) },
    { label: "Split view", hint: "Two pages", run: () => invoke("split") },
    { label: "Reader mode", hint: "Clean text", run: () => invoke("reader") },
    { label: "Screenshot", hint: "Save PNG", run: () => invoke("screenshot") },
    { label: "Picture in picture", hint: "Video", run: () => invoke("picture-in-picture") },
    { label: "History", hint: "Ctrl+H", run: () => setPanel("history") },
    { label: "Bookmarks", hint: "Saved", run: () => setPanel("bookmarks") },
    { label: "Downloads", hint: "Ctrl+J", run: () => setPanel("downloads") },
    { label: "Settings", hint: "Appearance + Privacy", run: () => setPanel("settings") },
    { label: "Aether Pay (UPI & Checkout)", hint: "aether://pay", run: () => { setPanel("none"); go("aether://pay") } },
    { label: "Muse AI Full Workspace", hint: "aether://muse", run: () => { setPanel("none"); go("aether://muse") } },
    { label: "UI Kit Studio", hint: "aether://studio", run: () => { setPanel("none"); go("aether://studio") } },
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
        ? <img src={tab.favicon} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }} />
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
    <MotionConfig reducedMotion={state.settings.lowResourceMode ? "always" : "user"}>
      <HopSoundProvider storageKey="hop-sound" haptics>
        <div className={`shell density-${state.settings.density}${state.settings.lowResourceMode ? " low-resource" : ""}${effectiveTheme === "black" ? " dark" : ""}`} data-theme={effectiveTheme} style={{ ["--accent" as any]: effectiveAccent }}>
        {state.settings.verticalTabs && (
          <aside ref={sidebarRef} className="sidebar">
            <div className="brand drag">
              <div className="logo">A</div>
              <div><strong>Aether</strong><span>{state.torStatus === "online" ? "Tor ready" : state.torStatus === "starting" ? `Tor ${state.torBootstrap}%` : "Privacy browser"}</span></div>
            </div>
            <div className="workspaces">
              {state.workspaces.map((ws) => (
                <button key={ws.id} className={ws.id === state.activeWorkspaceId ? "active" : ""}
                  onClick={() => invoke("activate-workspace", { id: ws.id })} title={ws.name}>
                  <span style={{ background: ws.color }} />{ws.name}
                </button>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); if (newWorkspace.trim()) { invoke("new-workspace", { name: newWorkspace.trim() }); setNewWorkspace("") } }}>
                <input aria-label="New workspace name" value={newWorkspace} onChange={(e) => setNewWorkspace(e.target.value)} placeholder="New workspace" />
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
              <div className="tab-strip drag" data-tauri-drag-region>
                <div className="logo small">A</div>
                <div
                  ref={tabsScrollRef}
                  className="tabs-scroll no-drag"
                  onWheel={(e) => {
                    if (tabsScrollRef.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                      tabsScrollRef.current.scrollLeft += e.deltaY
                    }
                  }}
                >
                  {workspaceTabs.map(tabButton)}
                </div>
                <button type="button" className="icon-btn new-tab-plus no-drag" onClick={() => invoke("new-tab")} aria-label="New tab"><Plus size={16} /></button>
                <div className="spacer" />
                <WindowControls />
              </div>
            )}

            <header className="toolbar drag" data-tauri-drag-region>
              <div className="nav-btns no-drag">
                <button className="icon-btn" disabled={!activeTab.canBack} onClick={() => invoke("back")} aria-label="Back"><ArrowLeft size={17} /></button>
                <button className="icon-btn" disabled={!activeTab.canForward} onClick={() => invoke("forward")} aria-label="Forward"><ArrowRight size={17} /></button>
                <button className="icon-btn" onClick={() => invoke(activeTab.loading ? "stop" : "reload")} aria-label="Reload">
                  {activeTab.loading ? <X size={16} /> : <RotateCw size={16} />}
                </button>
                <button className="icon-btn" onClick={() => invoke("home")} aria-label="Home"><Home size={16} /></button>
                {state.canReopenClosed && (
                  <button className="icon-btn" onClick={() => invoke("reopen-closed")} title="Reopen closed tab (Ctrl+Shift+T)" aria-label="Reopen closed tab">
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>

              <div className="omnibox-wrap no-drag">
                <div className={`omnibox ${omniboxFocused ? "focused" : ""}`}>
                  <button className="site-icon" onClick={() => setPanel(panel === "shield" ? "none" : "shield")} title="Site privacy" aria-label="Site privacy">
                    {activeTab.url.startsWith("https://") ? <Lock size={14} /> : activeTab.mode === "tor" ? <MoonStar size={14} /> : <Globe2 size={14} />}
                  </button>
                  <input
                    ref={omniboxRef} aria-label="Address bar" value={omnibox} spellCheck={false}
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
                <button className="icon-btn" title="Tor & VPN controls" aria-label="Tor and VPN controls" onClick={() => setPanel(panel === "network" ? "none" : "network")}><ShieldAlert size={16} /></button>
                <button className="icon-btn" title="Split view" aria-label="Split view" onClick={() => invoke("split")}><Columns2 size={16} /></button>
                <button className="icon-btn" title="Reader mode" aria-label="Reader mode" onClick={() => invoke("reader")}><BookOpen size={16} /></button>
                <button className="icon-btn" title="Downloads" aria-label="Downloads" onClick={() => setPanel(panel === "downloads" ? "none" : "downloads")}><Download size={16} /></button>
                <button className="icon-btn" title="History" aria-label="History" onClick={() => setPanel(panel === "history" ? "none" : "history")}><History size={16} /></button>
                <button className="icon-btn" title={`Theme: ${state.settings.theme} (click to switch)`} aria-label="Switch theme" onClick={cycleTheme}>
                  {effectiveTheme === "black" ? <Sun size={16} /> : <Moon size={16} />}
                </button>
                <button className={`icon-btn ${panel === "ai" || isMusePage ? "active" : ""}`} title="Muse AI" aria-label="Muse AI" onClick={toggleAi}><Sparkles size={16} /></button>
                <button className={`icon-btn ${state.settings.premium || isPayPage ? "premium-on" : ""}`} title="Aether Pay & Premium" aria-label="Aether Premium" onClick={() => { if (isPayPage) go("aether://newtab"); else { setPanel("none"); go("aether://pay") } }}><Crown size={16} /></button>
                <button className="icon-btn" title="Settings" aria-label="Settings" onClick={() => setPanel(panel === "settings" ? "none" : "settings")}><Settings size={16} /></button>
                <button className="icon-btn" title="Command palette" aria-label="Command palette" onClick={() => setPalette(true)}><Command size={16} /></button>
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

            {activeTab.error && !isInternalPage && (
              <div className="tab-error-banner" role="alert">
                <AlertTriangle size={14} />
                <span>Could not load {hostOf(activeTab.url)}: {activeTab.error}</span>
                <button type="button" onClick={() => invoke("reload")}>Retry</button>
              </div>
            )}
          </div>

          <section className="content">
            {isNewTab && (
              <NewTabPage
                state={state}
                activeTab={activeTab}
                omnibox={omnibox}
                setOmnibox={setOmnibox}
                go={go}
                invoke={invoke}
                modeMeta={MODE_META}
              />
            )}
            {isPayPage && (
              <Suspense fallback={<div className="aether-page-canvas"><p className="hint">Loading Aether Pay…</p></div>}>
                <PayPage state={state} invoke={invoke} onBackHome={() => go("aether://newtab")} />
              </Suspense>
            )}
            {isMusePage && (
              <Suspense fallback={<div className="aether-page-canvas"><p className="hint">Loading Muse AI…</p></div>}>
                <MuseWorkspace state={state} activeTab={activeTab} invoke={invoke} onBackHome={() => go("aether://newtab")} />
              </Suspense>
            )}
            {isStudioPage && (
              <Suspense fallback={<div className="aether-page-canvas"><p className="hint">Loading UI Kit Studio…</p></div>}>
                <div className="aether-page-canvas">
                  <div className="mx-auto max-w-[920px]">
                    <UIStudioPanel state={state} invoke={invoke} />
                  </div>
                </div>
              </Suspense>
            )}
            {state.splitTabId && <div className="split-divider" />}
          </section>

          {findOpen && (
            <div ref={findBarRef} className="find-bar">
              <Search size={15} />
              <input autoFocus aria-label="Find in page" value={findText} placeholder="Find in page"
                onChange={(e) => { setFindText(e.target.value); invoke("find", { text: e.target.value }) }}
                onKeyDown={(e) => { if (e.key === "Enter") invoke("find", { text: findText, findNext: true }); if (e.key === "Escape") { setFindOpen(false); invoke("stop-find") } }} />
              {findText && state.findResult && (
                <span className="find-count">
                  {state.findResult.matches > 0 ? `${state.findResult.activeMatchOrdinal}/${state.findResult.matches}` : "0/0"}
                </span>
              )}
              <button onClick={() => invoke("find", { text: findText, forward: false, findNext: true })}>Prev</button>
              <button onClick={() => invoke("find", { text: findText, findNext: true })}>Next</button>
              <button className="icon-btn" aria-label="Close find bar" onClick={() => { setFindOpen(false); invoke("stop-find") }}><X size={15} /></button>
            </div>
          )}
        </main>

        <AnimatePresence>
          {panel !== "none" && (
            <motion.aside
              ref={panelRef}
              className={`panel ${panel === "ai" ? "ai-panel" : ""}`}
              style={panel === "ai" ? { width: aiWidth, flexBasis: aiWidth } : undefined}
              initial={{ x: 380, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 380, opacity: 0 }} transition={{ type: "spring", bounce: .12, duration: .38 }}
            >
              {panel === "ai" && (
                <div
                  className="panel-resizer"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize Muse panel"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    const startX = e.clientX
                    const startW = aiWidth
                    const onMove = (ev: MouseEvent) => {
                      setAiWidth(Math.max(300, Math.min(640, startW + (startX - ev.clientX))))
                    }
                    const onUp = () => {
                      window.removeEventListener("mousemove", onMove)
                      window.removeEventListener("mouseup", onUp)
                    }
                    window.addEventListener("mousemove", onMove)
                    window.addEventListener("mouseup", onUp)
                  }}
                />
              )}
              <div className="panel-head">
                <strong>{panel === "ai" ? "Muse AI" : panel === "uikit" ? "UI Kit Studio" : panel[0].toUpperCase() + panel.slice(1)}</strong>
                <button className="icon-btn" aria-label="Close panel" onClick={() => { if (panel === "ai") invoke("toggle-ai", { open: false }); setPanel("none") }}><X size={16} /></button>
              </div>
              <Suspense fallback={<div className="panel-body"><p className="hint">Loading…</p></div>}>
                <SidePanelContent
                  panel={panel}
                  state={state}
                  activeTab={activeTab}
                  notes={notes}
                  setNotes={setNotes}
                  go={go}
                  invoke={invoke}
                  modeMeta={MODE_META}
                  aiHeadRef={aiHeadRef}
                  setPanel={setPanel}
                />
              </Suspense>
            </motion.aside>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {palette && (
            <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPalette(false)}>
              <motion.div className="palette" initial={{ y: -16, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -16, scale: .98 }} onClick={(e) => e.stopPropagation()}>
                <div className="palette-input"><Command size={18} /><input autoFocus aria-label="Search commands and tabs" value={paletteQuery} onChange={(e) => setPaletteQuery(e.target.value)} placeholder="Type a command or tab…" /></div>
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
              <button className="icon-btn reader-close" aria-label="Close reader mode" onClick={() => invoke("close-reader")}><X size={18} /></button>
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
      </HopSoundProvider>
    </MotionConfig>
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
