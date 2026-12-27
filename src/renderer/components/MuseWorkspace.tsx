import { useEffect, useState } from "react"
import { ArrowLeft, Globe2, Send, Settings2, Trash2 } from "lucide-react"
import type { BrowserState, MuseProvider, TabState } from "../types"
import { isMuseConfigured } from "../../main/muse"
import { ApprovalRequest } from "@/components/uistacks/approval-request"
import { Badge } from "@/components/uistacks/badge"
import { EmptyState } from "@/components/uistacks/empty-state"
import { Switch } from "@/components/uistacks/switch"
import { CopyCheck } from "@/components/ui/copy-check"
import { MessageIcon } from "@/components/ui/morphing-icons"
import { Orb } from "@/components/ui/orb"
import { TextShimmer } from "@/components/ui/text-shimmer"

export function MuseWorkspace({
  state,
  activeTab,
  invoke,
  onBackHome,
}: {
  state: BrowserState
  activeTab: TabState
  invoke: (a: string, p?: unknown) => Promise<any>
  onBackHome?: () => void
}) {
  const cfg = state.settings.museConfig
  const configured = isMuseConfigured(cfg, state.museKeyConfigured)
  const [provider, setProvider] = useState<MuseProvider>(cfg.provider)
  const [model, setModel] = useState(cfg.model)
  const [baseUrl, setBaseUrl] = useState(cfg.baseUrl)
  const [apiKey, setApiKey] = useState("")
  const [prompt, setPrompt] = useState("")
  const [compareTabs, setCompareTabs] = useState(false)
  const [streaming, setStreaming] = useState<{ id: string; text: string } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showConfig, setShowConfig] = useState(!configured)

  useEffect(() => {
    setProvider(cfg.provider)
    setModel(cfg.model)
    setBaseUrl(cfg.baseUrl)
  }, [cfg.provider, cfg.model, cfg.baseUrl])

  useEffect(() => {
    if (!window.aether?.onAiStream) return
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
    setShowConfig(false)
  }

  const sendPrompt = async (text: string) => {
    const clean = text.trim()
    if (!clean || state.museBusy) return
    setPrompt("")
    await invoke("muse-send", { prompt: clean, compareTabs })
  }

  const copyReply = async (id: string, text: string) => {
    try { await navigator.clipboard?.writeText(text) } catch { /* ignore */ }
    setCopiedId(id)
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600)
  }

  const standardTabCount = state.tabs.filter((t) => !t.url.startsWith("aether://") && t.mode === "standard").length

  return (
    <div className="aether-page-canvas uikit-surface">
      <div className="mx-auto grid w-full max-w-[1120px] grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left column: Provider, context & workflows */}
        <aside className="flex flex-col gap-4 rounded-3xl border border-[var(--border)] bg-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {onBackHome && (
                <button
                  type="button"
                  onClick={onBackHome}
                  aria-label="Back to Start Page"
                  className="grid size-8 place-items-center rounded-full border border-[var(--border)] hover:bg-subtle"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                </button>
              )}
              <Orb variant={state.museBusy ? "S3" : "S2"} size={28} label="Muse AI state" />
              <div>
                <h1 className="m-0 text-[16px] font-semibold">Muse AI</h1>
                <p className="text-[11.5px] text-fg-muted">{cfg.provider} · {cfg.model}</p>
              </div>
            </div>
            <Badge tone={configured ? "success" : "warning"} size="sm" dot>
              {configured ? "Ready" : "Setup"}
            </Badge>
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl bg-subtle p-3.5">
            <Switch
              size="sm"
              side="left"
              checked={cfg.sharePageContext}
              onCheckedChange={(v) => invoke("muse-save-config", { config: { sharePageContext: v } })}
              label="Share visible page text"
            />
            {cfg.sharePageContext && (
              <Switch
                size="sm"
                side="left"
                checked={compareTabs}
                onCheckedChange={setCompareTabs}
                label={`Compare open tabs (${standardTabCount})`}
              />
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-[12.5px] font-medium hover:bg-subtle"
            >
              <Settings2 className="size-3.5" aria-hidden /> {showConfig ? "Hide Setup" : "Provider Setup"}
            </button>
            <button
              type="button"
              onClick={() => invoke("muse-clear-chat")}
              aria-label="Clear conversation"
              className="grid size-9 place-items-center rounded-xl border border-[var(--border)] hover:bg-subtle"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          </div>

          {showConfig && (
            <form onSubmit={saveConfig} className="flex flex-col gap-2.5 border-t border-[var(--border)] pt-3">
              <label className="field">
                <span>Model Provider</span>
                <select
                  aria-label="Muse model provider"
                  value={provider}
                  onChange={(e) => {
                    const next = e.target.value as MuseProvider
                    setProvider(next)
                    if (next === "ollama") { setModel("llama3.2"); setBaseUrl("http://127.0.0.1:11434") }
                    if (next === "openai") { setModel("gpt-4o-mini"); setBaseUrl("https://api.openai.com/v1") }
                    if (next === "gemini") { setModel("gemini-2.0-flash"); setBaseUrl("") }
                  }}
                >
                  <option value="ollama">Local Ollama (free, offline)</option>
                  <option value="openai">OpenAI / Compatible API</option>
                  <option value="gemini">Google Gemini API</option>
                </select>
              </label>
              <label className="field">
                <span>Model</span>
                <input aria-label="Muse model name" value={model} onChange={(e) => setModel(e.target.value)} />
              </label>
              {provider !== "gemini" && (
                <label className="field">
                  <span>Endpoint URL</span>
                  <input aria-label="Muse endpoint URL" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
                </label>
              )}
              {provider !== "ollama" && (
                <label className="field">
                  <span>API Key {state.museKeyConfigured ? "(saved)" : "(required)"}</span>
                  <input
                    aria-label="Muse API key"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-… or AIza…"
                  />
                </label>
              )}
              <button type="submit" className="primary-btn">Save Provider</button>
            </form>
          )}

          {configured && (
            <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-3">
              <span className="text-[12px] font-medium text-fg-muted">Quick workflows</span>
              {[
                "Summarize the current page clearly.",
                "Extract key facts, numbers, and links.",
                "Compare open workspace tabs side by side.",
                "Propose browser actions to verify or open sources.",
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => sendPrompt(preset)}
                  className="rounded-xl border border-[var(--border)] px-3 py-2 text-left text-[12px] hover:bg-subtle"
                >
                  {preset}
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Right column: Full conversation & approval requests */}
        <section className="flex min-h-[540px] flex-col justify-between gap-4 rounded-3xl border border-[var(--border)] bg-surface p-6">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto">
            {!configured ? (
              <div className="my-auto flex justify-center py-10">
                <EmptyState
                  variant="first-use"
                  align="center"
                  meta="Local Ollama or Cloud API"
                  title="Connect a provider to start Muse AI"
                  description="Pick Ollama for private offline inference, or add your OpenAI / Gemini API key on the left."
                  primaryAction={{ label: "Open Setup", onClick: () => setShowConfig(true) }}
                />
              </div>
            ) : !state.museMessages.length && !streaming ? (
              <div className="my-auto flex justify-center py-10">
                <EmptyState
                  variant="first-use"
                  align="center"
                  meta={activeTab.url.startsWith("aether://") ? "General assistant" : activeTab.title}
                  title="Ask anything or compare open tabs"
                  description="Muse stays user-approved: every browser navigation or form-fill proposal asks before running."
                />
              </div>
            ) : (
              state.museMessages.map((m) => (
                <div key={m.id} className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-[var(--inverse)] text-[var(--inverse-fg)]"
                        : "border border-[var(--border)] bg-subtle text-fg"
                    }`}
                  >
                    <div>{m.content}</div>
                    {m.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => copyReply(m.id, m.content)}
                        aria-label="Copy Muse answer"
                        className="mt-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] opacity-70 hover:opacity-100"
                      >
                        <CopyCheck copied={copiedId === m.id} size={12} />
                        <span>{copiedId === m.id ? "Copied" : "Copy"}</span>
                      </button>
                    )}
                  </div>
                  {m.actions?.map((act) => (
                    <ApprovalRequest
                      key={act.id}
                      overline={`Muse action · ${act.kind}`}
                      title={act.label}
                      description={act.detail}
                      risk={act.kind === "fill_field" ? "high" : "low"}
                      icon={<Globe2 size={18} aria-hidden />}
                      allowAlways={false}
                      details={[
                        { label: "Target", value: act.target, mono: true },
                        ...(act.value ? [{ label: "Value", value: act.value, mono: true }] : []),
                      ]}
                      status={act.status === "pending" ? "pending" : act.status === "executed" ? "approved" : "denied"}
                      onApprove={() => invoke("muse-confirm-action", { messageId: m.id, actionId: act.id })}
                      onDeny={() => invoke("muse-reject-action", { messageId: m.id, actionId: act.id })}
                    />
                  ))}
                </div>
              ))
            )}

            {streaming && (
              <div className="max-w-[85%] rounded-2xl border border-[var(--border)] bg-subtle px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap text-fg">
                {streaming.text}
              </div>
            )}
            {state.museBusy && !streaming && (
              <div className="flex items-center gap-2 text-[12.5px]">
                <MessageIcon typing size={15} />
                <TextShimmer duration={1.8}>Muse is thinking…</TextShimmer>
              </div>
            )}
            {state.museError && <div className="tab-error-banner" role="alert"><span>{state.museError}</span></div>}
          </div>

          {configured && (
            <form
              onSubmit={(e) => { e.preventDefault(); void sendPrompt(prompt) }}
              className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-subtle px-3.5 py-2"
            >
              <input
                aria-label="Ask Muse AI workspace"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask Muse about your tabs, research, or draft…"
                disabled={state.museBusy}
                className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none"
              />
              <button
                type="submit"
                disabled={state.museBusy || !prompt.trim()}
                aria-label="Send prompt to Muse"
                className="grid size-9 place-items-center rounded-xl bg-[var(--inverse)] text-[var(--inverse-fg)] disabled:opacity-40"
              >
                <Send className="size-4" aria-hidden />
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  )
}
