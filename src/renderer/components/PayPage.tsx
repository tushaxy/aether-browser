import { useState } from "react"
import {
  ArrowLeft, Building2, CheckCircle2, CreditCard, Crown, KeyRound,
  Link2, ShieldCheck, Smartphone, Volume2, VolumeX, Wallet,
} from "lucide-react"
import type { BrowserState } from "../types"
import { ActionButton } from "@/components/hop/action-button"
import { CheckoutFlow } from "@/components/hop/checkout-flow"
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

type PayTab = "checkout" | "plans" | "license"

const PLANS: UpgradePlan[] = [
  {
    id: "free",
    name: "Aether Free",
    monthly: 0,
    yearly: 0,
    features: [
      "Ad-free YouTube & tracker Shields",
      "Bundled Tor & Cloudflare WARP VPN",
      "Muse AI sidebar & local privacy",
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
      "Support independent Aether development",
    ],
  },
]

const METHODS: PaymentMethod[] = [
  {
    id: "upi",
    kind: "upi",
    title: "UPI (GPay, PhonePe, BHIM, Paytm)",
    subtitle: "Opens your linked UPI VPA or external UPI app safely",
    tag: "Direct",
    icon: <Smartphone className="size-4" aria-hidden />,
  },
  {
    id: "card",
    kind: "card",
    title: "RuPay, Visa & Mastercard",
    subtitle: "Hosted Razorpay / Stripe 3-D Secure checkout page",
    icon: <CreditCard className="size-4" aria-hidden />,
  },
  {
    id: "netbanking",
    kind: "netbanking",
    title: "Netbanking",
    subtitle: "HDFC, ICICI, SBI, Axis & major banks",
    icon: <Building2 className="size-4" aria-hidden />,
  },
  {
    id: "wallet",
    kind: "wallet",
    title: "Wallets",
    subtitle: "Amazon Pay, PhonePe Wallet via hosted gateway",
    icon: <Wallet className="size-4" aria-hidden />,
  },
]

