import { describe, expect, it } from "vitest"
import {
  closeOtherTabsInList,
  closeTabInList,
  createTabInList,
  cycleTabId,
  makeTab,
  reorderTabInList,
} from "../src/main/tabs"

describe("Tab lifecycle state operations", () => {
  it("supports creating multiple tabs repeatedly", () => {
    const t1 = makeTab("aether://newtab", "standard", "personal")
    const t2 = makeTab("https://example.com", "standard", "personal")
    const t3 = makeTab("https://mozilla.org", "tor", "personal")

    let list = [t1]
    list = createTabInList(list, t2)
    list = createTabInList(list, t3)

    expect(list.map((t) => t.id)).toEqual([t1.id, t2.id, t3.id])
    expect(list[1].url).toBe("https://example.com")
    expect(list[2].mode).toBe("tor")
  })

  it("closes active tab and picks neighbor; creates fresh tab if last tab closed", () => {
    const t1 = makeTab("https://a.test", "standard", "personal")
    const t2 = makeTab("https://b.test", "standard", "personal")
    const r1 = closeTabInList([t1, t2], t1.id, t1.id, "personal")
    expect(r1.tabs.map((t) => t.id)).toEqual([t2.id])
    expect(r1.nextActiveId).toBe(t2.id)
    expect(r1.closed?.id).toBe(t1.id)

    const r2 = closeTabInList(r1.tabs, t2.id, t2.id, "personal")
    expect(r2.tabs).toHaveLength(1)
    expect(r2.tabs[0].url).toBe("aether://newtab")
    expect(r2.nextActiveId).toBe(r2.tabs[0].id)
  })

  it("does not return private or tor tabs in closed history payload", () => {
    const priv = makeTab("https://secret.test", "private", "personal")
    const tor = makeTab("https://onion.test", "tor", "personal")
    const r1 = closeTabInList([priv, tor], priv.id, priv.id, "personal")
    expect(r1.closed).toBeUndefined()
    const r2 = closeTabInList([tor], tor.id, tor.id, "personal")
    expect(r2.closed).toBeUndefined()
  })

  it("reorders tabs cleanly by drag-and-drop", () => {
    const t1 = makeTab("https://1.test", "standard", "personal")
    const t2 = makeTab("https://2.test", "standard", "personal")
    const t3 = makeTab("https://3.test", "standard", "personal")
    const reordered = reorderTabInList([t1, t2, t3], t1.id, t3.id)
    expect(reordered.map((t) => t.id)).toEqual([t2.id, t3.id, t1.id])
  })

  it("cycles tabs within active workspace", () => {
    const t1 = makeTab("https://1.test", "standard", "personal")
    const t2 = makeTab("https://2.test", "standard", "work")
    const t3 = makeTab("https://3.test", "standard", "personal")
    expect(cycleTabId([t1, t2, t3], t1.id, "personal", 1)).toBe(t3.id)
    expect(cycleTabId([t1, t2, t3], t1.id, "personal", -1)).toBe(t3.id)
  })

  it("closes other non-pinned tabs in workspace", () => {
    const p = { ...makeTab("https://pin.test", "standard", "personal"), pinned: true }
    const k = makeTab("https://keep.test", "standard", "personal")
    const x = makeTab("https://drop.test", "standard", "personal")
    const otherWs = makeTab("https://work.test", "standard", "work")

    const res = closeOtherTabsInList([p, k, x, otherWs], k.id, "personal")
    expect(res.tabs.map((t) => t.id)).toEqual([p.id, k.id, otherWs.id])
    expect(res.closed.map((t) => t.id)).toEqual([x.id])
  })
})
