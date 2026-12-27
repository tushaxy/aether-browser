import { useState } from "react"
import { Building2, CheckCircle2, CreditCard, Crown, KeyRound, ShieldCheck, Smartphone, Volume2, VolumeX, Wallet } from "lucide-react"
import type { BrowserState } from "../types"
import { ActionButton } from "@/components/hop/action-button"
import { useSoundSettings } from "@/components/hop/hop-sound"
import type { PaymentMethod } from "@/components/hop/payment-picker"
import { SegmentedTabs, TabSwap } from "@/components/hop/segmented-tabs"
import { StatusPill } from "@/components/hop/status-pill"
import { UpgradeFlow, type UpgradePlan } from "@/components/hop/upgrade-flow"
import { AlertBanner } from "@/components/uistacks/alert-banner"
import { Badge } from "@/components/uistacks/badge"
import { CopyField } from "@/components/uistacks/copy-field"
import { StatCard } from "@/components/uistacks/stat-card"
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp"
import { Orb } from "@/components/ui/orb"
import { TextShimmer } from "@/components/ui/text-shimmer"

type GatewayTab = "upgrade" | "license" | "gateway"

const AETHER_PLANS: UpgradePlan[] = [
  {
    id: "free",
    name: "Aether Free",
    monthly: 0,
    yearly: 0,
    features: [
      "Ad-free YouTube & tracker Shields",
      "Bundled Tor & Cloudflare WARP VPN",
      "Muse AI sidebar & local-first privacy",
    ],
  },
  {
    id: "premium",
    name: "Aether Premium",
    monthly: 149,
    yearly: 119,
    features: [
      "Everything in Free forever",
      "Priority filter list & Electron updates",
      "Direct support for Aether development",
    ],
  },
]

const PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: "upi",
    kind: "upi",
    title: "UPI AutoPay / Instant App",
    subtitle: "GPay, PhonePe, BHIM, Paytm — approved in your UPI app",
    tag: "Instant",
    icon: <Smartphone className="size-4" aria-hidden />,
  },
  {
    id: "card",
    kind: "card",
    title: "RuPay, Visa & Mastercard",
    subtitle: "Hosted Razorpay / Stripe 3-D Secure checkout",
    icon: <CreditCard className="size-4" aria-hidden />,
  },
  {
    id: "netbanking",
    kind: "netbanking",
    title: "Netbanking",
    subtitle: "HDFC, ICICI, SBI, Axis & 40+ Indian banks",
    icon: <Building2 className="size-4" aria-hidden />,
  },
  {
    id: "wallet",
    kind: "wallet",
    title: "Wallets",
    subtitle: "Amazon Pay, PhonePe Wallet via gateway",
    icon: <Wallet className="size-4" aria-hidden />,
  },
]

