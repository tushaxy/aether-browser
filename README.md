<div align="center">

# AETHER

### The ad-free browser where every tab picks its own privacy level.

**Standard · Private · Free VPN · Tor** — side by side, in one window.
No ads. No popups. No account. No payment. Muse AI built in.

[![Version](https://img.shields.io/badge/version-0.4.0-black?style=flat-square)](https://github.com/tushaxy/aether-browser/releases)
[![Platform](https://img.shields.io/badge/platform-Windows-black?style=flat-square)](#download)
[![License](https://img.shields.io/badge/license-MIT-black?style=flat-square)](LICENSE)
[![Ads](https://img.shields.io/badge/ads-blocked%20by%20default-black?style=flat-square)](#shields--ad-free-by-default)
[![Price](https://img.shields.io/badge/price-free%20forever-black?style=flat-square)](#free-vpn)

</div>

---

## Why Aether?

Every other browser makes you choose: Brave for ad-blocking, Tor Browser for
anonymity, Opera/Proton for a free VPN, Chrome for AI. Aether puts all of it
in **one browser, per tab**:

| | Chrome | Brave | Tor Browser | Opera | **Aether** |
|---|:---:|:---:|:---:|:---:|:---:|
| Ad & tracker blocking built in | — | ✅ | — | ✅ | ✅ |
| YouTube ads skipped | — | ✅ | — | — | ✅ |
| Tor in a tab | — | window | ✅ | — | ✅ **per tab** |
| Free VPN, no account | — | paid | — | account | ✅ |
| Tor + VPN + normal tabs together | — | — | — | — | ✅ |
| AI sidebar | Gemini | Leo | — | Aria | **Muse** |
| Fails closed (no IP leak) | — | — | ✅ | — | ✅ |

## Shields — ad-free by default

The main USP. Real filter lists, on from the first launch, no extension:

- **EasyList + EasyPrivacy + uBlock Origin + annoyance lists**
  (Ghostery engine, cached locally, refreshed weekly)
- Network-level blocking of ads, trackers, fingerprinters
- Cosmetic hiding so pages don't show empty ad boxes
- **Ad popup / popunder blocking** — clicking a link never opens an ad tab
- **YouTube in-stream ad skipper** on top of list blocking
- Blocked count live in the address bar; full report in the Shield panel

## Tor — one click, auto-connects

Tor is **bundled inside Aether** (official Tor Expert Bundle). Switch a tab
to Tor mode and it connects itself with a live bootstrap %, supports
`.onion` sites, and if your network blocks direct Tor it **automatically
retries through obfs4 bridges**. Tor tabs fail closed — they never silently
fall back to your normal connection.

## Free VPN

VPN mode tunnels through **Cloudflare WARP over WireGuard** (bundled
sing-box engine). No account, no payment, no configuration: Aether
registers a free WARP device on first use, auto-connects on VPN tabs, and
verifies the tunnel (`warp=on`) before claiming you're protected. If the
tunnel drops, VPN tabs block instead of leaking. Prefer your own server?
Custom SOCKS5/HTTP gateway is in Settings.

## Muse AI sidebar

Hit the sparkle button and **Muse docks on the right side** of the browser.
Sign in with your Muse account, then use one-tap page actions —
**Summarize · Explain simply · Key facts · Translate to Hindi** — which
grab the current page and hand it to Muse.

## Design

Strict **black and white palettes** only. No purple gradients, no glow, no
glassmorphism, no AI-slop UI. Neutral surfaces, 1px borders, 13px type,
contrast instead of decoration — reference direction from ThinkUI and 21st,
restraint level of Linear / Arc / Raycast. Tabs on top like a normal
browser (vertical tabs optional), workspaces, split view, command palette
(`Ctrl+K`), reader mode, tab hibernation, downloads manager, notes.

## Download

Grab the latest Windows build from
[Releases](https://github.com/tushaxy/aether-browser/releases), unzip, and
run `Aether.exe`. (Unsigned build for now — SmartScreen: *More info →
Run anyway*.)

## Build from source

```powershell
git clone https://github.com/tushaxy/aether-browser.git
cd aether-browser
npm install
powershell -ExecutionPolicy Bypass -File .\scripts\fetch-vendor.ps1  # Tor + sing-box binaries
npm run build
npm start
# Windows installer / portable zip:
npm run dist:win
```

## Architecture

```mermaid
flowchart LR
    subgraph Chrome["Aether chrome (React, black/white)"]
        Tabs["Top tabs"] --- Omni["Omnibox + Shields count"]
        Omni --- Modes["Mode switcher"]
        Modes --- AI["Muse AI dock"]
    end
    subgraph Sessions["Isolated Chromium sessions per mode"]
        S["Standard"] --- P["Private (in-memory)"]
        P --- V["VPN → sing-box → WARP WireGuard"]
        V --- T["Tor → bundled tor → Tor network"]
    end
    Chrome --> Sessions
    Shields["Shields engine<br/>EasyList · uBlock · cosmetic · popups"] -.-> Sessions
```

Electron `WebContentsView` per tab (real Chromium, not iframes), separate
session partition + proxy rules per privacy mode, strict main/renderer
split, sandboxed pages, permissions denied by default, HTTPS upgrade,
certificate errors blocked.

## Roadmap

- [ ] Per-site auto modes (this site always Tor / VPN / Standard)
- [ ] Muse that acts on the page — scroll, click, fill, compare
- [ ] Price-drop / page-change watcher
- [ ] Password manager + passkeys
- [ ] Chrome extension support
- [ ] Code signing + auto-update
- [ ] macOS / Linux builds

## Contributing

Issues and PRs welcome. Design rule: black and white only, no gradients,
no glow. Privacy rule: never fake Tor/VPN status, never leak on failure.

## License

[MIT](LICENSE) © Tushar Jeswani. Bundled Tor (Tor Project) and sing-box
(SagerNet) keep their own licenses; filter lists belong to their authors.

<div align="center">

**Built by [Tushar Jeswani](https://github.com/tushaxy)** · Ad-free by default · Free forever

</div>
