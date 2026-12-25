# Aether Browser — Engineering Audit (Milestone 0 Baseline)

**Audit date:** 2026-12-25  
**Target repository:** `https://github.com/tushaxy/aether-browser.git`  
**Baseline commit:** `ee484e5` (`Aether v6.1.0 — premium UI pass`, `package.json` version `6.1.0`)  
**Baseline checks:**
- `npm run typecheck`: passes (`exit 0`, `tsc -p tsconfig.main.json --noEmit && tsc -p tsconfig.renderer.json --noEmit`)
- `npm run build`: passes (`exit 0`; renderer bundle `dist/renderer/assets/index-BAy-lpVs.js` = `388.88 kB` / gzip `120.56 kB`, CSS `33.04 kB` / gzip `6.79 kB`)
- Automated test suite: **none** (no test runner or test scripts in `package.json`)
- Electron runtime binary: failed on initial `npm install` (partial `node_modules/electron/dist/locales` only, missing `path.txt` and `electron.exe`), resolved by extracting the cached `electron-v35.7.5-win32-x64.zip` and writing `node_modules/electron/path.txt`.
- Baseline Electron smoke test (`AETHER_SMOKE_URL=https://example.com`): passes (`exit 0`, `AETHER_ADBLOCK_READY`, `AETHER_SMOKE_OK Example Domain https://example.com/ {"x":0,"y":100,"width":1440,"height":716} 1 { top: 100, left: 0, right: 0, bottom: 0, overlay: false }`). Visual check of `baseline-smoke.png` confirms top tab strip is clipped slightly (`height: 46px; overflow: hidden` vs `52px` inner height).
- `vendor/` binaries (`tor-win32-x64`, `singbox-win32-x64`): **not present** in a fresh clone (`.gitignore`d, fetched separately via `scripts/fetch-vendor.ps1`).

---

## 1. Existing Architecture

- **Framework & Browser Engine:** Electron `^35.0.0` (Chromium via `WebContentsView`), TypeScript `^5.7.2`, Vite `^6.0.5`, React `19.0.0`, `motion` `^11.15.0`, `lucide-react` `^0.469.0`.
- **Main process (`src/main/main.ts`, 1447 lines):** Monolithic main process managing window creation (`BrowserWindow` with `frame: false`), `WebContentsView` lifecycle per tab, session partitions (`persist:aether-standard`, `aether-private`, `persist:aether-tor`, `persist:aether-vpn`, `persist:aether-ai`), `@ghostery/adblocker-electron`, Tor child-process management, Cloudflare WARP via `sing-box` child-process management, downloads, bookmarks, history, workspaces, settings persistence (`userData/aether-store.json`), and a single untyped IPC channel `aether:invoke`.
- **Preload scripts:**
  - `src/main/preload.ts`: Exposes `window.aether.invoke`, `onState`, `onUiCommand` via `contextBridge`.
  - `src/main/adblock-preload.ts`: Registered via `session.registerPreloadScript({ type: "frame", ... })`; injects a `MAIN_WORLD` `<script>` tag that overrides `JSON.parse`, defines a `ytInitialPlayerResponse` setter, and polls DOM every `120ms` to hide/skip `.ad-showing` players.
- **Renderer (`src/renderer/App.tsx`, 694 lines; `src/renderer/styles.css`, 660 lines):** Single-component React shell rendering top tab strip (or optional vertical sidebar), toolbar/omnibox, New Tab dashboard, right-side panels (`history`, `bookmarks`, `downloads`, `notes`, `shield`, `ai`, `premium`, `settings`), command palette, reader overlay, find bar, and toast notices.
- **UI & Engine Boundary:** Browser pages are native `WebContentsView` instances composited above the HTML shell and positioned using bounds pushed from the renderer via `set-layout`.

---

## 2. Current Working Features (Verified by Code Inspection & Build)

