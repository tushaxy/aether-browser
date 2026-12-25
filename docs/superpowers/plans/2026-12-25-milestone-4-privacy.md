# Milestone 4 — Privacy & Protection (Shield, Tor, VPN) Plan

**Goal:** Deliver per-site Shield exceptions and filter diagnostics, verified Tor routing with ephemeral storage + NEWNYM + disconnect, and honest WireGuard/WARP/custom VPN management with `safeStorage`, WebRTC leak protection, and explicit Tor/VPN routing.

## Tasks
1. **Pure privacy/network helpers (`src/main/network.ts`, `tests/milestone4-privacy.test.ts`):**
   - `isShieldActiveForUrl(globalShield, url, exceptions)` + `toggleHostException(exceptions, url)`
   - `parseWireGuardConf(raw)` -> structured WireGuard endpoint/interface config
   - `describeActiveRoute(tabMode, torStatus, vpnStatus, torOverVpn)`
2. **Main process & preload (`src/main/main.ts`, `src/main/adblock-preload.ts`):**
   - Scope `adblock-preload.ts` `JSON.parse` / `ytInitialPlayerResponse` pruning strictly to YouTube hosts and remove duplicate `YOUTUBE_AD_SKIPPER` interval in `main.ts`.
   - Wire `shieldExceptions`, `update-filters`, `report-site-breakage`.
   - Ephemeral `aether-tor` partition, `setWebRTCIPHandlingPolicy("disable_non_proxied_udp")` on Tor/VPN, Tor `ControlPort` `SIGNAL NEWNYM`, verified `IsTor` check before `online`, `disconnect-tor`, cancel stale bridge timer.
   - `sing-box` clean exit/logStream handling, `safeStorage` encryption for `warp-account.json`, `disconnect-vpn`, `vpnConnectedAt`, WireGuard `.conf` import, optional `torOverVpn` (`--Socks5Proxy`) when VPN is verified `online`, and honest `unconfigured` state.
3. **UI (`src/renderer/components/NetworkPanel.tsx`, `SidePanels.tsx`, `App.tsx`):**
   - Shield per-site exception toggle, filter list status/refresh, breakage report.
   - Dedicated Tor/VPN NetworkPanel (connect/disconnect, New Tor Identity, WireGuard import, Tor-over-VPN toggle, route diagram, honest protection boundaries).
