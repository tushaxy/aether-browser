# Milestone 3 — Core Browser Features & Real Settings Plan

**Goal:** Deliver a full-featured Downloads manager, bookmarks import/export, granular site permissions, real effects for every visible setting, honest unpacked Extensions management with permission warnings, and manifest-aware PWA install/uninstall.

**Architecture:** Extract pure testable helpers (`src/main/downloads.ts`, `src/main/bookmarks.ts`, and 3P-cookie/origin helpers in `src/main/security.ts`), wire every `Settings` field to real Electron/Chromium APIs in `src/main/main.ts`, and upgrade `SidePanels.tsx` (splitting Settings/Downloads into clean focused components).

## Tasks
1. **Pure helpers & tests:**
   - `src/main/downloads.ts`: ETA calculation, dangerous extension detection, search/filter helpers.
   - `src/main/bookmarks.ts`: Netscape HTML bookmark export & import parser.
   - `src/main/security.ts`: `getRegistrableSite` & `isThirdPartyRequest` for `blockThirdPartyCookies`.
2. **Main process wiring (`src/main/main.ts`):**
   - `askDownloadLocation` via `dialog.showSaveDialogSync`, `retry` download action, keep paused items on `clear-downloads`.
   - `blockThirdPartyCookies` header filtering, `language` (`Accept-Language` + spellcheck), `hardwareAcceleration` pre-ready flag, `batterySaver` (`backgroundThrottling` + hibernation), `fontSize` (`defaultFontSize`), granular `clear-data`, `sitePermissions` prompt/management.
   - Extensions manifest reader + permission risk warnings + enable/disable/remove via `ses.removeExtension`.
   - PWA `<link rel="manifest">` detection on `did-finish-load`, `installedApps` registry, origin-isolated `--app=` windows, and uninstall.
3. **Renderer UI (`src/renderer/components/DownloadsPanel.tsx`, `SettingsPanel.tsx`, `SidePanels.tsx`):**
   - Searchable/filterable Downloads manager with ETA, retry, dangerous-file warning.
   - Organized Settings categories with About/versions, granular site permissions, bookmarks import/export, extensions list with permission warnings, and installed PWAs.
   - Fix broken tab favicon image fallback (`onError` hides broken `<img>` and shows `<Globe2 />`).