export function PremiumGateway({
  state,
  invoke,
  onOpenSettings,
}: {
  state: BrowserState
  invoke: (a: string, p?: unknown) => Promise<any>
  onOpenSettings?: () => void
}) {
  const [tab, setTab] = useState<GatewayTab>("upgrade")
  const [licenseKey, setLicenseKey] = useState("")
  const [licenseError, setLicenseError] = useState("")
  const [gatewayMsg, setGatewayMsg] = useState("")
  const [verifyOtp, setVerifyOtp] = useState("")
  const [otpChecked, setOtpChecked] = useState<"idle" | "valid" | "invalid">("idle")
  const { enabled: soundEnabled, setEnabled: setSoundEnabled } = useSoundSettings()

  const premium = state.settings.premium
  const paymentLink = (state.settings.paymentLink || "").trim()
  const upiId = (state.settings.upiId || "").trim()
  const gatewayConnected = Boolean(paymentLink || upiId)
  const blockedTotal = state.tabs.reduce((sum, t) => sum + (t.blocked || 0), 0)

  const tabs: { value: GatewayTab; label: string }[] = [
    { value: "upgrade", label: "Plans" },
    { value: "license", label: "License Key" },
    { value: "gateway", label: "Gateway" },
  ]
  const tabIndex = tabs.findIndex((t) => t.value === tab)

  const handleSubscribe = async (planId: string, period: "monthly" | "yearly", methodId: string) => {
    setGatewayMsg("")
    if (!gatewayConnected) {
      setGatewayMsg("No UPI ID or payment gateway URL is connected yet. Open Aether Pay to link your UPI.")
      throw new Error("Payment link not configured")
    }
    await invoke("open-checkout", { planId, period, methodId })
    const stamp = Date.now().toString(36).toUpperCase().slice(-6)
    return { reference: `AETH-${methodId.toUpperCase()}-${stamp}` }
  }

  const handleActivateKey = async () => {
    setLicenseError("")
    const cleaned = licenseKey.trim().toUpperCase()
    const ok = await invoke("activate-premium", { key: cleaned })
    if (!ok) {
      setLicenseError("Expected format AETHER-XXXX-XXXX-XXXX (letters and digits).")
      throw new Error("Invalid license key")
    }
  }

  return (
    <div className="panel-body premium-panel uikit-surface">
      <div className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--hop-line)] bg-[var(--hop-surface)] p-4">
        <div className="flex items-center gap-3">
          <Orb variant={premium ? "S3" : "S2"} size={36} label={premium ? "Premium active" : "Aether Free"} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crown className="size-4 text-[var(--hop-ink)]" aria-hidden />
              <h3 className="m-0 text-[15px] font-semibold text-[var(--hop-ink)]">Aether Premium</h3>
              <Badge tone={premium ? "pro" : "neutral"} size="sm" dot>
                {premium ? "Active" : "Free"}
              </Badge>
            </div>
            <p className="mt-1 text-[12px] text-[var(--hop-muted)]">
              {premium ? (
                <TextShimmer duration={2.6}>Thank you for supporting independent privacy software.</TextShimmer>
              ) : (
                "Ad-free YouTube Shields, Tor & WARP stay free forever."
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          aria-label={soundEnabled ? "Mute Hop checkout sounds" : "Enable Hop checkout sounds"}
          title={soundEnabled ? "Checkout audio on" : "Checkout audio muted"}
          className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--hop-line)] text-[var(--hop-ink)] hover:bg-[var(--hop-mist)]"
        >
          {soundEnabled ? <Volume2 className="size-3.5" aria-hidden /> : <VolumeX className="size-3.5" aria-hidden />}
        </button>
      </div>

      <button
        type="button"
        onClick={() => invoke("new-tab", { url: "aether://pay" })}
        className="w-full rounded-full bg-[var(--hop-ink)] px-4 py-2 text-[12.5px] font-medium text-[var(--hop-on-ink)] hover:opacity-90"
      >
        Open Full Payment & UPI Page (aether://pay)
      </button>

      <StatusPill
        tone={premium ? "success" : gatewayConnected ? "working" : "neutral"}
        label={premium ? "License verified" : gatewayConnected ? "Gateway connected" : "Gateway setup required"}
        detail={
          premium
            ? "Aether Premium unlocked on this device"
            : upiId
              ? `UPI linked: ${upiId}`
              : paymentLink
                ? "Opens external Razorpay / Stripe checkout"
                : "Link UPI or URL on aether://pay"
        }
      />

      <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} label="Aether Premium sections" className="w-full" />

      <TabSwap index={tabIndex}>
        {tab === "upgrade" && (
          <div className="flex flex-col gap-3">
            {!gatewayConnected && !premium && (
              <AlertBanner
                variant="warning"
                title="Payment link not connected"
                action={onOpenSettings ? { label: "Open Settings", onClick: onOpenSettings } : undefined}
              >
                Payments stay strictly external (Razorpay / Stripe / UPI). Add your checkout URL in Settings → Premium before billing.
              </AlertBanner>
            )}
            {gatewayMsg && (
              <AlertBanner variant="danger" title="Checkout unavailable">
                {gatewayMsg}
              </AlertBanner>
            )}
            {premium ? (
              <div className="rounded-2xl border border-[var(--hop-line)] bg-[var(--hop-surface)] p-4">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--hop-ink)]">
                  <CheckCircle2 className="size-4 text-[var(--hop-success-text,#0b7a4c)]" aria-hidden />
                  Aether Premium is active on this device
                </div>
                <p className="mt-1.5 text-[12px] text-[var(--hop-muted)]">
                  Your local license flag is unlocked. You can review your protection metrics below.
                </p>
              </div>
            ) : (
              <UpgradeFlow
                plans={AETHER_PLANS}
                currentPlan="free"
                methods={PAYMENT_METHODS}
                badge="Save 20%"
                currency="₹"
                locale="en-IN"
                subscribe={handleSubscribe}
                onDone={() => setTab("license")}
              />
            )}
            <p className="text-[11px] leading-relaxed text-[var(--hop-muted)]">
              Safety guarantee: Hop UI opens your external Razorpay/Stripe gateway only. Aether never collects UPI PINs, ATM PINs, or raw card numbers.
            </p>
          </div>
        )}

        {tab === "license" && (
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--hop-line)] bg-[var(--hop-surface)] p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-[var(--hop-ink)]" aria-hidden />
              <strong className="text-[13px] font-semibold text-[var(--hop-ink)]">Activate with license key</strong>
            </div>
            <label className="field">
              <span>Already paid? Enter your license key</span>
              <input
                value={licenseKey}
                placeholder="AETHER-XXXX-XXXX-XXXX"
                onChange={(e) => {
                  setLicenseError("")
                  setLicenseKey(e.target.value.toUpperCase())
                }}
              />
            </label>
            {licenseError && <p className="text-[12px] text-[var(--hop-danger-text,#c42f35)]">{licenseError}</p>}
            <ActionButton
              label="Activate Premium"
              loadingLabel="Verifying key"
              successLabel="Premium unlocked"
              errorLabel="Invalid key"
              onAction={handleActivateKey}
              className="w-full"
            />
            <div className="mt-2 border-t border-[var(--hop-line)] pt-3">
              <p className="mb-2 text-[12px] font-medium text-[var(--hop-ink)]">
                Optional 6-digit receipt confirmation code
              </p>
              <InputOTP
                maxLength={6}
                value={verifyOtp}
                onChange={(val) => {
                  setVerifyOtp(val)
                  setOtpChecked(val.length === 6 ? "valid" : "idle")
                }}
                success={otpChecked === "valid"}
                aria-label="6-digit checkout receipt confirmation code"
              >
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                </InputOTPGroup>
                <InputOTPSeparator />
                <InputOTPGroup>
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
              <p className="mt-1.5 text-[11px] text-[var(--hop-muted)]">
                For Aether invoice confirmation only — never enter bank OTPs or UPI PINs here.
              </p>
            </div>
          </div>
        )}

        {tab === "gateway" && (
          <div className="flex flex-col gap-3">
            <StatCard
              label="Ads & trackers blocked this session"
              value={blockedTotal}
              comparison={`${state.tabs.length} open tabs protected`}
              data={[4, 9, 12, 18, Math.max(blockedTotal, 18)]}
            />
            {paymentLink ? (
              <CopyField
                label="Connected Razorpay / Stripe link"
                value={paymentLink}
                content="link"
              />
            ) : (
              <AlertBanner
                variant="info"
                title="Hosted payment link not set"
                action={onOpenSettings ? { label: "Configure in Settings", onClick: onOpenSettings } : undefined}
              >
                Connect your Razorpay Payment Page or Stripe Payment Link in Settings to launch real checkouts.
              </AlertBanner>
            )}
            <div className="flex items-center justify-between rounded-xl border border-[var(--hop-line)] bg-[var(--hop-surface)] px-3.5 py-2.5 text-[12px]">
              <span className="flex items-center gap-2 text-[var(--hop-ink)]">
                <ShieldCheck className="size-4 text-[var(--hop-success-text,#0b7a4c)]" aria-hidden />
                External 3-D Secure & NPCI compliant
              </span>
              <Badge tone="success" size="sm">UI-only</Badge>
            </div>
          </div>
        )}
      </TabSwap>
    </div>
  )
}
