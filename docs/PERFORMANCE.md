# Aether Browser — Performance Report

**Measured date:** 2026-12-25  
**Test machine:** `13th Gen Intel(R) Core(TM) i5-13420H` · `15.7 GB RAM` · `Microsoft Windows 11 Home Single Language`

> **Note on network latency:** Remote website load times depend on DNS resolution, routing RTT, server response time, TLS negotiation, and network congestion. Browser optimizations target local startup, main-thread responsiveness, memory footprint, and bundle size—not impossible 1 ms remote loads.

---

## 1. Methodology

- **Renderer bundle:** Measured from `npm run build` (`vite build`) output before and after `React.lazy` panel splitting (`SidePanels` split into an on-demand chunk).
- **Window readiness (`AETHER_READY_MS`):** Measured in `src/main/main.ts` from `new BrowserWindow(...)` creation to `ready-to-show` across two consecutive Electron launches (`AETHER_BENCH=1`, `AETHER_SMOKE_URL=https://example.com`).
- **Automated suite:** Verified with `npm test` (`vitest run`).

---

## 2. Observed Results

### Renderer Bundle (Vite Production Build)

| Metric | Baseline (`ee484e5`) | Before Lazy Split (`384f246`) | After Lazy Split (Milestone 6) |
|---|---:|---:|---:|
| Initial JS chunk (`index-*.js`) | `388.88 kB` (`120.56 kB` gzip) | `418.40 kB` (`128.08 kB` gzip) | **`381.79 kB` (`119.30 kB` gzip)** |
| Lazy panel chunk (`SidePanels-*.js`) | — | — | `38.54 kB` (`10.69 kB` gzip) |
| CSS (`index-*.css`) | `33.04 kB` (`6.79 kB` gzip) | `42.59 kB` (`8.28 kB` gzip) | `42.73 kB` (`8.30 kB` gzip) |

Initial JS payload decreased by **36.61 kB** (`8.78 kB` gzip) vs. pre-split Milestone 5, and is smaller than the `ee484e5` baseline even with the new Downloads, Network, Muse, and Settings panels.

### Window Launch to `ready-to-show` (`AETHER_BENCH=1`)

| Run | `AETHER_READY_MS` | Adblocker Cache | Smoke Status |
|---|---:|---|---|
| Run 1 | **173 ms** | Warm (`adblock-engine.bin`) | `AETHER_SMOKE_OK` (`exit 0`) |
| Run 2 | **181 ms** | Warm (`adblock-engine.bin`) | `AETHER_SMOKE_OK` (`exit 0`) |

---

## 3. Implemented Optimizations

1. **Lazy-loaded side panels (`src/renderer/App.tsx`):** `SidePanelContent` (Settings, Downloads, Network, Muse, Shield, History, Bookmarks, Notes, Premium) loads via `React.lazy` + `Suspense` only when opened.
2. **Clock isolation (`src/renderer/components/NewTabPage.tsx`):** Moved the 1-second `clock` timer from root `App` into `<HeroClock />`, preventing root chrome re-renders every second.
3. **Scoped YouTube scriptlet (`src/main/adblock-preload.ts`):** Restricted `JSON.parse` / `ytInitialPlayerResponse` pruning and DOM polling strictly to YouTube hosts and removed the duplicate `YOUTUBE_AD_SKIPPER` interval in `main.ts`.
4. **Cosmetic filter deduplication (`src/main/main.ts`):** Avoids running `adblocker.getCosmeticsFilters` twice (`dom-ready` + `did-finish-load`) for the same URL.
5. **Async store persistence (`src/main/main.ts`):** Replaced synchronous `fs.writeFileSync` during periodic `saveStore()` with async `fs.promises.writeFile` on a 500 ms debounce (retaining synchronous flush only on app quit).
6. **Low-resource & battery saver modes (`src/main/main.ts`, `src/renderer/App.tsx`):** Caps live background tabs (`6` default, `4` battery saver, `2` low-resource mode, never suspending pinned or audible tabs) and disables non-essential motion in low-resource mode.
7. **Omnibox DNS/TLS preconnect (`src/renderer/App.tsx`, `src/main/main.ts`):** Debounced `ses.preconnect` while typing probable domains.

---

## 4. Known Trade-offs & Unmeasured Targets

- **Electron baseline size:** Electron bundles Chromium + Node (~120 MB runtime archive), so disk footprint remains higher than a native WebView2 wrapper in exchange for full independent Chromium compatibility and session isolation.
- **Not yet benchmarked:** Long-running multi-tab RSS memory curves, battery drain telemetry over multi-hour sessions, and NSIS installer build (`npm run dist:win`) were not executed in this verification pass.
