# Milestone 1 — Stability, Security & Regression Harness Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate critical Milestone 1 stability/security bugs (new-tab creation, tab lifecycle, layout/mode-panel blanking, IPC & URL scheme guards, New Tab favicon leak) and establish a Vitest automated regression suite.

**Architecture:** Extract pure, unit-testable tab-lifecycle (`src/main/tabs.ts`) and security/validation (`src/main/security.ts`) modules from `src/main/main.ts`, measure chrome layout dynamically in `src/renderer/App.tsx` via `ResizeObserver`, fix `.tab-strip` CSS clipping and drag regions, and verify both with Vitest and Electron `AETHER_SMOKE`.

**Tech Stack:** Electron 35, TypeScript 5.7, React 19, Vite 6, Vitest.

**Spec:** `docs/ENGINEERING_AUDIT.md` and Master Engineering Prompt (Sections 3, 5, 14, 15, 17).

## Global Constraints
- Preserve existing repository history and working features (`verticalTabs`, `splitView`, `reader`, `workspaces`, `premium`, `themes`).
- Never expose Node/shell/filesystem APIs to web pages; keep `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`.
- Every regression fix must have an automated test verified via red-green where practical, plus full `typecheck`, `build`, and `AETHER_SMOKE`.

## Review Focus
- `javascript:alert(1)`, `file:///C:/Windows/win.ini`, `data:text/html,...` entered in omnibox or `--app=` must be rejected safely.
- Download filenames containing `../`, backslashes, or collisions must be sanitized and deduplicated without overwriting existing files.
- Rapidly clicking `+` or closing all tabs must always leave a valid, active, rendered tab.
- Opening mode controls, Shield, Downloads, History, Settings, or Muse must never set `overlay: true` or blank the active page view.
- New Tab page must never issue external requests (e.g. Google favicon API) in Private/Tor or offline mode.

---

### Task 1: Add Vitest test runner and core test scaffolding
**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`

- [ ] **Step 1:** Install `vitest` and `@testing-library/react` / `jsdom` (or `vitest` with `node` + `jsdom` per-file `@vitest-environment jsdom`) as devDependencies and add `"test": "vitest run"` script in `package.json`.
- [ ] **Step 2:** Create `vitest.config.ts` targeting `tests/**/*.test.ts` and `tests/**/*.test.tsx`.
- [ ] **Step 3:** Run `npm test` to confirm Vitest executes cleanly.

### Task 2: Extract & test `src/main/security.ts` (URL guards, IPC validation, download path safety)
**Files:**
- Create: `src/main/security.ts`
- Create: `tests/security.test.ts`
- Modify: `src/main/main.ts`

**Interfaces:**
- `normalizeInput(input: string, searchEngine: SearchEngine): string`
- `isAllowedNavigationUrl(url: string): boolean`
- `isAllowedExternalProtocol(url: string): boolean`
- `sanitizeDownloadFilename(filename: string): string`
- `resolveUniqueDownloadPath(dir: string, filename: string, existsFn?: (p: string) => boolean): string`
- `isValidIpcAction(action: string, payload: unknown): boolean`

- [ ] **Step 1:** Write failing unit tests in `tests/security.test.ts` covering URL normalization, `javascript:`/`file:`/`data:` rejection, `mailto:`/`tel:`/`sms:` external check, download filename traversal & deduplication, and IPC action/payload validation.
- [ ] **Step 2:** Run `npx vitest run tests/security.test.ts` and verify failure.
- [ ] **Step 3:** Implement `src/main/security.ts` and wire it into `src/main/main.ts` (`ipcMain.handle`, `normalizeInput`, `will-navigate`, `openAppWindow`, `will-download`, `setWindowOpenHandler`).
- [ ] **Step 4:** Run `npx vitest run tests/security.test.ts` and verify all pass.

### Task 3: Extract & test `src/main/tabs.ts` (tab creation, closing, reordering, context menu, error state)
**Files:**
- Create: `src/main/tabs.ts`
- Create: `tests/tabs.test.ts`
- Modify: `src/main/main.ts`
- Modify: `src/renderer/types.ts`

**Interfaces:**
- `makeTab(url: string, mode: Mode, workspaceId: string): TabState`
- `createTabInList(tabs: TabState[], tab: TabState, afterTabId?: string): TabState[]`
- `closeTabInList(tabs: TabState[], id: string, activeTabId: string, activeWorkspaceId: string): { tabs: TabState[]; closed?: TabState; nextActiveId: string }`
- `reorderTabInList(tabs: TabState[], fromId: string, toId: string): TabState[]`
- `cycleTabId(tabs: TabState[], activeTabId: string, workspaceId: string, delta: 1 | -1): string | null`
- `closeOtherTabsInList(tabs: TabState[], keepId: string, workspaceId: string): { tabs: TabState[]; closed: TabState[] }`

- [ ] **Step 1:** Write failing unit tests in `tests/tabs.test.ts` covering repeated multi-tab creation, closing active/middle/last tab (fresh tab fallback), private tab exclusion from `closedTabs`, `reorderTabInList`, `cycleTabId`, and `closeOtherTabsInList` (respecting pinned tabs).
- [ ] **Step 2:** Run `npx vitest run tests/tabs.test.ts` and verify failure.
- [ ] **Step 3:** Implement `src/main/tabs.ts`, add `error?: string` to `TabState`, add `reorder-tab` and `tab-context-menu` IPC actions in `src/main/main.ts`, and track load/crash errors on `TabState`.
- [ ] **Step 4:** Run `npx vitest run tests/tabs.test.ts` and verify all pass.

### Task 4: Fix tab strip CSS, dynamic `ResizeObserver` layout, `aiView` bounds, drag-and-drop tabs, and New Tab favicon privacy leak
**Files:**
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/styles.css`
- Modify: `src/main/main.ts`
- Create: `tests/renderer-shell.test.tsx`

- [ ] **Step 1:** Write failing renderer tests in `tests/renderer-shell.test.tsx` (`@vitest-environment jsdom`) verifying:
  - Clicking `.new-tab-plus` invokes `new-tab`.
  - Multiple tabs render in `.tabs-scroll` with close buttons.
  - Opening panels (`downloads`, `history`, `settings`, `shield`) never sends `overlay: true`.
  - New Tab shortcut tiles do not render external `google.com/s2/favicons` URLs.
- [ ] **Step 2:** Update `src/renderer/styles.css` (fix `.tab-strip` height/overflow clipping, ensure `no-drag` on all interactive elements, add subtle error dot/state on tabs and clean tab drag feedback).
- [ ] **Step 3:** Update `src/renderer/App.tsx`:
  - Measure top chrome height (`tab-strip + toolbar + bookmarks-bar`), sidebar width, panel width, and bottom bars via `ResizeObserver` instead of hardcoded `46 + 54`.
  - Wire HTML5 drag-and-drop tab reordering (`draggable`, `onDragStart`, `onDragOver`, `onDrop` -> `invoke("reorder-tab", ...)`), and right-click `onContextMenu` -> `invoke("tab-context-menu", ...)`.
  - Remove external `google.com/s2/favicons` requests from New Tab shortcuts.
  - Pass `aiTop` (exact measured offset of `.ai-head` bottom) in `set-layout` so `main.ts` aligns `aiView` accurately.
- [ ] **Step 4:** Run `npm test`, `npm run typecheck`, `npm run build`, and `AETHER_SMOKE` verification.
