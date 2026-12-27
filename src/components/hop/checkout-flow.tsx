import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PaymentPicker, type PaymentMethod } from "./payment-picker";
import { PaymentReceipt } from "./payment-receipt";
import { StatusPill } from "./status-pill";
import { SwipeButton } from "./swipe-button";

export interface CheckoutLine {
  label: string;
  amount: number;
}

export interface CheckoutFlowProps {
  /** Who is being paid, e.g. "Mango Mart". */
  merchant: string;
  /** Order lines; the total is their sum. */
  lines: CheckoutLine[];
  methods: PaymentMethod[];
  defaultMethod?: string;
  /**
   * Take the payment through your gateway or UPI: open the app or secure page,
   * then resolve with a reference once your backend confirms. Reject if it fails.
   * Hop never sees card details or UPI PINs.
   */
  pay: (methodId: string, total: number) => Promise<{ reference: string }>;
  onDone?: () => void;
  currency?: string;
  locale?: string;
  className?: string;
}

type Step = "review" | "paying" | "done" | "failed";
const spring = { type: "spring", bounce: 0.15, duration: 0.5 } as const;

/**
 * A checkout built from Hop parts: the order and how to pay on one screen,
 * slide to pay, a status pill while the payment app or bank approves, then a
 * receipt. A failure gets its own calm receipt and a way back.
 */
export function CheckoutFlow({ merchant, lines, methods, defaultMethod, pay, onDone, currency = "₹", locale = "en-IN", className = "" }: CheckoutFlowProps) {
  const [step, setStep] = useState<Step>("review");
  const [method, setMethod] = useState(defaultMethod ?? methods.find((m) => !m.disabled)?.id ?? "");
  const [phase, setPhase] = useState(0);
  const [reference, setReference] = useState("");
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;
  const chosen = methods.find((m) => m.id === method);
  const via = chosen?.kind === "card" ? "card" : chosen?.title ?? "UPI";

  async function start() {
    setStep("paying");
    setPhase(0);
    const t1 = window.setTimeout(() => setPhase(1), 900);
    const t2 = window.setTimeout(() => setPhase(2), 2000);
    try {
      const [res] = await Promise.all([pay(method, total), new Promise((r) => setTimeout(r, 2600))]);
      setReference(res.reference);
      setStep("done");
    } catch {
      setStep("failed");
    } finally {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    }
  }

  const phases = [`Opening ${via}`, "Waiting for your approval", "Confirming with the bank"];

  let body: ReactNode;
  if (step === "review") {
    body = (
      <div>
        <dl className="flex flex-col gap-1.5 text-[13px]">
          {lines.map((l) => (
            <div key={l.label} className="flex justify-between gap-3">
              <dt className="text-[var(--hop-body)]">{l.label}</dt>
              <dd className="tabular-nums text-[var(--hop-ink)]">{fmt(l.amount)}</dd>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-3 border-t border-[var(--hop-line)] pt-2.5 text-[15px] font-semibold text-[var(--hop-ink)]">
            <dt>Total</dt>
            <dd className="tabular-nums">{fmt(total)}</dd>
          </div>
        </dl>
        <div className="mt-5">
          <PaymentPicker methods={methods} value={method} onChange={setMethod} label="Pay with" />
        </div>
        <SwipeButton
          key={method}
          className="mt-5"
          label={`Slide to pay ${fmt(total)}`}
          loadingLabel="Starting"
          successLabel="Starting"
          resetAfter={0}
          onConfirm={() => new Promise((r) => setTimeout(r, 350)).then(start)}
        />
      </div>
    );
  } else if (step === "paying") {
    body = (
      <div className="flex flex-col items-center py-10 text-center" aria-live="polite">
        <StatusPill label={phases[phase]} detail={`${fmt(total)} to ${merchant}`} tone="working" />
        <p className="mt-5 max-w-[17rem] text-[13px] text-[var(--hop-muted)]">
          {chosen?.kind === "upi" ? "Approve the payment in your UPI app with your PIN. Hop never sees it." : "Finish on your bank's secure page if it asks."}
        </p>
      </div>
    );
  } else {
    const ok = step === "done";
    body = (
      <PaymentReceipt
        status={ok ? "success" : "failed"}
        amount={total}
        currency={currency}
        locale={locale}
        title={ok ? `Paid to ${merchant}` : "Payment didn't go through"}
        subtitle={ok ? `With ${via}` : "No money left your account."}
        rows={ok ? [{ label: "Reference", value: reference, copy: reference }] : undefined}
        actions={
          <button
            type="button"
            onClick={() => (ok ? onDone?.() : setStep("review"))}
            className="h-11 w-full rounded-full bg-[var(--hop-ink)] text-[14px] font-medium text-[var(--hop-on-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
          >
            {ok ? "Done" : "Try again"}
          </button>
        }
      />
    );
  }

  return (
    <div className={className}>
      <div className="mb-4 flex h-8 items-center gap-2">
        <p className="flex-1 truncate text-[14px] font-medium text-[var(--hop-ink)]">{step === "review" ? `Pay ${merchant}` : step === "paying" ? "Paying" : "Checkout"}</p>
        {step === "failed" && (
          <button
            type="button"
            onClick={() => setStep("review")}
            className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-[13px] text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
        )}
      </div>
      <AutoHeight>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: -24, filter: "blur(4px)" }}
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
