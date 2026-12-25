const DANGEROUS_EXTENSIONS = new Set([
  ".exe", ".msi", ".bat", ".cmd", ".ps1", ".vbs", ".vbe",
  ".js", ".jse", ".wsf", ".wsh", ".scr", ".hta", ".jar", ".lnk", ".reg", ".com",
])

export function isDangerousDownload(filename: string): boolean {
  const lower = filename.trim().toLowerCase()
  const idx = lower.lastIndexOf(".")
  if (idx < 0) return false
  return DANGEROUS_EXTENSIONS.has(lower.slice(idx))
}

export function estimateRemainingSeconds(received: number, total: number, speedBytesPerSec?: number): number | null {
  if (!speedBytesPerSec || speedBytesPerSec <= 0 || total <= 0 || received >= total) return null
  return Math.ceil((total - received) / speedBytesPerSec)
}

export function formatEta(seconds: number | null): string {
  if (seconds === null) return ""
  if (seconds < 60) return `${seconds}s left`
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  if (mins < 60) return `${mins}m ${secs}s left`
  const hrs = Math.floor(mins / 60)
  return `${hrs}h ${mins % 60}m left`
}
