import type { Mode } from "./security"

export interface WireGuardConfig {
  privateKey: string
  addressV4: string
  addressV6?: string
  dns?: string
  peerPublicKey: string
  presharedKey?: string
  endpointHost: string
  endpointPort: number
  allowedIps: string[]
  mtu: number
}

export function hostFromUrl(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase()
  } catch {
    return ""
  }
}

const YT_AD_HOST_SUFFIXES = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "imasdk.googleapis.com",
  "2mdn.net",
]

export function isYouTubeJsonNoopRequest(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    const host = u.hostname.toLowerCase()
    const isYtHost = /(^|\.)youtube(-nocookie)?\.com$/.test(host) || host === "youtu.be"
    return isYtHost && /^\/(youtubei\/v1\/player\/ad_break|get_midroll_info|api\/stats\/ads|ptracking|pagead\/adview)/.test(u.pathname)
  } catch {
    return false
  }
}

export function isYouTubeAdRequest(rawUrl: string, sourceUrl = ""): boolean {
  try {
    const u = new URL(rawUrl)
    const host = u.hostname.toLowerCase()
    if (YT_AD_HOST_SUFFIXES.some((s) => host === s || host.endsWith("." + s))) {
      return true
    }
    const isYtHost = /(^|\.)youtube(-nocookie)?\.com$/.test(host) || host === "youtu.be"
    if (isYtHost && /^\/(pagead\/|api\/stats\/ads|ptracking|get_midroll_info|youtubei\/v1\/player\/ad_break)/.test(u.pathname)) {
      return true
    }
    if (host.endsWith(".googlevideo.com") && u.pathname.startsWith("/videoplayback")) {
      if (u.searchParams.has("oad") || u.searchParams.has("adformat") || u.searchParams.has("ad_type")) {
        return true
      }
      if (sourceUrl && /doubleclick|pagead/i.test(sourceUrl)) return true
    }
    return false
  } catch {
    return false
  }
}

export function isShieldActiveForUrl(globalShield: boolean, rawUrl: string, exceptions: string[]): boolean {
  if (!globalShield) return false
  const host = hostFromUrl(rawUrl)
  if (!host) return true
  return !exceptions.some((ex) => {
    const clean = ex.trim().toLowerCase()
    return clean && (host === clean || host.endsWith("." + clean))
  })
}

export function toggleHostException(exceptions: string[], rawUrl: string): string[] {
  const host = hostFromUrl(rawUrl)
  if (!host) return exceptions
  if (exceptions.includes(host)) return exceptions.filter((e) => e !== host)
  return [...exceptions, host]
}

export function parseWireGuardConf(raw: string): WireGuardConfig | null {
  let section = ""
  const iface: Record<string, string> = {}
  const peer: Record<string, string> = {}

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim()
    if (!line) continue
    if (/^\[(.+)\]$/.test(line)) {
      section = line.slice(1, -1).trim().toLowerCase()
      continue
    }
    const eq = line.indexOf("=")
    if (eq < 0) continue
    const key = line.slice(0, eq).trim().toLowerCase()
    const val = line.slice(eq + 1).trim()
    if (section === "interface") iface[key] = val
    if (section === "peer") peer[key] = val
  }

  if (!iface.privatekey || !iface.address || !peer.publickey || !peer.endpoint) return null

  const addresses = iface.address.split(",").map((s) => s.trim()).filter(Boolean)
  const addressV4 = addresses.find((a) => !a.includes(":")) || addresses[0]
  const addressV6 = addresses.find((a) => a.includes(":"))

  // Parse IPv4 host:port or [IPv6]:port
  let endpointHost = peer.endpoint
  let endpointPort = 51820
  const bracketMatch = peer.endpoint.match(/^\[([^\]]+)\]:(\d+)$/)
  if (bracketMatch) {
    endpointHost = bracketMatch[1]
    endpointPort = Number(bracketMatch[2])
  } else {
    const lastColon = peer.endpoint.lastIndexOf(":")
    if (lastColon > 0) {
      endpointHost = peer.endpoint.slice(0, lastColon)
      endpointPort = Number(peer.endpoint.slice(lastColon + 1)) || 51820
    }
  }

  const allowedIps = (peer.allowedips || "0.0.0.0/0,::/0")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  return {
    privateKey: iface.privatekey,
    addressV4: addressV4.includes("/") ? addressV4 : `${addressV4}/32`,
    addressV6: addressV6 ? (addressV6.includes("/") ? addressV6 : `${addressV6}/128`) : undefined,
    dns: iface.dns ? iface.dns.split(",")[0].trim() : "1.1.1.1",
    peerPublicKey: peer.publickey,
    presharedKey: peer.presharedkey,
    endpointHost,
    endpointPort,
    allowedIps,
    mtu: Number(iface.mtu) || 1280,
  }
}

export function describeActiveRoute(
  mode: Mode,
  torStatus: string,
  vpnStatus: string,
  torOverVpn: boolean,
): { label: string; protected: boolean; detail: string } {
  if (mode === "tor") {
    if (torStatus !== "online") {
      return { label: "Tor (Fail-closed)", protected: false, detail: `Tor is ${torStatus}; traffic blocked until verified.` }
    }
    if (torOverVpn && vpnStatus === "online") {
      return { label: "Tor over VPN", protected: true, detail: "Browser -> Tor -> Verified VPN tunnel" }
    }
    return { label: "Tor only", protected: true, detail: "Browser -> Tor network (isolated in-memory session)" }
  }
  if (mode === "vpn") {
    if (vpnStatus !== "online") {
      return { label: "VPN (Fail-closed)", protected: false, detail: `VPN is ${vpnStatus}; traffic blocked until verified.` }
    }
    return { label: "VPN only", protected: true, detail: "Browser -> Verified VPN tunnel (WebRTC UDP disabled)" }
  }
  if (mode === "private") {
    return { label: "Private (Direct)", protected: true, detail: "In-memory storage; uses OS network connection" }
  }
  return { label: "Standard (Direct)", protected: true, detail: "Uses OS network connection with Aether Shield" }
}
