import { describe, expect, it } from "vitest"
import * as path from "path"
import {
  isAllowedExternalProtocol,
  isAllowedNavigationUrl,
  isValidIpcAction,
  normalizeInput,
  resolveUniqueDownloadPath,
  sanitizeDownloadFilename,
} from "../src/main/security"

describe("URL normalization & navigation guards", () => {
  it("normalizes empty input and internal newtab", () => {
    expect(normalizeInput("", "duckduckgo")).toBe("aether://newtab")
    expect(normalizeInput("  aether://newtab  ", "google")).toBe("aether://newtab")
  })

  it("adds https:// to domains and http:// to .onion", () => {
    expect(normalizeInput("example.com/path?a=1", "duckduckgo")).toBe("https://example.com/path?a=1")
    expect(normalizeInput("duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion", "duckduckgo")).toBe(
      "http://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion",
    )
    expect(normalizeInput("localhost:3000", "duckduckgo")).toBe("http://localhost:3000")
  })

  it("falls back to selected search engine for queries", () => {
    expect(normalizeInput("electron webcontentsview", "duckduckgo")).toBe(
      "https://duckduckgo.com/?q=electron%20webcontentsview",
    )
    expect(normalizeInput("javascript:alert(1)", "google")).toBe(
      "https://www.google.com/search?q=javascript%3Aalert(1)",
    )
  })

  it("rejects dangerous schemes in isAllowedNavigationUrl", () => {
    expect(isAllowedNavigationUrl("https://example.com")).toBe(true)
    expect(isAllowedNavigationUrl("http://localhost:5173")).toBe(true)
    expect(isAllowedNavigationUrl("aether://newtab")).toBe(true)
    expect(isAllowedNavigationUrl("view-source:https://example.com")).toBe(true)

    expect(isAllowedNavigationUrl("javascript:alert(1)")).toBe(false)
    expect(isAllowedNavigationUrl("file:///C:/Windows/win.ini")).toBe(false)
    expect(isAllowedNavigationUrl("data:text/html,<script>alert(1)</script>")).toBe(false)
    expect(isAllowedNavigationUrl("vbscript:msgbox(1)")).toBe(false)
  })

  it("validates external protocols strictly", () => {
    expect(isAllowedExternalProtocol("mailto:user@example.com")).toBe(true)
    expect(isAllowedExternalProtocol("tel:+1234567890")).toBe(true)
    expect(isAllowedExternalProtocol("sms:+1234567890")).toBe(true)
    expect(isAllowedExternalProtocol("ms-msdt:/id")).toBe(false)
    expect(isAllowedExternalProtocol("file:///C:/cmd.exe")).toBe(false)
  })
})

describe("Download filename sanitization & deduplication", () => {
  it("strips path traversal and Windows-illegal characters", () => {
    expect(sanitizeDownloadFilename("../../evil.exe")).toBe("evil.exe")
    expect(sanitizeDownloadFilename("..\\..\\Users\\test\\bad:file*?.pdf")).toBe("bad_file__.pdf")
    expect(sanitizeDownloadFilename("")).toBe("download")
    expect(sanitizeDownloadFilename("CON")).toBe("_CON")
  })

  it("appends (1), (2) when target path already exists", () => {
    const existing = new Set([
      path.join("C:\\Downloads", "report.pdf"),
      path.join("C:\\Downloads", "report (1).pdf"),
    ])
    const chosen = resolveUniqueDownloadPath("C:\\Downloads", "report.pdf", (p) => existing.has(p))
    expect(chosen).toBe(path.join("C:\\Downloads", "report (2).pdf"))
  })
})

describe("IPC action validation", () => {
  it("allows known actions with valid payloads and rejects unknown/malformed actions", () => {
    expect(isValidIpcAction("new-tab", { mode: "tor" })).toBe(true)
    expect(isValidIpcAction("new-tab", { mode: "evil" })).toBe(false)
    expect(isValidIpcAction("navigate", { input: "https://example.com" })).toBe(true)
    expect(isValidIpcAction("navigate", { input: 123 })).toBe(false)
    expect(isValidIpcAction("eval-shell", { cmd: "calc" })).toBe(false)
    expect(isValidIpcAction("window", { op: "minimize" })).toBe(true)
    expect(isValidIpcAction("window", { op: "exec" })).toBe(false)
  })
})
