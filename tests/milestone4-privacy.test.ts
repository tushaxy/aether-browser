import { describe, expect, it } from "vitest"
import {
  describeActiveRoute,
  isShieldActiveForUrl,
  parseWireGuardConf,
  toggleHostException,
} from "../src/main/network"

describe("Aether Shield site exceptions", () => {
  it("disables shield for exact or subdomain exception hosts", () => {
    const ex = ["example.com"]
    expect(isShieldActiveForUrl(true, "https://example.com/login", ex)).toBe(false)
    expect(isShieldActiveForUrl(true, "https://sub.example.com/pay", ex)).toBe(false)
    expect(isShieldActiveForUrl(true, "https://other.com/", ex)).toBe(true)
    expect(isShieldActiveForUrl(false, "https://other.com/", ex)).toBe(false)
  })

  it("toggles host exceptions cleanly", () => {
    const added = toggleHostException([], "https://news.ycombinator.com/item?id=1")
    expect(added).toEqual(["news.ycombinator.com"])
    expect(toggleHostException(added, "https://news.ycombinator.com")).toEqual([])
  })
})

describe("WireGuard .conf parser", () => {
  it("parses valid WireGuard configuration files", () => {
    const conf = `
      [Interface]
      PrivateKey = cHJpdmF0ZWtleQ==
      Address = 10.66.66.2/32, fd42:42:42::2/128
      DNS = 1.1.1.1
      MTU = 1380

      [Peer]
      PublicKey = cHVibGlja2V5
      Endpoint = vpn.example.com:51820
      AllowedIPs = 0.0.0.0/0, ::/0
    `
    const parsed = parseWireGuardConf(conf)
    expect(parsed).toEqual({
      privateKey: "cHJpdmF0ZWtleQ==",
      addressV4: "10.66.66.2/32",
      addressV6: "fd42:42:42::2/128",
      dns: "1.1.1.1",
      peerPublicKey: "cHVibGlja2V5",
      presharedKey: undefined,
      endpointHost: "vpn.example.com",
      endpointPort: 51820,
      allowedIps: ["0.0.0.0/0", "::/0"],
      mtu: 1380,
    })
  })

  it("returns null for incomplete WireGuard configs", () => {
    expect(parseWireGuardConf("[Interface]\nAddress = 10.0.0.2/32")).toBeNull()
  })
})

describe("Tor and VPN route description", () => {
  it("never reports protected unless the required tunnel is online", () => {
    expect(describeActiveRoute("tor", "starting", "offline", false).protected).toBe(false)
    expect(describeActiveRoute("vpn", "offline", "unconfigured", false).protected).toBe(false)
    expect(describeActiveRoute("tor", "online", "online", true).label).toBe("Tor over VPN")
    expect(describeActiveRoute("tor", "online", "offline", true).label).toBe("Tor only")
  })
})
