import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { NumberTicker } from "./number-ticker";
import { PaymentPicker, type PaymentMethod } from "./payment-picker";
import { PaymentReceipt } from "./payment-receipt";
import { PricingToggle } from "./pricing-toggle";
import { SwipeButton } from "./swipe-button";

export interface UpgradePlan {
  id: string;
  name: string;
  /** Price per month when billed monthly. */
  monthly: number;
  /** Price per month when billed yearly. */
  yearly: number;
  features: string[];
}

export interface UpgradeFlowProps {
  plans: UpgradePlan[];
  /** The plan they're on now; it can't be picked. */
  currentPlan?: string;
  methods: PaymentMethod[];
  /** Savings badge on Yearly, e.g. "Save 20%". */
  badge?: string;
  /** Start the subscription through your gateway or UPI AutoPay. Resolve with a reference. */
  subscribe: (planId: string, period: "monthly" | "yearly", methodId: string) => Promise<{ reference: string }>;
  onDone?: () => void;
  currency?: string;
  locale?: string;
  className?: string;
}

type Step = "choose" | "pay" | "done";
const spring = { type: "spring", bounce: 0.15, duration: 0.5 } as const;

/**
 * Moving to a paid plan in three calm steps: pick a plan and billing period
 * with prices that roll, choose how to pay with the renewal spelled out, then
 * a receipt that says what you now have.
 */
export function UpgradeFlow({ plans, currentPlan, methods, badge = "Save 20%", subscribe, onDone, currency = "₹", locale = "en-IN", className = "" }: UpgradeFlowProps) {
  const [step, setStep] = useState<Step>("choose");
  const [dir, setDir] = useState(1);
  const [period, setPeriod] = useState<"monthly" | "yearly">("yearly");
  const firstPaid = plans.find((p) => p.id !== currentPlan)?.id ?? plans[0]?.id;
  const [planId, setPlanId] = useState(firstPaid);
  const [method, setMethod] = useState(methods.find((m) => !m.disabled)?.id ?? "");
  const [reference, setReference] = useState("");
  const plan = plans.find((p) => p.id === planId)!;
  const perMonth = period === "yearly" ? plan.yearly : plan.monthly;
  const charge = period === "yearly" ? plan.yearly * 12 : plan.monthly;
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;
  const go = (s: Step, d: number) => {
    setDir(d);
    setStep(s);
  };

  let body: ReactNode;
  if (step === "choose") {
    body = (
      <div>
        <div className="flex justify-center">
          <PricingToggle value={period} onChange={setPeriod} badge={badge} />
        </div>
        <div role="radiogroup" aria-label="Plan" className="mt-4 flex flex-col gap-2">
          {plans.map((p) => {
            const isCurrent = p.id === currentPlan;
            const on = p.id === planId;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={isCurrent}
                onClick={() => setPlanId(p.id)}
                className={`rounded-xl p-3.5 text-left outline-none transition-shadow focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${
                  on ? "ring-[1.5px] ring-[var(--hop-ink)]" : "ring-1 ring-[var(--hop-line)]"
                } ${isCurrent ? "opacity-60" : ""}`}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-medium text-[var(--hop-ink)]">
                    {p.name} {isCurrent && <span className="text-[12px] font-normal text-[var(--hop-muted)]">Current plan</span>}
                  </span>
                  <span className="flex items-baseline gap-1">
                    <NumberTicker value={period === "yearly" ? p.yearly : p.monthly} prefix={currency} locale={locale} className="text-[18px] font-semibold text-[var(--hop-ink)]" />
                    <span className="text-[12px] text-[var(--hop-muted)]">/mo</span>
                  </span>
                </span>
                <span className="mt-2 flex flex-col gap-1">
                  {p.features.map((f) => (
                    <span key={f} className="flex items-center gap-2 text-[12px] text-[var(--hop-body)]">
                      <Check className="size-3.5 text-[var(--hop-success-text,#0b7a4c)]" aria-hidden /> {f}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => go("pay", 1)}
          className="mt-5 h-12 w-full rounded-full bg-[var(--hop-ink)] text-[14px] font-medium text-[var(--hop-on-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
        >
          Continue with {plan.name}
        </motion.button>
      </div>
    );
  } else if (step === "pay") {
    body = (
      <div>
        <div className="rounded-xl bg-[var(--hop-mist)] p-3.5">
          <p className="flex items-baseline justify-between gap-3 text-[14px] font-medium text-[var(--hop-ink)]">
            {plan.name}, {period}
            <span className="tabular-nums">{fmt(charge)}</span>
          </p>
          <p className="mt-1 text-[12px] text-[var(--hop-muted)]">
            {period === "yearly" ? `${fmt(perMonth)} a month, billed once a year. ` : "Billed every month. "}
            Renews automatically; cancel any time.
          </p>
        </div>
        <div className="mt-5">
          <PaymentPicker methods={methods} value={method} onChange={setMethod} label="Pay with" />
        </div>
        <SwipeButton
          className="mt-5"
          label={`Slide to pay ${fmt(charge)}`}
          loadingLabel="Setting up"
          successLabel="Subscribed"
          resetAfter={0}
          onConfirm={async () => {
            const r = await subscribe(plan.id, period, method);
            setReference(r.reference);
            window.setTimeout(() => go("done", 1), 500);
          }}
        />
      </div>
    );
  } else {
    body = (
      <PaymentReceipt
        status="success"
        amount={charge}
        currency={currency}
        locale={locale}
        title={`You're on ${plan.name}`}
        subtitle={period === "yearly" ? "Renews in a year" : "Renews next month"}
        rows={[{ label: "Reference", value: reference, copy: reference }]}
        actions={
          <button
            type="button"
            onClick={onDone}
            className="h-11 w-full rounded-full bg-[var(--hop-ink)] text-[14px] font-medium text-[var(--hop-on-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
          >
            Start using {plan.name}
          </button>
        }
      />
    );
  }

  return (
    <div className={className}>
      <div className="mb-4 flex h-8 items-center gap-2">
        {step === "pay" && (
          <button
            type="button"
            onClick={() => go("choose", -1)}
            aria-label="Back to plans"
            className="grid size-8 place-items-center rounded-full text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </button>
        )}
        <p className="flex-1 truncate text-[14px] font-medium text-[var(--hop-ink)]">{step === "choose" ? "Choose a plan" : step === "pay" ? "Pay" : "Upgraded"}</p>
      </div>
      <AutoHeight>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: 24 * dir, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: -24 * dir, filter: "blur(4px)" }}
            transition={spring}
          >
            {body}
          </motion.div>
        </AnimatePresence>
      </AutoHeight>
    </div>
  );
}

/** Animates its height to fit whatever step is inside. */
function AutoHeight({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | "auto">("auto");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <motion.div animate={{ height: h }} transition={spring} className="overflow-clip [overflow-clip-margin:8px]">
      <div ref={ref}>{children}</div>
    </motion.div>
  );
}
