import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Loader2, ShieldCheck, ShieldX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AmountInput } from "./amount-input";
import { useHopSound } from "./hop-sound";
import { PaymentReceipt } from "./payment-receipt";
import { StatusPill } from "./status-pill";
import { SwipeButton } from "./swipe-button";

export interface Recipient {
  name: string;
  /** UPI ID, phone or account, e.g. "priya@okhdfc". */
  handle: string;
  /** Avatar colour. */
  color?: string;
}

export interface SendMoneyFlowProps {
  recipient: Recipient;
  /** Most they can send. */
  balance: number;
  /** Where the money comes from, e.g. "HDFC Bank ••4417". */
  fromAccount: string;
  currency?: string;
  locale?: string;
  /**
   * Asks the person to approve the payment with their UPI PIN. Open your PSP
   * SDK's PIN screen (NPCI's common library) or a UPI intent to their UPI app
   * here. The PIN is typed on that secure screen; this flow never sees it.
   * Resolve true once they approve, false if they back out.
   */
  authorize: (amount: number) => Promise<boolean>;
  /** Seconds before offering to open the approval screen again. */
  reopenAfter?: number;
  /** Confirm the payment went through. Resolve with a reference, reject if it failed. */
  onPay: (amount: number) => Promise<{ reference: string }>;
  /** Called from the receipt's Done button. */
  onDone?: () => void;
  /** One-tap amounts on the first step. */
  quickAmounts?: number[];
  className?: string;
}

type Step = "amount" | "review" | "approve" | "paying" | "done" | "failed";
const ORDER: Step[] = ["amount", "review", "approve", "paying", "done", "failed"];
const spring = { type: "spring", bounce: 0.15, duration: 0.5 } as const;

/**
 * A full send-money flow in one component: pick an amount, review and slide to
 * pay, approve with UPI PIN on the secure screen, watch it go through, get a
 * receipt. Every step slides in the direction you're going, the card resizes
 * to fit, and Back is always one tap away until the money has left.
 *
 * UPI rules: apps never collect the UPI PIN. It is entered only inside NPCI's
 * common library, opened by your PSP's SDK or the person's UPI app. So this
 * flow hands off to `authorize()` and waits, calmly, for the answer.
 */
