# Milestone 5 — Muse AI Companion Plan

**Goal:** Replace the clipboard-paste `https://muse.ai` embed with a native, resizable, permission-aware Muse assistant supporting OpenAI-compatible, Gemini, and local Ollama providers with streaming, prompt-injection isolation, and explicit confirmation for browser actions.

## Tasks
1. **Pure Muse core (`src/main/muse.ts`, `tests/milestone5-muse.test.ts`):**
   - `sanitizeUntrustedPageText(raw)` & `buildMuseMessages(...)` wrapping page/tab context in untrusted data delimiters and system guardrails.
   - `parseProposedActions(reply)` extracting safe action proposals (`navigate`, `find_in_page`, `fill_field`) while blocking auto-submit/purchase actions.
   - Streaming/request adapters for OpenAI-compatible, Gemini, and Ollama APIs.
2. **Main process & preload (`src/main/main.ts`, `src/main/preload.ts`, `src/main/security.ts`):**
   - Remove `ensureAiView` (`https://muse.ai`) and `aiTop` view hacks.
   - Store Muse API key via `safeStorage` (`museKeyConfigured` boolean only in `BrowserState`).
   - Add `muse-send`, `muse-save-config`, `muse-clear-chat`, `muse-confirm-action`, `muse-reject-action`, plus `Ctrl+Shift+M` shortcut and `onAiStream` preload listener.
3. **Renderer UI (`src/renderer/components/MusePanel.tsx`, `SidePanels.tsx`, `App.tsx`, `styles.css`):**
   - Resizable right panel (`300px–640px`) with drag handle.
   - Setup card when unconfigured, context pill, page-sharing toggle, compare-tabs toggle, streaming chat, action confirmation cards with visible action log.
