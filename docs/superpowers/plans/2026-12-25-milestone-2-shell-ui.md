# Milestone 2 — Browser Shell & Premium UI Plan

**Goal:** Deliver a cohesive Safari-inspired top-tab browser shell with Light/Dark/System themes, standards-based Website Color Scheme control, refined motion (`MotionConfig reducedMotion="user"`), customizable New Tab page, find-in-page match counter, and inline load-error recovery.

**Architecture:** Extend `Settings`/`BrowserState` for `system` theme, `websiteColorScheme`, `newTabBackground`, `shortcuts`, and `findResult`; move `NewTabPage` (including isolated `<HeroClock />`) and `SidePanels` out of `App.tsx` to eliminate 1s root re-renders and keep chrome maintainable.

## Tasks
1. **Main process & types (`src/renderer/types.ts`, `src/main/main.ts`):**
   - Support `theme: "black" | "white" | "system"` with `nativeTheme.on("updated")` broadcasting `resolvedTheme`.
   - Support `websiteColorScheme: "match" | "default" | "light" | "dark"` in `injectCosmetics`.
   - Emit `found-in-page` match counts (`findResult`) and `canReopenClosed`.
   - Add `newTabBackground`, `showRecentOnNewTab`, and `shortcuts` to `Settings`.
   - Wire `startupBehavior` (`"restore" | "newtab" | "homepage"`) in `loadStore()`.
2. **Modular Renderer (`src/renderer/components/NewTabPage.tsx`, `src/renderer/components/SidePanels.tsx`, `src/renderer/App.tsx`, `src/renderer/styles.css`):**
   - Wrap app in `<MotionConfig reducedMotion="user">`.
   - Wire `--accent` into focus rings/active indicators, add `:focus-visible`, horizontal wheel scrolling on `.tabs-scroll`, restore-closed-tab button, find match counter, and clean error banner with Reload button when `activeTab.error` is set.
   - Build customizable New Tab page (add/remove shortcuts, background presets, recent sites toggle, honest privacy/performance summary, optional unconfigured feed note).
3. **Verification (`tests/milestone2-ui.test.tsx`, `npm test`, `npm run typecheck`, `npm run build`, `AETHER_SMOKE`).**
