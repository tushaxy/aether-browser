# Changelog

All notable changes to Aether Browser are documented in this file.

## [5.0.0 / 6.1.0-modernized] - 2026-12-25

### Added
- Automated Vitest regression suite (`tests/` — 40 unit and React UI tests) and GitHub Actions CI workflow.
- Dynamic `ResizeObserver` chrome measurement so `WebContentsView` bounds adapt cleanly across densities and DPI scales.
- Drag-and-drop tab reordering, tab context menu, `F11` fullscreen, find-in-page match count (`activeMatchOrdinal/matches`), and inline tab load-error recovery banner.
- `System` theme option (`Light` / `Dark` / `System`), accent highlight selection, standards-based **Prefer website color scheme**, and customizable New Tab shortcuts and backgrounds.
- Full Downloads manager with search, status filters, ETA calculation, retry, dangerous-file verification gate, unique filename collision handling, and `askDownloadLocation` support.
- Netscape HTML bookmark import/export, granular Clear Browsing Data, per-site permissions (`media`, `geolocation`, `notifications`, `clipboard-read`, `usb`), extension permission warnings + enable/disable, and manifest-aware PWA install/uninstall.
- Per-site Aether Shield exceptions, filter-list update controls, breakage diagnostic summary, ephemeral Tor session with `NEWNYM` + disconnect + verified `IsTor` check, `safeStorage` key protection, WireGuard `.conf` import, and explicit Tor-over-VPN routing.
- Native streaming **Muse** AI sidebar (Ollama, OpenAI-compatible, Gemini) with prompt-injection delimiters, encrypted API key storage, resizable panel, and explicit confirmation cards for browser actions.
- Performance optimizations: async debounced store persistence, lazy-loaded side panels (`SidePanels` chunk), deduplicated cosmetic injection, and low-resource mode.
- Engineering audit (`docs/ENGINEERING_AUDIT.md`) and benchmark report (`docs/PERFORMANCE.md`).

### Security
- Validated IPC sender (`win.webContents`) and action/payload allowlist in `src/main/security.ts`.
- Blocked unsafe URL schemes (`javascript:`, `file:`, `data:`) in omnibox navigation and `--app=` launches.
- Removed external Google favicon requests from the New Tab page.
- Enabled `disable_non_proxied_udp` WebRTC IP handling policy on Tor and VPN tabs.
