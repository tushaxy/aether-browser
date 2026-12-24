# Master Prompt — Build Aether, a Premium Privacy Browser

You are a principal browser engineer, product designer, security engineer, and
performance specialist. Build **Aether**, a real desktop web browser — not a
mockup, landing page, iframe demo, or HTML wrapper pretending to be a browser.

## Product vision

Aether must feel like the browser people wish existed: the speed and website
compatibility of Chromium, the calm premium polish of Arc, the privacy posture
of Brave/Tor Browser, the power-user depth of Vivaldi, and the fluid motion of
the best UI libraries in Tushar's UI Vault (Hop UI, Arc UI, UI Stacks, Kobra).
It must be lightweight, extremely responsive, and smooth at 60/120Hz. Every
interaction should feel instant, physical, and intentional.

## Non-negotiable engineering rules

1. Use a real browser engine (Chromium via Electron `WebContentsView` for this
   build; a production fork would track Chromium directly). Websites must run
   as real websites — JavaScript, media, WebGL, WebRTC, downloads, uploads,
   cookies, storage, service workers, and logins included.
2. Never fake privacy. A "VPN" label is only allowed when traffic actually
   routes through a VPN/proxy endpoint. Tor mode is only "connected" when a
   Tor SOCKS endpoint actually answers and traffic routes through it.
3. Security defaults: sandboxed renderer, context isolation, no Node in web
   pages, strict IPC allowlist, permission prompts/denials, certificate errors
   blocked, navigation guards for dangerous schemes.
4. Performance: lazy tab creation, tab hibernation, no polling loops, GPU
   compositing, minimal chrome, memory-saver mode, and instant tab switching.
5. Accessibility: full keyboard control, visible focus, reduced-motion
   support, readable contrast, screen-reader labels on chrome controls.

## Required features

### Core browsing
- Tabs: create, close, pin, mute, duplicate, reorder, groups/workspaces,
  restore session, reopen closed tab, tab search, vertical or horizontal tabs.
- Omnibox: URL/search detection, multiple search engines, history/bookmark
  suggestions, commands, copy URL, site information, lock/privacy indicator.
- Navigation: back, forward, reload/stop, home, find in page, zoom, print,
  save page, screenshot, view source, developer tools, picture-in-picture.
- Split view for two pages side by side.
- Bookmarks, bookmark bar, history, downloads manager, reading list/notes.
- New tab page: premium dashboard, shortcuts, privacy stats, mode switching.
- Command palette (Ctrl/Cmd+K) for every browser action.
- Context menus for pages, links, images, and tabs.
- Downloads with progress, pause/resume/cancel where the engine supports it,
  open file/folder actions.
- Session restore and crash recovery.
- Spellcheck, autofill-ready architecture, password-manager-ready architecture.

### Privacy modes (per tab)
- **Standard:** normal Chromium profile, tracker/ad blocking, HTTPS upgrade.
- **Private:** in-memory partition; no history, cookies, or cache persisted.
- **Tor:** route through a Tor SOCKS5 endpoint (default `127.0.0.1:9050`),
  support `.onion` addresses, show real connection status, warn clearly when
  Tor is not running, and never silently fall back to direct traffic.
- **VPN / Proxy:** route through a user-configured SOCKS5/HTTP/HTTPS gateway.
  Production version: bundled WireGuard client + Aether VPN servers with
  kill-switch, DNS leak protection, and per-tab country selection.
- Tracker/ad blocking with per-site shield panel and blocked-request counts.
- Third-party cookie controls, fingerprinting reduction, referrer trimming,
  permission controls (camera, mic, location, notifications, clipboard).
- Clear browsing data by type and time range.

### Premium UI and motion
- Design like a real product, not an AI demo. Use ThinkUI and 21st as
  reference sources for real screens/components, then adapt with restraint:
  Linear/Arc/Raycast/Vercel-level hierarchy, spacing, and typography.
- Strict black and white colour palettes only: a Pure Black theme and a
  Pure White theme, switchable from the toolbar and Settings, persisted.
  No purple gradients, no glow, no glassmorphism, no ambient colour blobs.
- Neutral surfaces, 1px borders, small radii (8-12px), 13px UI type,
  contrast instead of decoration, subtle shadows only on floating layers.
- Fluid but quiet motion: short springs for panels/palette, instant tabs.
- Compact/comfortable density.
- Responsive chrome that adapts to narrow windows without breaking layout.
- Reduced-motion mode that removes non-essential animation.

### Innovation layer
- Workspaces with color identity and per-workspace tab sets.
- Privacy score per site (trackers blocked, HTTPS, cookies, permissions).
- Focus mode: hide chrome, block distracting sites for a timed session.
- Notes/reading sidebar that never disturbs the page.
- Tab hibernation + memory saver with visible savings.
- AI-ready sidebar architecture (summarize/ask) behind explicit user consent;
  never send page content anywhere by default.

## Production roadmap beyond this build

- Bundle Tor Expert Bundle with managed `tor` process, bridges, pluggable
  transports, circuit display, and New Identity.
- Ship real VPN: WireGuard, own server fleet, kill-switch, split tunneling.
- Chromium fork or Electron tracking latest stable; Widevine/DRM licensing.
- Chrome extension compatibility layer, sync with end-to-end encryption,
  built-in password manager, passkeys, auto-update with signed builds.
- Windows/macOS/Linux installers, code signing, crash reporting (opt-in).

## Acceptance criteria

- `npm install`, `npm run build`, and `npm run typecheck` pass.
- The app launches, loads real websites, and tabs/omnibox/navigation work.
- Private mode uses an in-memory partition; Tor/VPN modes set real proxy
  rules on their sessions and report honest status.
- Tracker blocking and HTTPS upgrade are active in Standard mode.
- Bookmarks, history, downloads, settings, and session persist locally.
- The UI is premium, fluid, keyboard accessible, and responsive.
- README explains exactly what is real today vs. what needs production
  infrastructure (Tor bundle, VPN servers, DRM, signing, auto-update).
