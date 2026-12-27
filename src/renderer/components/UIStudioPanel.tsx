import { useState } from "react"
import { Layers, ShieldCheck, Sparkles, Volume2 } from "lucide-react"
import type { BrowserState } from "../types"
import { Accordion } from "@/components/uistacks/accordion"
import { AlertBanner } from "@/components/uistacks/alert-banner"
import { Badge } from "@/components/uistacks/badge"
import { DonutChart } from "@/components/uistacks/donut-chart"
import { RingStats } from "@/components/uistacks/ring-stats"
import { StatCard } from "@/components/uistacks/stat-card"
import { Switch } from "@/components/uistacks/switch"
import { Tabs } from "@/components/uistacks/tabs"
import { ThemeToggle } from "@/components/uistacks/theme-toggle"
import { ActionButton } from "@/components/hop/action-button"
import { CopyButton } from "@/components/hop/copy-button"
import { StatusPill } from "@/components/hop/status-pill"
import { useSoundSettings } from "@/components/hop/hop-sound"
import { CopyCheck } from "@/components/ui/copy-check"
import { EyeIcon, LockIcon, MessageIcon, ThemeIcon } from "@/components/ui/morphing-icons"
import { Orb } from "@/components/ui/orb"
import { TextShimmer } from "@/components/ui/text-shimmer"

