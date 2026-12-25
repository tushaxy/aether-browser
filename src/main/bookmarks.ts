import { randomUUID } from "crypto"

export interface BookmarkEntry {
  id: string
  title: string
  url: string
  favicon: string
  createdAt: number
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function unescapeHtml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
}

export function serializeBookmarksHtml(bookmarks: BookmarkEntry[]): string {
  const lines = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    "<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">",
    "<TITLE>Aether Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>",
  ]
  for (const b of bookmarks) {
    const addDate = Math.floor((b.createdAt || Date.now()) / 1000)
    lines.push(`    <DT><A HREF="${escapeHtml(b.url)}" ADD_DATE="${addDate}">${escapeHtml(b.title || b.url)}</A>`)
  }
  lines.push("</DL><p>")
  return lines.join("\n")
}

export function parseBookmarksHtml(html: string): BookmarkEntry[] {
  const entries: BookmarkEntry[] = []
  const re = /<A\b[^>]*HREF="([^"]+)"[^>]*>([\s\S]*?)<\/A>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) !== null) {
    const url = unescapeHtml(match[1]).trim()
    if (!/^https?:\/\//i.test(url)) continue
    const rawTitle = unescapeHtml(match[2].replace(/<[^>]+>/g, "")).trim()
    entries.push({
      id: randomUUID(),
      title: rawTitle || url,
      url,
      favicon: "",
      createdAt: Date.now(),
    })
  }
  return entries
}
