import { useEffect, useState } from "react"
import { Eye, EyeOff, Globe2, Maximize2, Send, Settings2, Trash2 } from "lucide-react"
import type { BrowserState, MuseProvider, TabState } from "../types"
import { isMuseConfigured } from "../../main/muse"
import { ApprovalRequest } from "@/components/uistacks/approval-request"
import { Badge } from "@/components/uistacks/badge"
import { EmptyState } from "@/components/uistacks/empty-state"
import { CopyCheck } from "@/components/ui/copy-check"
import { MessageIcon } from "@/components/ui/morphing-icons"
import { Orb } from "@/components/ui/orb"
import { TextShimmer } from "@/components/ui/text-shimmer"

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
  const [copiedId, setCopiedId] = useState<string | null>(null)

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

  const copyReply = async (id: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text)
    } catch { /* ignore clipboard errors in restricted frames */ }
    setCopiedId(id)
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600)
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
        <div className="flex min-w-0 items-center gap-2">
          <Orb
            variant={state.museBusy ? "S3" : "S2"}
            size={20}
            label={state.museBusy ? "Muse active" : "Muse ready"}
          />
          <span className="context-pill">
            {cfg.sharePageContext ? <Eye size={12} /> : <EyeOff size={12} />}
            {contextLabel}
          </span>
        </div>
        <div className="muse-top-btns">
          <Badge tone={configured ? "accent" : "neutral"} size="sm">
            {cfg.provider}
          </Badge>
          <button
            type="button"
            className="icon-btn tiny"
            title="Expand full Muse workspace"
            aria-label="Open full Muse workspace"
            onClick={() => invoke("new-tab", { url: "aether://muse" })}
          >
            <Maximize2 size={13} />
          </button>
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
        <div className="uikit-surface py-4">
          <EmptyState
            variant="first-use"
            size="sm"
            align="center"
            meta="Local or API"
            title="Muse needs a model provider"
            description="Connect local Ollama (free) or add an OpenAI/Gemini API key to start."
            primaryAction={{ label: "Configure Muse", onClick: () => setSetupOpen(true) }}
          />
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

          <div className="muse-thread uikit-surface">
            {state.museMessages.map((m) => (
              <div key={m.id} className={`muse-msg ${m.role}`}>
                <div className="muse-bubble">
                  <div>{m.content}</div>
                  {m.role === "assistant" && (
                    <button
                      type="button"
                      onClick={() => copyReply(m.id, m.content)}
                      aria-label="Copy Muse reply"
                      className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] opacity-70 hover:opacity-100"
                    >
                      <CopyCheck copied={copiedId === m.id} size={12} />
                      <span>{copiedId === m.id ? "Copied" : "Copy"}</span>
                    </button>
                  )}
                </div>
                {m.actions?.map((act) => {
                  const mappedStatus =
                    act.status === "pending"
                      ? "pending"
                      : act.status === "executed"
                        ? "approved"
                        : "denied"
                  const risky = act.kind === "fill_field"
                  return (
                    <ApprovalRequest
                      key={act.id}
                      overline={`Muse action · ${act.kind}`}
                      title={act.label}
                      description={act.detail}
                      risk={risky ? "high" : "low"}
                      icon={<Globe2 size={18} aria-hidden />}
                      allowAlways={false}
                      details={[
                        { label: "Target", value: act.target, mono: true },
                        ...(act.value ? [{ label: "Value", value: act.value, mono: true }] : []),
                      ]}
                      status={mappedStatus}
                      onApprove={() => invoke("muse-confirm-action", { messageId: m.id, actionId: act.id })}
                      onDeny={() => invoke("muse-reject-action", { messageId: m.id, actionId: act.id })}
                    />
                  )
                })}
              </div>
            ))}
            {streaming && (
              <div className="muse-msg assistant">
                <div className="muse-bubble">{streaming.text}</div>
              </div>
            )}
            {state.museBusy && !streaming && (
              <div className="flex items-center gap-2 py-1 text-[12px]">
                <MessageIcon typing size={15} />
                <TextShimmer duration={1.8}>Muse is thinking…</TextShimmer>
              </div>
            )}
            {state.museError && <div className="tab-error-banner" role="alert"><span>{state.museError}</span></div>}
          </div>

          <form
            className="muse-input"
            onSubmit={(e) => { e.preventDefault(); void sendPrompt(prompt) }}
          >
            <input
              aria-label="Ask Muse about this page"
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
