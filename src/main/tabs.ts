import { randomUUID } from "crypto"
import type { Mode } from "./security"

export interface TabState {
  id: string
  url: string
  title: string
  favicon: string
  loading: boolean
  canBack: boolean
  canForward: boolean
  pinned: boolean
  muted: boolean
  audible: boolean
  mode: Mode
  workspaceId: string
  hibernated: boolean
  blocked: number
  zoom: number
  error?: string
  pwaEligible?: { name: string; startUrl: string; manifestUrl: string }
  createdAt: number
  lastActiveAt: number
}

const INTERNAL_TITLES: Record<string, string> = {
  "aether://newtab": "New Tab",
  "aether://pay": "Aether Pay",
  "aether://muse": "Muse AI",
  "aether://studio": "UI Studio",
}

export function makeTab(url: string, mode: Mode, workspaceId: string): TabState {
  return {
    id: randomUUID(),
    url,
    title: INTERNAL_TITLES[url] || url,
    favicon: "",
    loading: false,
    canBack: false,
    canForward: false,
    pinned: false,
    muted: false,
    audible: false,
    mode,
    workspaceId,
    hibernated: false,
    blocked: 0,
    zoom: 1,
    createdAt: Date.now(),
    lastActiveAt: Date.now(),
  }
}

export function createTabInList(tabs: TabState[], tab: TabState, afterTabId?: string): TabState[] {
  const next = [...tabs]
  if (afterTabId) {
    const idx = next.findIndex((t) => t.id === afterTabId)
    if (idx >= 0) {
      next.splice(idx + 1, 0, tab)
      return next
    }
  }
  next.push(tab)
  return next
}

export function closeTabInList(
  tabs: TabState[],
  id: string,
  activeTabId: string,
  activeWorkspaceId: string,
): { tabs: TabState[]; closed?: TabState; nextActiveId: string } {
  const next = [...tabs]
  const index = next.findIndex((t) => t.id === id)
  if (index < 0) return { tabs: next, nextActiveId: activeTabId }
  const [tab] = next.splice(index, 1)
  const closed = tab.mode !== "private" && tab.mode !== "tor" ? tab : undefined

  if (!next.length) {
    const fresh = makeTab("aether://newtab", "standard", activeWorkspaceId)
    return { tabs: [fresh], closed, nextActiveId: fresh.id }
  }

  if (activeTabId === id) {
    const sameWs = next.filter((t) => t.workspaceId === tab.workspaceId)
    const fallback = sameWs.length ? sameWs[Math.min(index, sameWs.length - 1)] || sameWs[sameWs.length - 1] : next[Math.min(index, next.length - 1)]
    return { tabs: next, closed, nextActiveId: fallback.id }
  }

  return { tabs: next, closed, nextActiveId: activeTabId }
}

export function reorderTabInList(tabs: TabState[], fromId: string, toId: string): TabState[] {
  if (fromId === toId) return tabs
  const fromIdx = tabs.findIndex((t) => t.id === fromId)
  const toIdx = tabs.findIndex((t) => t.id === toId)
  if (fromIdx < 0 || toIdx < 0) return tabs
  const next = [...tabs]
  const [moved] = next.splice(fromIdx, 1)
  next.splice(toIdx, 0, moved)
  return next
}

export function cycleTabId(tabs: TabState[], activeTabId: string, workspaceId: string, delta: 1 | -1): string | null {
  const wsTabs = tabs.filter((t) => t.workspaceId === workspaceId)
  const pool = wsTabs.length ? wsTabs : tabs
  if (!pool.length) return null
  const idx = pool.findIndex((t) => t.id === activeTabId)
  const base = idx < 0 ? 0 : idx
  return pool[(base + delta + pool.length) % pool.length].id
}

export function closeOtherTabsInList(
  tabs: TabState[],
  keepId: string,
  workspaceId: string,
): { tabs: TabState[]; closed: TabState[] } {
  const kept: TabState[] = []
  const closed: TabState[] = []
  for (const t of tabs) {
    if (t.workspaceId !== workspaceId || t.id === keepId || t.pinned) {
      kept.push(t)
    } else if (t.mode !== "private" && t.mode !== "tor") {
      closed.push(t)
    }
  }
  return { tabs: kept, closed }
}

export function closeTabsToRightInList(
  tabs: TabState[],
  anchorId: string,
  workspaceId: string,
): { tabs: TabState[]; closed: TabState[] } {
  let seenAnchor = false
  const kept: TabState[] = []
  const closed: TabState[] = []
  for (const t of tabs) {
    if (t.id === anchorId) {
      seenAnchor = true
      kept.push(t)
      continue
    }
    if (seenAnchor && t.workspaceId === workspaceId && !t.pinned) {
      if (t.mode !== "private" && t.mode !== "tor") closed.push(t)
    } else {
      kept.push(t)
    }
  }
  return { tabs: kept, closed }
}