export function SendMoneyFlow({
  recipient,
  balance,
  fromAccount,
  currency = "₹",
  locale = "en-IN",
  authorize,
  reopenAfter = 12,
  onPay,
  onDone,
  quickAmounts = [100, 500, 1000],
  className = "",
}: SendMoneyFlowProps) {
  const [step, setStep] = useState<Step>("amount");
  const [value, setValue] = useState("");
  const [payLabel, setPayLabel] = useState(0);
  const [reference, setReference] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [approval, setApproval] = useState<"waiting" | "cancelled">("waiting");
  const [canReopen, setCanReopen] = useState(false);
  const attempt = useRef(0);
  const reopenTimer = useRef<number | undefined>(undefined);
  const play = useHopSound();
  const prev = useRef<Step>("amount");
  const dir = ORDER.indexOf(step) >= ORDER.indexOf(prev.current) ? 1 : -1;
  prev.current = step;

  const amount = Number(value || "0");
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;
  const canContinue = amount > 0 && amount <= balance;

  // Height follows the current step.
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // While paying, walk the pill through its states.
  const payingSteps = ["Contacting your bank", `Paying ${recipient.name.split(" ")[0]}`, "Confirming"];
  useEffect(() => {
    if (step !== "paying") return;
    setPayLabel(0);
    const a = window.setTimeout(() => setPayLabel(1), 900);
    const b = window.setTimeout(() => setPayLabel(2), 1800);
    return () => [a, b].forEach(window.clearTimeout);
  }, [step]);

  async function pay() {
    setStep("paying");
    const started = Date.now();
    try {
      const res = await onPay(amount);
      await new Promise((r) => setTimeout(r, Math.max(0, 2400 - (Date.now() - started))));
      setReference(res.reference);
      setPaidAt(new Date().toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }));
      setStep("done");
    } catch {
      setStep("failed");
    }
  }

  /** Hand off to the secure PIN screen and wait. A newer attempt or a cancel wins over a late answer. */
  async function requestApproval() {
    const mine = ++attempt.current;
    setApproval("waiting");
    setCanReopen(false);
    window.clearTimeout(reopenTimer.current);
    reopenTimer.current = window.setTimeout(() => setCanReopen(true), reopenAfter * 1000);
    let ok = false;
    try {
      ok = await authorize(amount);
    } catch {
      ok = false;
    }
    if (mine !== attempt.current) return;
    window.clearTimeout(reopenTimer.current);
    if (ok) pay();
    else {
      setApproval("cancelled");
      play("wrong");
    }
  }

  function cancelApproval() {
    attempt.current++;
    window.clearTimeout(reopenTimer.current);
    setStep("review");
  }

  useEffect(() => () => window.clearTimeout(reopenTimer.current), []);

  function restart() {
    setValue("");
    setStep("amount");
    onDone?.();
  }

  const back: (() => void) | null =
    step === "review" ? () => setStep("amount") : step === "approve" ? cancelApproval : null;

  let body: ReactNode;
  if (step === "amount") {
    body = (
      <>
        <RecipientRow recipient={recipient} />
        <AmountInput
          value={value}
          onChange={setValue}
          currency={currency}
          locale={locale}
          max={balance}
          quickAmounts={quickAmounts}
          hint={`From ${fromAccount} · ${fmt(balance)} available`}
          className="mt-5"
        />
        <PrimaryButton disabled={!canContinue} onClick={() => setStep("review")}>
          Continue
        </PrimaryButton>
      </>
    );
  } else if (step === "review") {
    body = (
      <>
        <p className="text-center text-[13px] text-[var(--hop-muted)]">You're sending</p>
        <p className="mt-1 text-center text-[40px] leading-tight font-semibold tracking-[-0.04em] tabular-nums">
          <span className="mr-[0.06em] align-[0.22em] text-[0.62em] leading-none font-medium">{currency}</span>
          {amount.toLocaleString(locale)}
        </p>
        <dl className="mt-5 rounded-2xl bg-[var(--hop-mist)] px-4 py-1 text-[13px]">
          {[
            ["To", `${recipient.name}`],
            ["UPI ID", recipient.handle],
            ["From", fromAccount],
            ["Fee", `${currency}0`],
          ].map(([k, v], i) => (
            <div key={k} className={`flex h-11 items-center justify-between ${i ? "border-t border-black/[0.06]" : ""}`}>
              <dt className="text-[var(--hop-muted)]">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <SwipeButton
          label={`Slide to pay ${fmt(amount)}`}
          loadingLabel="Opening UPI"
          successLabel="Approve in UPI"
          resetAfter={0}
          onConfirm={() =>
            new Promise((r) => setTimeout(r, 450)).then(() => {
              setStep("approve");
              requestApproval();
            })
          }
          className="mt-5"
        />
      </>
    );
  } else if (step === "approve") {
    const cancelled = approval === "cancelled";
    body = (
      <div className="flex flex-col items-center py-2 text-center" aria-live="polite">
        <span className="relative grid size-14 place-items-center">
          {!cancelled && (
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-full bg-[var(--hop-accent)]/15"
              animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
            />
          )}
          <span
            className={`relative grid size-12 place-items-center rounded-full transition-colors duration-300 ${
              cancelled ? "bg-[var(--hop-danger)]/10" : "bg-[var(--hop-mist)]"
            }`}
          >
            {cancelled ? (
              <ShieldX className="size-5 text-[var(--hop-danger)]" aria-hidden />
            ) : (
              <ShieldCheck className="size-5 text-[var(--hop-accent)]" aria-hidden />
            )}
          </span>
        </span>
        <p className="mt-3 font-semibold">{cancelled ? "Approval cancelled" : "Approve with your UPI PIN"}</p>
        <p className="mt-1 text-[13px] text-[var(--hop-muted)]">
          {fmt(amount)} to {recipient.name}
        </p>
        {cancelled ? (
          <>
            <p className="mt-4 max-w-[17rem] text-[13px] text-[var(--hop-body,#333)]">No money left your account. You can try again or change the amount.</p>
            <PrimaryButton onClick={requestApproval} className="mt-5">
              Try again
            </PrimaryButton>
            <button
              type="button"
              onClick={cancelApproval}
              className="mt-2 h-11 w-full rounded-full text-[14px] font-medium text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
            >
              Back to review
            </button>
          </>
        ) : (
          <>
            <p className="mt-4 max-w-[17rem] text-[13px] text-[var(--hop-body,#333)]">
              Enter your UPI PIN on the secure screen that opens. This app never sees it.
            </p>
            <p className="mt-4 flex items-center gap-1.5 text-[13px] text-[var(--hop-muted)]">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> Waiting for your approval
            </p>
            <div className="mt-4 flex h-11 items-center">
              <AnimatePresence initial={false}>
                {canReopen && (
                  <motion.button
                    type="button"
                    onClick={requestApproval}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring}
                    className="h-11 rounded-full px-4 text-[13px] font-medium text-[var(--hop-accent-text,#1a6fd6)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                  >
                    Didn't see it? Open the PIN screen again
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>
    );
  } else if (step === "paying") {
    body = (
      <div className="flex h-56 flex-col items-center justify-center">
        <StatusPill label={payingSteps[payLabel]} detail={`${fmt(amount)} · ${recipient.handle}`} tone="working" />
        <p className="mt-5 text-[13px] text-[var(--hop-muted)]">Keep this screen open</p>
      </div>
    );
  } else {
    const ok = step === "done";
    body = (
      <PaymentReceipt
        status={ok ? "success" : "failed"}
        amount={amount}
        currency={currency}
        locale={locale}
        title={ok ? `Paid to ${recipient.name}` : "Payment didn't go through"}
        subtitle={ok ? paidAt : "No money left your account."}
        rows={
          ok
            ? [
                { label: "UPI ID", value: recipient.handle },
                { label: "From", value: fromAccount },
                { label: "Reference", value: reference, copy: reference },
              ]
            : []
        }
        actions={
          ok ? (
            <PrimaryButton onClick={restart} className="mt-0">
              Done
            </PrimaryButton>
          ) : (
            <>
              <PrimaryButton onClick={() => setStep("review")} className="mt-0">
                Try again
              </PrimaryButton>
            </>
          )
        }
      />
    );
  }

  return (
    <div className={`w-full max-w-[380px] ${className}`}>
      <div className="mb-3 flex h-9 items-center">
        <AnimatePresence initial={false}>
          {back && (
            <motion.button
              type="button"
              onClick={back}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={spring}
              className="flex h-9 items-center gap-1 rounded-full pr-3 pl-2 text-[13px] font-medium text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
            >
              <ArrowLeft className="size-4" /> Back
            </motion.button>
          )}
        </AnimatePresence>
        <Progress step={step} />
      </div>
      <motion.div animate={{ height }} transition={spring} className="relative overflow-hidden">
        <div ref={inner}>
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              variants={{
                enter: (d: number) => ({ x: 60 * d, opacity: 0, filter: "blur(4px)" }),
                center: { x: 0, opacity: 1, filter: "blur(0px)" },
                exit: (d: number) => ({ x: -60 * d, opacity: 0, filter: "blur(4px)" }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={spring}
              className="pb-1"
            >
              {body}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

function Progress({ step }: { step: Step }) {
  const i = Math.min(3, ORDER.indexOf(step));
  return (
    <div className="ml-auto flex gap-1" aria-label={`Step ${i + 1} of 4`} role="img">
      {[0, 1, 2, 3].map((n) => (
        <motion.span
          key={n}
          animate={{ width: n === i ? 18 : 6, backgroundColor: n <= i ? "var(--hop-ink)" : "var(--hop-dim, rgba(0,0,0,0.12))" }}
          transition={spring}
          className="h-1.5 rounded-full"
        />
      ))}
    </div>
  );
}

function RecipientRow({ recipient }: { recipient: Recipient }) {
  const initials = recipient.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <div className="flex items-center justify-center gap-2.5">
      <span
        className="grid size-9 place-items-center rounded-full text-[13px] font-semibold text-white"
        style={{ background: recipient.color ?? "var(--hop-accent)" }}
        aria-hidden
      >
        {initials}
      </span>
      <span className="text-left leading-tight">
        <span className="block text-[14px] font-semibold">{recipient.name}</span>
        <span className="block text-[12px] text-[var(--hop-muted)]">{recipient.handle}</span>
      </span>
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
  className = "mt-4",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      className={`h-12 w-full rounded-full bg-[var(--hop-ink)] text-[15px] font-semibold text-[var(--hop-on-ink)] outline-none transition-opacity focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 disabled:bg-[var(--hop-mist)] disabled:text-[var(--hop-muted)] ${className}`}
    >
      {children}
    </motion.button>
  );
}