export function PayPage({
  state,
  invoke,
  onBackHome,
}: {
  state: BrowserState
  invoke: (a: string, p?: unknown) => Promise<any>
  onBackHome?: () => void
}) {
  const [tab, setTab] = useState<PayTab>("checkout")
  const [amount, setAmount] = useState(149)
  const [upiInput, setUpiInput] = useState(state.settings.upiId || "")
  const [merchantInput, setMerchantInput] = useState(state.settings.merchantName || "Aether")
  const [gatewayUrlInput, setGatewayUrlInput] = useState(state.settings.paymentLink || "")
  const [licenseKey, setLicenseKey] = useState("")
  const [licenseErr, setLicenseErr] = useState("")
  const [receiptOtp, setReceiptOtp] = useState("")
  const [gatewayErr, setGatewayErr] = useState("")
  const { enabled: soundEnabled, setEnabled: setSoundEnabled } = useSoundSettings()

  const activeUpi = (state.settings.upiId || "").trim()
  const activeGateway = (state.settings.paymentLink || "").trim()
  const merchantName = (state.settings.merchantName || "Aether").trim() || "Aether"
  const connected = Boolean(activeUpi || activeGateway)
  const premium = state.settings.premium

  const previewUpiUri = activeUpi
    ? `upi://pay?pa=${encodeURIComponent(activeUpi)}&pn=${encodeURIComponent(merchantName)}&am=${encodeURIComponent(String(amount))}&cu=INR&tn=${encodeURIComponent(`${merchantName} Payment`)}`
    : ""

  const tabItems: { value: PayTab; label: string }[] = [
    { value: "checkout", label: "UPI Checkout" },
    { value: "plans", label: "Plans" },
    { value: "license", label: "License" },
  ]
  const tabIndex = tabItems.findIndex((t) => t.value === tab)

  const saveOwnerConfig = async () => {
    await invoke("update-settings", {
      upiId: upiInput.trim(),
      merchantName: merchantInput.trim() || "Aether",
      paymentLink: gatewayUrlInput.trim(),
    })
  }

  const handleCheckoutPay = async (methodId: string, total: number) => {
    setGatewayErr("")
    if (!connected) {
      setGatewayErr("Link your UPI ID (e.g. yourname@upi) or Razorpay/Stripe URL in the panel on the right first.")
      throw new Error("Gateway not linked")
    }
    await invoke("open-checkout", { methodId, amount: total })
    return { reference: `${merchantName.slice(0, 4).toUpperCase()}-${methodId.toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-6)}` }
  }

  const handleSubscribe = async (planId: string, period: "monthly" | "yearly", methodId: string) => {
    setGatewayErr("")
    if (!connected) {
      setGatewayErr("Link your UPI ID or hosted checkout URL on the right before running live charges.")
      throw new Error("Gateway not linked")
    }
    const amt = period === "yearly" ? 1428 : 149
    await invoke("open-checkout", { planId, period, methodId, amount: amt })
    return { reference: `${merchantName.slice(0, 4).toUpperCase()}-${period.slice(0, 2).toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-6)}` }
  }

  const handleActivateLicense = async () => {
    setLicenseErr("")
    const ok = await invoke("activate-premium", { key: licenseKey.trim().toUpperCase() })
    if (!ok) {
      setLicenseErr("Key must match AETHER-XXXX-XXXX-XXXX (letters and digits).")
      throw new Error("Invalid key")
    }
  }

  const blockedCount = state.tabs.reduce((sum, t) => sum + (t.blocked || 0), 0)

  return (
    <div className="aether-page-canvas uikit-surface">
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hop-line)] pb-5">
          <div className="flex items-center gap-3.5">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                aria-label="Back to Start Page"
                className="grid size-9 place-items-center rounded-full border border-[var(--hop-line)] bg-[var(--hop-surface)] text-[var(--hop-ink)] hover:bg-[var(--hop-mist)]"
              >
                <ArrowLeft className="size-4" aria-hidden />
              </button>
            )}
            <Orb variant={premium || connected ? "S3" : "S2"} size={38} label="Aether Pay status" />
            <div>
              <div className="flex items-center gap-2">
                <Crown className="size-4 text-[var(--hop-ink)]" aria-hidden />
                <h1 className="m-0 text-[22px] font-semibold tracking-tight text-[var(--hop-ink)]">
                  {merchantName} Pay
                </h1>
                <Badge tone={premium ? "pro" : connected ? "success" : "neutral"} size="sm" dot>
                  {premium ? "Premium Active" : connected ? "UPI / Gateway Linked" : "Ready to Link UPI"}
                </Badge>
              </div>
              <p className="mt-1 text-[13px] text-[var(--hop-muted)]">
                {connected ? (
                  <TextShimmer duration={2.8}>
                    {activeUpi ? `Direct UPI linked: ${activeUpi}` : `Hosted gateway linked: ${activeGateway}`}
                  </TextShimmer>
                ) : (
                  "Your private Hop UI checkout page. Link your own UPI ID or Razorpay/Stripe URL whenever ready."
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <StatusPill
              tone={connected ? "success" : "neutral"}
              label={connected ? "Gateway ready" : "Link UPI or URL"}
              detail={activeUpi || (activeGateway ? "External checkout" : "Owner setup on right")}
            />
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              aria-label={soundEnabled ? "Mute Hop checkout audio" : "Enable Hop checkout audio"}
              className="grid size-9 place-items-center rounded-full border border-[var(--hop-line)] bg-[var(--hop-surface)] text-[var(--hop-ink)] hover:bg-[var(--hop-mist)]"
            >
              {soundEnabled ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
          {/* Left: Custom Full-Width Hop UI Checkout */}
          <section className="flex flex-col gap-4 rounded-3xl border border-[var(--hop-line)] bg-[var(--hop-surface)] p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-[280px] flex-1">
                <SegmentedTabs
                  tabs={tabItems}
                  value={tab}
                  onChange={setTab}
                  label="Payment modes"
                  className="w-full"
                />
              </div>
              {tab === "checkout" && (
                <div className="flex items-center gap-1.5">
                  {[149, 499, 1428].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(preset)}
                      className={`rounded-full px-3 py-1 text-[12px] font-medium tabular-nums transition-colors ${
                        amount === preset
                          ? "bg-[var(--hop-ink)] text-[var(--hop-on-ink)]"
                          : "bg-[var(--hop-mist)] text-[var(--hop-muted)] hover:text-[var(--hop-ink)]"
                      }`}
                    >
                      ₹{preset}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {gatewayErr && (
              <AlertBanner variant="warning" title="Connect your UPI or gateway first">
                {gatewayErr}
              </AlertBanner>
            )}

            <TabSwap index={tabIndex}>
              {tab === "checkout" && (
                <div className="pt-1">
                  <CheckoutFlow
                    merchant={merchantName}
                    lines={[
                      { label: `${merchantName} Pro Access`, amount },
                      { label: "Platform & privacy fee", amount: 0 },
                    ]}
                    methods={METHODS}
                    currency="₹"
                    locale="en-IN"
                    pay={handleCheckoutPay}
                    onDone={() => setTab("license")}
                  />
                </div>
              )}

              {tab === "plans" && (
                <div className="pt-1">
                  {premium ? (
                    <div className="rounded-2xl border border-[var(--hop-line)] bg-[var(--hop-mist)] p-5">
                      <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--hop-ink)]">
                        <CheckCircle2 className="size-4 text-[var(--hop-success-text)]" aria-hidden />
                        Aether Premium is active on this device
                      </div>
                      <p className="mt-1.5 text-[13px] text-[var(--hop-muted)]">
                        No further billing action needed.
                      </p>
                    </div>
                  ) : (
                    <UpgradeFlow
                      plans={PLANS}
                      currentPlan="free"
                      methods={METHODS}
                      badge="Save 20%"
                      currency="₹"
                      locale="en-IN"
                      subscribe={handleSubscribe}
                      onDone={() => setTab("license")}
                    />
                  )}
                </div>
              )}

              {tab === "license" && (
                <div className="flex flex-col gap-4 pt-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-4 text-[var(--hop-ink)]" aria-hidden />
                    <h2 className="m-0 text-[15px] font-semibold text-[var(--hop-ink)]">Activate license key</h2>
                  </div>
                  <label className="field">
                    <span>License key</span>
                    <input
                      aria-label="Aether Premium license key"
                      value={licenseKey}
                      placeholder="AETHER-XXXX-XXXX-XXXX"
                      onChange={(e) => {
                        setLicenseErr("")
                        setLicenseKey(e.target.value.toUpperCase())
                      }}
                    />
                  </label>
                  {licenseErr && <p className="text-[12px] text-[var(--hop-danger)]">{licenseErr}</p>}
                  <ActionButton
                    label="Activate License"
                    loadingLabel="Checking"
                    successLabel="Activated"
                    errorLabel="Invalid key"
                    onAction={handleActivateLicense}
                    className="w-full"
                  />
                  <div className="border-t border-[var(--hop-line)] pt-4">
                    <p className="mb-2 text-[12px] font-medium text-[var(--hop-ink)]">
                      6-digit invoice verification code (optional)
                    </p>
                    <InputOTP
                      maxLength={6}
                      value={receiptOtp}
                      onChange={setReceiptOtp}
                      success={receiptOtp.length === 6}
                      aria-label="6-digit invoice verification code"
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
                  </div>
                </div>
              )}
            </TabSwap>

            <p className="border-t border-[var(--hop-line)] pt-3 text-[11.5px] leading-relaxed text-[var(--hop-muted)]">
              Security rule: Hop UI is strictly UI-only. Payments launch your UPI app (`upi://pay`) or Razorpay/Stripe checkout externally. Aether never collects UPI PINs, ATM PINs, or raw card numbers.
            </p>
          </section>

          {/* Right: Owner UPI / Gateway Linking & Live Link Preview */}
          <aside className="flex flex-col gap-4">
            <div className="rounded-3xl border border-[var(--hop-line)] bg-[var(--hop-surface)] p-5">
              <div className="mb-3 flex items-center gap-2">
                <Link2 className="size-4 text-[var(--hop-ink)]" aria-hidden />
                <h2 className="m-0 text-[15px] font-semibold text-[var(--hop-ink)]">Your UPI & Gateway Setup</h2>
              </div>
              <p className="mb-4 text-[12.5px] leading-relaxed text-[var(--hop-muted)]">
                Enter your UPI ID now or anytime later. All checkout buttons on this page route directly to your ID or hosted link.
              </p>

              <div className="flex flex-col gap-3">
                <label className="field">
                  <span>Display / Merchant Name</span>
                  <input
                    aria-label="Display or Merchant Name"
                    value={merchantInput}
                    placeholder="Aether"
                    onChange={(e) => setMerchantInput(e.target.value)}
                  />
                </label>

                <label className="field">
                  <span>Your UPI ID (VPA)</span>
                  <input
                    aria-label="Your UPI ID"
                    value={upiInput}
                    placeholder="yourname@okaxis / yourname@ybl"
                    onChange={(e) => setUpiInput(e.target.value)}
                  />
                </label>

                <label className="field">
                  <span>Hosted Gateway Link (optional Razorpay / Stripe)</span>
                  <input
                    aria-label="Hosted Gateway Link"
                    value={gatewayUrlInput}
                    placeholder="https://rzp.io/l/your-link"
                    onChange={(e) => setGatewayUrlInput(e.target.value)}
                  />
                </label>

                <ActionButton
                  label="Save Payment Details"
                  loadingLabel="Saving"
                  successLabel="Saved"
                  onAction={saveOwnerConfig}
                  className="mt-1 w-full"
                />
              </div>

              {previewUpiUri && (
                <div className="mt-4 border-t border-[var(--hop-line)] pt-4">
                  <CopyField
                    label="Live UPI Payment Link"
                    value={previewUpiUri}
                    content="link"
                    size="sm"
                  />
                </div>
              )}
            </div>

            <StatCard
              label="Ads & trackers blocked this session"
              value={blockedCount}
              comparison={`${state.tabs.length} open tabs shielded`}
              data={[2, 6, 11, 16, Math.max(16, blockedCount)]}
            />

            <div className="flex items-center justify-between rounded-2xl border border-[var(--hop-line)] bg-[var(--hop-surface)] px-4 py-3 text-[12px]">
              <span className="flex items-center gap-2 font-medium text-[var(--hop-ink)]">
                <ShieldCheck className="size-4 text-[var(--hop-success-text)]" aria-hidden />
                NPCI UPI Intent & 3-D Secure safe
              </span>
              <Badge tone="success" size="sm">Verified UI</Badge>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
