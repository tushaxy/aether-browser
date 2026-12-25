import { describe, expect, it } from "vitest"
import { estimateRemainingSeconds, formatEta, isDangerousDownload } from "../src/main/downloads"
import { parseBookmarksHtml, serializeBookmarksHtml } from "../src/main/bookmarks"
import { getRegistrableSite, isThirdPartyRequest } from "../src/main/security"

describe("Downloads helpers", () => {
  it("flags dangerous Windows executable/script extensions", () => {
    expect(isDangerousDownload("installer.exe")).toBe(true)
    expect(isDangerousDownload("payload.PS1")).toBe(true)
    expect(isDangerousDownload("document.pdf")).toBe(false)
    expect(isDangerousDownload("archive.tar.gz")).toBe(false)
  })

  it("estimates and formats remaining download time", () => {
    expect(estimateRemainingSeconds(500, 1500, 250)).toBe(4)
    expect(formatEta(4)).toBe("4s left")
    expect(formatEta(125)).toBe("2m 5s left")
    expect(estimateRemainingSeconds(100, 1000, 0)).toBeNull()
  })
})

describe("Bookmarks import/export", () => {
  it("round-trips Netscape HTML bookmarks and skips unsafe schemes", () => {
    const html = serializeBookmarksHtml([
      { id: "1", title: "Example & Docs", url: "https://example.com/a?x=1&y=2", favicon: "", createdAt: 1700000000000 },
    ])
    const parsed = parseBookmarksHtml(html + '\n<DT><A HREF="javascript:alert(1)">Bad</A>')
    expect(parsed).toHaveLength(1)
    expect(parsed[0].title).toBe("Example & Docs")
    expect(parsed[0].url).toBe("https://example.com/a?x=1&y=2")
  })
})

describe("Third-party cookie detection", () => {
  it("identifies cross-site requests vs same-site subdomains", () => {
    expect(getRegistrableSite("https://cdn.example.com/a.js")).toBe("example.com")
    expect(isThirdPartyRequest("https://api.example.com/data", "https://www.example.com/home")).toBe(false)
    expect(isThirdPartyRequest("https://tracker.other.net/pixel", "https://www.example.com/home")).toBe(true)
  })
})