export function UIStudioPanel({
  state,
  invoke,
}: {
  state: BrowserState
  invoke: (a: string, p?: unknown) => Promise<any>
}) {
  const [section, setSection] = useState("overview")
  const [iconOpen, setIconOpen] = useState(false)
  const [copiedDemo, setCopiedDemo] = useState(false)
  const { enabled: soundEnabled, setEnabled: setSoundEnabled } = useSoundSettings()
  const blockedTotal = state.tabs.reduce((acc, t) => acc + (t.blocked || 0), 0)
  const standardTabs = state.tabs.filter((t) => t.mode === "standard").length
  const privateTabs = state.tabs.filter((t) => t.mode === "private").length
  const torVpnTabs = state.tabs.filter((t) => t.mode === "tor" || t.mode === "vpn").length

  return (
    <div className="panel-body uikit-surface">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-surface p-3.5">
        <div className="flex items-center gap-2.5">
          <Orb variant="S3" size={26} label="UI Studio active" />
          <div>
            <div className="flex items-center gap-1.5">
              <strong className="text-[14px] font-semibold">Aether UI Studio</strong>
              <Badge tone="pro" size="sm">Live</Badge>
            </div>
            <p className="text-[11px] text-fg-muted">Hop UI + UI Stacks + Kobra</p>
          </div>
        </div>
        <ThemeToggle
          content="icons"
          value={state.resolvedTheme === "black" ? "dark" : "light"}
          onValueChange={(mode) => invoke("update-settings", { theme: mode === "dark" ? "black" : "white" })}
        />
      </div>

      <Tabs
        variant="pill"
        size="sm"
        layout="stretch"
        label="UI Kit sections"
        value={section}
        onValueChange={setSection}
        items={[
          { value: "overview", label: "Telemetry", icon: <ShieldCheck size={14} /> },
          { value: "kobra", label: "Kobra", icon: <Sparkles size={14} /> },
          { value: "hop", label: "Hop UI", icon: <Layers size={14} /> },
        ]}
      />

      {section === "overview" && (
        <div className="flex flex-col gap-3">
          <StatCard
            label="Session ads & trackers blocked"
            value={blockedTotal}
            delta={100}
            comparison={`${state.tabs.length} tabs active`}
            data={[2, 5, 9, 14, Math.max(14, blockedTotal)]}
          />
          <DonutChart
            title="Tabs by privacy mode"
            totalLabel="Tabs"
            size={136}
            thickness={16}
            slices={[
              { label: "Standard", value: Math.max(standardTabs, 1) },
              { label: "Private", value: privateTabs },
              { label: "Tor / VPN", value: torVpnTabs },
            ]}
          />
          <RingStats
            title="Privacy goals"
            size={128}
            thickness={10}
            rings={[
              { label: "HTTPS + Shield", value: state.settings.shield ? 100 : 0, goal: 100, format: (v) => `${Math.round(v)}%` },
              { label: "3rd-party cookies blocked", value: state.settings.blockThirdPartyCookies ? 100 : 0, goal: 100, format: (v) => `${Math.round(v)}%` },
            ]}
          />
        </div>
      )}

      {section === "kobra" && (
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl border border-[var(--border)] bg-surface p-4">
            <p className="mb-3 text-[12px] font-medium text-fg-muted">Kobra Orbs & Text Shimmer</p>
            <div className="flex flex-wrap items-center gap-3">
              <Orb variant="S2" size={24} label="S2 orbit" />
              <Orb variant="S3" size={24} label="S3 ring" />
              <TextShimmer>Aether streaming response…</TextShimmer>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[12px] font-medium text-fg-muted">Kobra Morphing Icons & CopyCheck</p>
              <button
                type="button"
                className="rounded-md border border-[var(--border)] px-2 py-1 text-[11px]"
                onClick={() => setIconOpen((v) => !v)}
              >
                Toggle state
              </button>
            </div>
            <div className="flex items-center gap-4 text-fg">
              <LockIcon unlocked={iconOpen} size={18} />
              <EyeIcon closed={iconOpen} size={18} />
              <MessageIcon typing={iconOpen} size={18} />
              <ThemeIcon dark={state.resolvedTheme === "black"} size={18} />
              <button
                type="button"
                onClick={() => {
                  setCopiedDemo(true)
                  window.setTimeout(() => setCopiedDemo(false), 1400)
                }}
                aria-label="Test CopyCheck"
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px]"
              >
                <CopyCheck copied={copiedDemo} size={14} />
                {copiedDemo ? "Copied" : "CopyCheck"}
              </button>
            </div>
          </div>

          <Accordion
            variant="contained"
            type="single"
            items={[
              {
                value: "items",
                title: "Installed Kobra modules (11 free standalone)",
                content: "Orb, TextShimmer, CopyCheck, InputOTP, MorphingIcons, CommandMenu, Conversation, HalftoneDots, NavigationMenu, Sound, and Kobra Lint.",
              },
              {
                value: "boundary",
                title: "Token-gated composite boundary",
                content: "Composite Kobra items requiring private tokens remain excluded unless KOBRA_TOKEN is provided.",
              },
            ]}
          />
        </div>
      )}

      {section === "hop" && (
        <div className="flex flex-col gap-3">
          <StatusPill
            tone="success"
            label="Hop UI checkout ready"
            detail="External Razorpay / Stripe / UPI flow"
          />
          <div className="rounded-2xl border border-[var(--border)] bg-surface p-4 flex flex-col gap-3">
            <Switch
              checked={soundEnabled}
              onCheckedChange={setSoundEnabled}
              side="left"
              label="Hop Web Audio feedback"
              description="Subtle synthesized ticks, pops, and snaps on payment interactions."
            />
            <div className="flex items-center gap-2">
              <ActionButton
                label="Ping Filter Sync"
                loadingLabel="Syncing"
                successLabel="Synced"
                onAction={() => invoke("update-filters")}
                className="flex-1"
              />
              <CopyButton value={`Aether ${state.version}`} label="Copy Aether version" />
            </div>
          </div>
          <AlertBanner variant="info" title="30 Hop UI components installed" icon={<Volume2 size={16} />}>
            UpgradeFlow, CheckoutFlow, PaymentPicker, PaymentApproval, PaymentReceipt, SwipeButton, StatusPill, SegmentedTabs, ActionButton, and more are ready in src/components/hop.
          </AlertBanner>
        </div>
      )}
    </div>
  )
}