- **Multi-session Chromium engine:** Real `WebContentsView` tabs with sandbox (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`) and separate session partitions per mode (`standard`, `private`, `tor`, `vpn`).
- **Core navigation & shortcuts:** Back/forward/reload/stop/home, URL/search normalization (`DuckDuckGo`, `Google`, `Brave`, `Bing`), find-in-page, zoom, print, save page (`HTMLComplete`), screenshot (`capturePage`), DevTools, Reader mode text extraction, split view, bookmarks, history, workspaces, and command palette (`Ctrl+K`).
- **Ad & tracker blocking foundation:** `@ghostery/adblocker-electron` (`fromPrebuiltFull` cached weekly in `adblock-engine.bin`), fallback `TRACKER_HOSTS` list, popup blocking in `setWindowOpenHandler`, HTTPS upgrade (`settings.httpsUpgrade`).
- **Bundled Tor & WARP scaffolding:** `tor.exe` process spawning with bootstrap parsing + obfs4 bridge fallback, and Cloudflare WARP registration + `sing-box` WireGuard SOCKS5 proxy spawning with port retries (`2408`, `500`, `1701`, `4500`).
- **Native mode menu:** Uses Electron `Menu.buildFromTemplate().popup()` to avoid z-order occlusion by `WebContentsView`.

---

## 3. Reproducible Bugs & Gaps Found

### Tab bar, layout, and shell
1. **Hardcoded `baseTop` vs. actual toolbar/tab-strip height (`App.tsx:105-115` vs `styles.css:497-625`):** `App.tsx` assumes top tab strip = `46px` and toolbar = `54px` (`100px`), while v6/v6.1 CSS increases `.tab-strip` content height (`38px` tab + `9px`/`5px` padding = `52px`, clipped by `height: 46px; overflow: hidden`) and `.toolbar` (`min-height: 40px` omnibox + `5px`/`11px` padding = `56px`). Native `WebContentsView` placement can overlap chrome or clip controls, especially at Windows DPI scaling > 100% or compact density (`48px`).
2. **Missing tab features:** No drag-and-drop tab reordering, no tab context menu (duplicate, pin, mute, close others, close right), no per-tab load-error indicator, and `TabState` has no error state.
3. **Palette modal blanks the page (`App.tsx:113`, `main.ts:607`):** Opening `Ctrl+K` sets `overlay: true`, which removes all `WebContentsView` children from the window, blanking the background behind the translucent modal.
4. **Muse AI `WebContentsView` mispositioned (`main.ts:619`):** `aiView` is placed at `y: layout.top + 128`, whereas `.panel` begins at `y: 0` and `.panel-head` + `.ai-head` is ~244px tall, causing overlap/misalignment with panel controls.

### Ad blocking (Aether Shield)
5. **Unconditional YouTube/JSON scriptlet (`adblock-preload.ts`, `main.ts:276`):** `adblock-preload.ts` runs on every site regardless of `settings.shield` or per-site exceptions, overrides `JSON.parse` globally, and runs a `120ms` interval alongside a second `400ms` `YOUTUBE_AD_SKIPPER` interval in `injectCosmetics` (`main.ts:406-435`).
6. **CSP conflict on inline script injection (`adblock-preload.ts:70-73`):** Injecting `<script>MAIN_WORLD</script>` via `textContent` is subject to page `script-src` / Trusted Types CSP on strict sites like YouTube.
7. **No per-site Shield exceptions or breakage reporting:** `settings.shield` is global-only; users cannot whitelist/disable Shield for a specific site (e.g., broken login/checkout).

### Tor & VPN
8. **Tor marked `online` even when verification fails (`main.ts:1221-1222`):** `test-tor` sets `torStatus = "online"` even when `check.torproject.org/api/ip` returns `IsTor: false`.
9. **Tor session persists storage (`main.ts:252`):** `partitionFor("tor")` uses `persist:aether-tor` instead of an ephemeral/in-memory partition, retaining cookies/cache across restarts.
10. **Tor & VPN missing disconnect, New Identity, and setup UX:** No disconnect action for Tor or VPN, no Tor `NEWNYM` control-port integration, no guided setup/status when `vendor/tor` or `vendor/singbox` binaries are absent, and `ensureBundledTor` leaves a `45s` bridge-retry timeout uncancelled if Tor connects or stops earlier.
11. **WARP `ensureWarp()` retry/process bugs (`main.ts:934-958`):** Retry spawns lack an `exit` handler, leak `logStream` file descriptors, and `kill()` does not wait for `WARP_SOCKS_PORT` release. Custom VPN mode marks `online` on a raw TCP handshake (`tcpCheck`) without verifying proxy traffic or supporting credentials/WireGuard `.conf`.
12. **Tor/VPN interaction & WebRTC leaks:** Neither Tor nor VPN sessions set `setWebRTCIPHandlingPolicy("disable_non_proxied_udp")`. Simultaneous/conflicting mode interactions (Tor vs VPN vs Tor-over-VPN) are undocumented and unverified.

### Muse AI
13. **Not a native assistant (`main.ts:985-997, 1202-1214`):** Muse currently embeds `https://muse.ai` in a `WebContentsView` and copies 6,000 chars of `document.body.innerText` to the system clipboard asking the user to paste manually. No provider/API configuration, no streaming chat UI, no prompt-injection boundary, no user consent/action confirmation, and no graceful setup state.

### Downloads, Extensions, PWAs, & Settings
14. **Downloads path traversal & overwrite risk (`main.ts:334-336`):** `item.getFilename()` is joined directly to `Downloads` without sanitization or unique filename collision handling; `askDownloadLocation` is ignored; `clear-downloads` drops paused items; no retry, ETA, or search/filter.
15. **Non-functional ("fake") settings controls (`main.ts` vs `App.tsx`):** The following UI controls persist to JSON but have **zero runtime effect**:
    - `blockThirdPartyCookies` (`App.tsx:630`)
    - `hardwareAcceleration` (`App.tsx:651`)
    - `batterySaver` (`App.tsx:652`)
    - `fontSize` (`App.tsx:646`)
    - `language` (`App.tsx:639`)
    - `askDownloadLocation` (`App.tsx:635`)
    - `startupBehavior` (`App.tsx:621` — only `restoreSession` is checked in `loadStore`)
    - `accent` (`--accent` is unused in CSS)
16. **Extensions & PWAs:** `App.tsx:581` updates `settings.extensions` without calling `remove-extension` or `ses.removeExtension`; no permission inspection or enable/disable toggle. `install-app` creates a raw `.lnk`/`.url` shortcut without Web App Manifest detection, icon extraction, or origin-isolated app management.
17. **Theme & Website Color Scheme:** `nativeTheme.themeSource` maps `"black" | "white"` only (no `"system"` option), and `injectCosmetics` injects `:root { color-scheme: ... }` CSS into every page rather than offering explicit standards-based Website Color Scheme options (`Match browser / Website default / Always light / Always dark`).

---

## 4. Security & Privacy Risks

1. **Unvalidated IPC (`main.ts:1435`):** `aether:invoke` accepts arbitrary `action` and `payload` without verifying `event.senderFrame` or validating URLs/paths/types.
2. **Permissive URL scheme handling (`main.ts:469, 708, 1405`):** `normalizeInput` and `--app=` accept arbitrary schemes (`file://`, `javascript:`, `data:`), allowing local file or script navigation via `navigate` or app args.
3. **New Tab favicon privacy leak (`App.tsx:303`):** Shortcut tiles fetch `https://www.google.com/s2/favicons?domain=...` from the renderer process (bypassing Tor/Private tab isolation and leaking IP/browsing hints to Google on every New Tab render).
4. **Plaintext WARP key storage (`main.ts:890`):** `warp-account.json` writes the WireGuard private key in plaintext; POSIX `0o600` does not enforce ACL protection on Windows (should use Electron `safeStorage`).
5. **All-or-nothing site permissions (`main.ts:292-297`):** Permissions other than `fullscreen` and `pointerLock` are silently denied with no per-site permission prompt or management UI.
6. **Version/identity drift:** `README.md` reports `0.4.0` while `package.json` reports `6.1.0`; `activate-premium` (`main.ts:1323`) accepts any string matching `AETHER-XXXX-XXXX-XXXX` without verification, while listing unimplemented features.

---

## 5. Performance & Bundle-Size Bottlenecks

- **Main-thread synchronous disk writes (`main.ts:207`):** `saveStore()` calls `fs.writeFileSync` with up to 2,000 history entries on a `250ms` debounce triggered by every `broadcast()`.
- **Full-state IPC broadcasts (`main.ts:236`):** Every download tick, loading toggle, or ad-block increment serializes the entire `BrowserState` (tabs + 500 history items + bookmarks + downloads).
- **1-second root re-render (`App.tsx:66`):** `setClock(new Date())` updates top-level `App` state every second, re-rendering the entire chrome, tab strip, and open panels continuously.
- **Duplicate cosmetic filtering:** `injectCosmetics` runs `adblocker.getCosmeticsFilters` on both `dom-ready` and `did-finish-load`.
- **Renderer bundle:** `388.88 kB` JS due to monolithic `App.tsx`, eager `motion` + `lucide-react` imports, and zero code splitting for Settings/Panels.

---

## 6. Proposed Incremental Implementation Plan

Aligned with the Version 5 Master Plan milestones (preserving repository history and existing working features):

1. **Milestone 1 — Stability, Security & Regression Harness:**
   - Add automated test runner (`vitest`) for unit/integration regression tests (tabs, normalization, IPC validation, download path safety, shield exceptions, settings).
   - Fix `WebContentsView` bounds measurement via `ResizeObserver` (eliminating chrome overlap and `aiView` misalignment), remove blank-screen `overlay` behavior for non-fullscreen modals, add `javascript:`/`file:` navigation guards, validate IPC payloads/sender, and fix New Tab favicon leak.
   - Fix tab lifecycle: drag-and-drop reorder, tab context menu, error state indicator, reliable multi-tab creation/closing.
2. **Milestone 2 — Browser Shell & Refined Design System:**
   - Refactor `App.tsx` into focused components; move 1s clock into New Tab hero only.
   - Top-tabs-first unified Safari-inspired chrome (restrained tokens, clean 1px borders, `Light` / `Dark` / `System` themes + Website color scheme preference `Match browser / Website default / Always light / Always dark`, reduced-motion compliance, DPI scaling).
   - Polished New Tab page with customizable shortcuts, optional recent history, privacy summary, and background choices.
3. **Milestone 3 — Core Browser Features & Real Settings:**
   - Full Downloads manager (safe unique filenames, `askDownloadLocation`, ETA, search/filter, retry, dangerous-file warning, pause/resume/cancel).
   - Wire every visible setting to a real effect (`blockThirdPartyCookies`, `hardwareAcceleration`, `batterySaver`, `fontSize`, `language`, `startupBehavior`, `accent`, per-site permissions) and remove/label unbacked placeholders honestly.
   - Clean Extensions manager (manifest inspection, permissions, enable/disable, proper unload) and manifest-aware PWA install/management.
4. **Milestone 4 — Privacy & Protection (Shield, Tor, VPN):**
   - Aether Shield: single-engine per-site allow/block exceptions, breakage report, conditional scriptlets (respecting Shield state), filter update status/diagnostics, multi-site test matrix.
   - Tor: ephemeral partition, WebRTC leak prevention, verified `IsTor` check before `online`, Disconnect + New Identity (`NEWNYM`), clear setup flow when `tor.exe` is absent.
   - VPN: clean `sing-box` lifecycle + `safeStorage` key encryption, Disconnect + duration + DNS/WebRTC protection, WireGuard `.conf` / custom proxy support, explicit **Not configured** state when unconfigured, explicit Tor/VPN interaction rules.
5. **Milestone 5 — Muse AI Companion:**
   - Replace clipboard-paste wrapper with built-in collapsible/resizable Muse panel: provider config (OpenAI-compatible / Gemini / Anthropic / local Ollama) or guided unconfigured setup state, streaming chat, page/tab context under explicit user toggle, prompt-injection defense, and action confirmation log.
6. **Milestone 6 — Performance, Docs & Release:**
   - Async/debounced storage, delta/throttled state updates, lazy-loaded panels, benchmark `docs/PERFORMANCE.md` (before/after startup, memory, idle CPU, bundle size).
   - Updated `README.md` (honest Working / Partial / Planned matrix), `CONTRIBUTING.md`, `CHANGELOG.md`, GitHub templates, and verified Windows build/release gate.

---

## 7. Known Limitations

- Electron bundles Chromium (~100MB+ runtime) — baseline footprint cannot match a minimal native WebView2 shell, though renderer/process overhead can be measurably reduced.
- Tor and Cloudflare WARP require `vendor/` binaries (`scripts/fetch-vendor.ps1`); without them, Aether cannot bootstrap Tor or WARP locally and must report the missing dependency honestly.
- Sites using server-side ad stitching (including certain YouTube ad formats) cannot be guaranteed 100% ad-free without risking playback breakage; Aether does not bypass DRM or paid subscriptions.
- Hardware acceleration (`app.disableHardwareAcceleration()`) requires an app restart to take effect in Chromium.
