# Aether v5 — systematic bug-fix plan (Superpowers: systematic-debugging)

## Root causes found
1. "+" new-tab button unclickable: tab strip is a window drag region
   (`-webkit-app-region: drag`) and its buttons/tabs were not marked
   `no-drag`, so Chromium treated clicks as window dragging.
2. Mode popup blanks the page: renderer sent `overlay: true` while the
   mode menu was open, and main hides all page views in overlay mode.
3. YouTube ads visible then skipped: only network blocking + a 400ms
   skipper existed; no scriptlet layer to prune `adPlacements` from the
   player response (what uBlock/Brave do), and the ad was not hidden.
4. Tor/VPN "not working": no retry on alternate WARP ports, no visible
   diagnostics, status detail not surfaced in the mode menu well enough.
5. Websites ignoring browser theme: `nativeTheme.themeSource` was never
   set, so pages saw the OS scheme instead of Aether's palette.
6. 192MB folder: React/lucide/motion were production dependencies and got
   packed into app.asar even though Vite bundles them; cross-fetch unused.

## Fixes (each verified before completion)
- no-drag on all interactive chrome; overlay only for palette/reader.
- Session preload scriptlet layer: JSON prune of ad fields (YouTube
  adPlacements/playerAds), fetch/XHR pruning, ad hiding + instant skip.
- WARP port retry (2408/500/1701/4500), Tor/VPN detail + log opener.
- nativeTheme follows palette; color-scheme injection per page.
- Extensions: load unpacked, list, remove (persisted).
- Install app: desktop shortcut + `--app=` app window.
- Downloads UI: file-type icon, speed, ETA-ish progress, actions, clear.
- Slim: bundled libs -> devDependencies; drop cross-fetch.
