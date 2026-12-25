import { useEffect, useState } from "react"
import { Check, Eye, EyeOff, Send, Settings2, Sparkles, Trash2, X } from "lucide-react"
import type { BrowserState, MuseProvider, TabState } from "../types"
import { isMuseConfigured } from "../../main/muse"

function hostOf(url: string) {
  try { return new URL(url).hostname } catch { return url }
}

export function MusePanel({
  state,
  activeTab,
  invoke,
}: {
  state: BrowserState
  activeTab: TabState
  invoke: (action: string, payload?: unknown) => Promise<any>
}) {
  const cfg = state.settings.museConfig
  const configured = isMuseConfigured(cfg, state.museKeyConfigured)
  const [setupOpen, setSetupOpen] = useState(!configured)
  const [provider, setProvider] = useState<MuseProvider>(cfg.provider)
  const [model, setModel] = useState(cfg.model)
  const [baseUrl, setBaseUrl] = useState(cfg.baseUrl)
  const [apiKey, setApiKey] = useState("")
  const [prompt, setPrompt] = useState("")
  const [compareTabs, setCompareTabs] = useState(false)
  const [streaming, setStreaming] = useState<{ id: string; text: string } | null>(null)

  useEffect(() => {
    setProvider(cfg.provider)
    setModel(cfg.model)
    setBaseUrl(cfg.baseUrl)
  }, [cfg.provider, cfg.model, cfg.baseUrl])

  useEffect(() => {
    if (!window.aether.onAiStream) return
    return window.aether.onAiStream((chunk) => {
      if (chunk.done) setStreaming(null)
      else setStreaming({ id: chunk.id, text: chunk.text })
    })
  }, [])

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    await invoke("muse-save-config", {
      config: { provider, model: model.trim(), baseUrl: baseUrl.trim(), sharePageContext: cfg.sharePageContext },
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
    })
    setApiKey("")
    setSetupOpen(false)
  }

  const sendPrompt = async (text: string) => {
    const clean = text.trim()
    if (!clean || state.museBusy) return
    setPrompt("")
    await invoke("muse-send", { prompt: clean, compareTabs })
  }

  const isSensitiveTab = activeTab.mode === "private" || activeTab.mode === "tor"
  const contextLabel = !cfg.sharePageContext
    ? "Page sharing off (general chat)"
    : activeTab.url === "aether://newtab"
      ? "New Tab (no page text)"
      : compareTabs
        ? "Comparing open Standard tabs"
        : `Context: ${hostOf(activeTab.url)}`

  return (
    <div className="panel-body muse-panel">
      <div className="muse-top">
        <span className="context-pill">
          {cfg.sharePageContext ? <Eye size={12} /> : <EyeOff size={12} />}
          {contextLabel}
        </span>
        <div className="muse-top-btns">
          <button
            type="button"
            className="icon-btn tiny"
            title="Configure provider & model"
            aria-label="Configure Muse"
            onClick={() => setSetupOpen((v) => !v)}
          >
            <Settings2 size={14} />
          </button>
          <button
            type="button"
            className="icon-btn tiny"
            title="Clear conversation"
            aria-label="Clear Muse chat"
            onClick={() => invoke("muse-clear-chat")}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <label className="customize-toggle muse-consent">
        <span>Share visible page text with Muse</span>
        <input
          type="checkbox"
          checked={cfg.sharePageContext}
          onChange={(e) => invoke("muse-save-config", { config: { sharePageContext: e.target.checked } })}
        />
      </label>

      {cfg.sharePageContext && (
        <label className="customize-toggle muse-consent">
          <span>Compare open workspace tabs</span>
          <input
            type="checkbox"
            checked={compareTabs}
            onChange={(e) => setCompareTabs(e.target.checked)}
          />
        </label>
      )}

      {isSensitiveTab && cfg.sharePageContext && (
        <p className="hint small-note">
          Private/Tor tab context is never included in multi-tab comparisons and only visible text of the active tab is sent if you ask Muse.
        </p>
      )}

      {setupOpen && (
        <form className="muse-setup" onSubmit={saveConfig}>
          <strong>Muse Provider Setup</strong>
          <label className="field">Provider
            <select
              value={provider}
              onChange={(e) => {
                const next = e.target.value as MuseProvider
                setProvider(next)
                if (next === "ollama") { setModel("llama3.2"); setBaseUrl("http://127.0.0.1:11434") }
                if (next === "openai") { setModel("gpt-4o-mini"); setBaseUrl("https://api.openai.com/v1") }
                if (next === "gemini") { setModel("gemini-2.0-flash"); setBaseUrl("") }
              }}
            >
              <option value="ollama">Local Ollama (free, offline/local)</option>
              <option value="openai">OpenAI / Compatible API (usage billed)</option>
              <option value="gemini">Google Gemini API (usage billed)</option>
            </select>
          </label>
          <label className="field">Model
            <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="llama3.2 / gpt-4o-mini / gemini-2.0-flash" />
          </label>
          {provider !== "gemini" && (
            <label className="field">Base URL
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="http://127.0.0.1:11434" />
            </label>
          )}
          {provider !== "ollama" && (
            <label className="field">API Key {state.museKeyConfigured ? "(saved — enter new to replace)" : "(required)"}
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-… or AIza…" />
            </label>
          )}
          <button type="submit" className="primary-btn">Save Muse settings</button>
        </form>
      )}

      {!configured && !setupOpen && (
        <div className="muse-empty">
          <Sparkles size={24} />
          <strong>Muse needs a model provider</strong>
          <p>Connect local Ollama (free) or add an OpenAI/Gemini API key to start.</p>
          <button type="button" className="primary-btn" onClick={() => setSetupOpen(true)}>Configure Muse</button>
        </div>
      )}

      {configured && (
        <>
          <div className="muse-quick">
            <button type="button" onClick={() => sendPrompt("Summarize the current page clearly.")}>Summarize</button>
            <button type="button" onClick={() => sendPrompt("Explain this page in plain terms.")}>Explain simply</button>
            <button type="button" onClick={() => sendPrompt("Extract key facts and structured points.")}>Key points</button>
            <button type="button" onClick={() => sendPrompt("Draft a concise reply or note based on this context.")}>Draft text</button>
          </div>

          <div className="muse-thread">
            {state.museMessages.map((m) => (
              <div key={m.id} className={`muse-msg ${m.role}`}>
                <div className="muse-bubble">{m.content}</div>
                {m.actions?.map((act) => (
                  <div key={act.id} className={`action-card ${act.status}`}>
                    <strong>Action proposal · {act.kind}</strong>
                    <p>{act.label}</p>
                    <small>{act.target}{act.value ? ` = "${act.value}"` : ""}</small>
                    {act.status === "pending" ? (
                      <div className="row-actions">
                        <button type="button" onClick={() => invoke("muse-confirm-action", { messageId: m.id, actionId: act.id })}>
                          <Check size={12} /> Approve
                        </button>
                        <button type="button" onClick={() => invoke("muse-reject-action", { messageId: m.id, actionId: act.id })}>
                          <X size={12} /> Dismiss
                        </button>
                      </div>
                    ) : (
                      <small className="action-log">{act.status}{act.detail ? `: ${act.detail}` : ""}</small>
                    )}
                  </div>
                ))}
              </div>
            ))}
            {streaming && (
              <div className="muse-msg assistant">
                <div className="muse-bubble">{streaming.text}</div>
              </div>
            )}
            {state.museBusy && !streaming && <p className="hint">Muse is thinking…</p>}
            {state.museError && <div className="tab-error-banner" role="alert"><span>{state.museError}</span></div>}
          </div>

          <form
            className="muse-input"
            onSubmit={(e) => { e.preventDefault(); void sendPrompt(prompt) }}
          >
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Muse about this page…"
              disabled={state.museBusy}
            />
            <button type="submit" disabled={state.museBusy || !prompt.trim()} aria-label="Send to Muse">
              <Send size={14} />
            </button>
          </form>
        </>
      )}
    </div>
  )
}
