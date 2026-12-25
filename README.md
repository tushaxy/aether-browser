<div align="center">

# Aether Browser

### A calm, Windows-first Chromium browser with per-tab privacy modes, Aether Shield, Tor/VPN controls, and Muse AI.

**Standard · Private · VPN · Tor** — side by side, in one window.

</div>

---

## Overview

Aether Browser combines real Chromium rendering (`Electron` + `WebContentsView`) with a restrained, top-tab desktop interface, built-in tracker/ad filtering, isolated per-tab privacy sessions, and a right-side AI companion (**Muse**) under explicit user control.

- **Real Chromium compatibility:** Each tab runs in a sandboxed `WebContentsView` (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`) with modern web, media, and download support.
- **Top tabs & Safari-inspired restraint:** Pill tabs across the top (or optional vertical sidebar), drag-and-drop reordering, tab context menus, split view, reader mode, find-in-page match counts, and `Light` / `Dark` / `System` themes.
- **Aether Shield:** `@ghostery/adblocker-electron` (EasyList, EasyPrivacy, uBlock filters cached locally) + per-site allow/block exceptions, breakage diagnostics, and HTTPS upgrade.
- **Per-tab privacy routing:** Isolated partitions for `Standard`, `Private` (in-memory), `Tor` (in-memory, WebRTC UDP disabled, fail-closed until `check.torproject.org` verification), and `VPN` (Cloudflare WARP or imported WireGuard `.conf` via `sing-box`, or custom proxy — fail-closed).
- **Muse AI companion:** Collapsible, resizable right-side assistant supporting local **Ollama** (zero API cost), **OpenAI-compatible**, and **Google Gemini** providers with streaming, prompt-injection delimiters, encrypted key storage (`safeStorage`), and explicit confirmation before browser actions.

---

## Feature Status Matrix

| Area | Status | Notes |
|---|---|---|
| Multi-tab top bar, drag reorder, context menu, split view, restore closed | **Working** | Tested in Vitest + Electron smoke test |
| Themes (`Dark` / `Light` / `System`) + website `color-scheme` hint | **Working** | Standards-based CSS `color-scheme`; sites without dark CSS keep defaults |
| Downloads manager (search, filter, ETA, pause/resume/cancel/retry, dangerous-file warning) | **Working** | Unique filename deduplication & optional Save As prompt |
| Bookmarks (bar, HTML import/export), History, Workspaces | **Working** | Private/Tor tabs never write to history |
| Aether Shield (network + cosmetic + popups + per-site exceptions) | **Working** | First-party/server-stitched ads cannot always be removed; no DRM bypass |
| Tor mode (bundled Tor Expert Bundle, bridges, `NEWNYM`, verified route) | **Partial** | Requires `scripts/fetch-vendor.ps1` (or external Tor); not equivalent to hardened Tor Browser |
| VPN mode (Cloudflare WARP / WireGuard `.conf` via `sing-box` / custom proxy) | **Partial** | Requires `scripts/fetch-vendor.ps1` or custom `.conf`/proxy; browser-scoped, not device-wide OS VPN |
| Muse AI right-side companion | **Working** | Requires local Ollama or user-provided OpenAI/Gemini API key |
| Unpacked Chromium extensions & manifest-aware Web Apps (PWAs) | **Partial** | Supports unpacked MV2/MV3 extensions supported by Electron; no Chrome Web Store install |
| Code signing & auto-update infrastructure | **Planned** | Unsigned Windows build via `npm run dist:win` |

---

## Build & Run from Source (Windows)

```powershell
git clone https://github.com/tushaxy/aether-browser.git
cd aether-browser
npm install
# Optional: download Tor Expert Bundle + sing-box binaries for local Tor & WireGuard/WARP VPN
powershell -ExecutionPolicy Bypass -File .\scripts\fetch-vendor.ps1
npm test
npm run typecheck
npm run build
npm start
```

For Windows NSIS installer packaging:

```powershell
npm run dist:win
```

---

## Architecture

```mermaid
flowchart LR
    subgraph Chrome["Renderer Shell (React 19 + TypeScript)"]
        Tabs["Top Tab Strip + Omnibox"]
        Panels["Lazy Side Panels (Downloads, Shield, Network, Settings, Muse)"]
    end
    subgraph Main["Main Process (Electron)"]
        IPC["Validated IPC (aether:invoke)"]
        Views["WebContentsView Manager + Tab State"]
        Shield["Aether Shield (Ghostery Adblocker + Exceptions)"]
        Net["Tor Daemon + sing-box WireGuard + safeStorage"]
    end
    Chrome --> IPC --> Views
    Shield -.-> Views
    Net -.-> Views
```

- **Security boundaries:** Web pages never receive Node.js or IPC access; `aether:invoke` validates sender frame and action payloads; `normalizeInput` and `will-navigate` block unsafe schemes (`javascript:`, `file:`, `data:`); API keys and WARP private keys are encrypted via Electron `safeStorage` when available.
- **Documentation:**
  - [Engineering Audit](docs/ENGINEERING_AUDIT.md)
  - [Performance Measurements](docs/PERFORMANCE.md)
  - [Changelog](CHANGELOG.md)
  - [Contributing Guide](CONTRIBUTING.md)

---

## Privacy & Limitations

- Aether never marks Tor or VPN as **Connected** until the tunnel is established and verified. If `vendor/` binaries are not installed, modes report **Off / Not configured** honestly.
- **Tor mode** isolates storage in memory and disables non-proxied WebRTC UDP, but it is **not** equivalent to the hardened Tor Browser against advanced browser fingerprinting.
- **VPN mode** tunnels browser tabs through `sing-box` (or a configured proxy); it is not a device-wide OS VPN driver.
- **Network latency:** Browser startup and UI overhead are measured in [docs/PERFORMANCE.md](docs/PERFORMANCE.md). Remote page load speed depends on DNS, network RTT, congestion, and the destination server.

## License

[MIT](LICENSE) © Tushar Jeswani. Bundled Tor (Tor Project) and sing-box (SagerNet) retain their respective licenses; filter lists belong to their respective maintainers.
