import { AnimatePresence, motion } from "motion/react";
import { Check, Clock, Loader2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface ApprovalParty {
  name: string;
  /** Second line, e.g. "Asked 2 min ago" or a UPI ID. */
  note?: string;
  /** Icon or avatar. */
  icon?: ReactNode;
}

export interface PaymentApprovalProps {
  /** Who is asking: an agent, a person, a merchant's collect request. */
  requester: ApprovalParty;
  /** Who gets the money. */
  payee: ApprovalParty;
  amount: number;
  /** Why, in a few words. */
  reason?: string;
  /** Extra rows, e.g. items or delivery address. */
  details?: { label: string; value: string }[];
  /** A short line about limits, e.g. "Over your ₹1,000 auto-pay limit". */
  limitNote?: string;
  /** "over" tints the limit note as a warning. */
  limitTone?: "ok" | "over";
  /** Seconds until the request expires. Leave out for no expiry. */
  expiresIn?: number;
  /**
   * Do the payment: open your gateway or UPI approval here. Hop never moves money.
   * Resolve when it's done; reject to show the error and let them try again.
   */
  onApprove: () => Promise<unknown>;
  onDecline?: () => void;
  onExpire?: () => void;
  currency?: string;
  locale?: string;
  className?: string;
}

type State = "pending" | "paying" | "paid" | "declined" | "expired";
const spring = { type: "spring", bounce: 0.15, duration: 0.5 } as const;

/**
 * A request to spend money that waits for a yes. It shows what, to whom, why
 * and whether it's within limits, counts down if the request expires, and once
 * answered folds into a single quiet row so the screen moves on.
 */
export function PaymentApproval({
  requester,
  payee,
  amount,
  reason,
  details = [],
  limitNote,
  limitTone = "ok",
  expiresIn,
  onApprove,
  onDecline,
  onExpire,
  currency = "₹",
  locale = "en-IN",
  className = "",
}: PaymentApprovalProps) {
  const play = useHopSound();
  const id = useId();
  const [state, setState] = useState<State>("pending");
  const [error, setError] = useState("");
  const [left, setLeft] = useState(expiresIn ?? 0);
  const [shake, setShake] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;
  const money = fmt(amount);

  useEffect(() => {
    if (!expiresIn || state !== "pending") return;
    const t = window.setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          window.clearInterval(t);
          setState("expired");
          play("tock");
          onExpire?.();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresIn, state]);

  useEffect(() => {
    if (state === "paid" || state === "declined" || state === "expired") requestAnimationFrame(() => resultRef.current?.focus({ preventScroll: true }));
  }, [state]);

  async function approve() {
    if (state !== "pending") return;
    setError("");
    setState("paying");
    try {
      await onApprove();
      setState("paid");
      play("paid");
    } catch (e) {
      setState("pending");
      setError(e instanceof Error && e.message ? e.message : "That didn't go through. No money left your account.");
      setShake((n) => n + 1);
      play("wrong");
    }
  }

  function decline() {
    if (state !== "pending") return;
    setState("declined");
    play("tock");
    onDecline?.();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      decline();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      approve();
    }
  }

  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl ";
  const resolved = state === "paid" || state === "declined" || state === "expired";
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");

  return (
    <motion.div
      layout
      transition={spring}
      className={`@container overflow-hidden rounded-2xl bg-[var(--hop-surface)] ring-1 ring-[var(--hop-line)] shadow-[0_1px_2px_rgba(17,17,17,0.04),0_8px_24px_-12px_rgba(17,17,17,0.12)] ${className}`}
      style={{ borderRadius: 16 }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {resolved ? (
          <motion.div
            key="row"
            ref={resultRef}
            tabIndex={-1}
            role="status"
            initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={spring}
            className="flex items-center gap-3 px-4 py-3 outline-none"
          >
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full ${
                state === "paid" ? "bg-[var(--hop-success)] text-white" : "bg-[var(--hop-mist)] text-[var(--hop-muted)]"
              }`}
              aria-hidden
            >
              {state === "paid" ? <Check className="size-4" strokeWidth={3} /> : state === "declined" ? <X className="size-4" /> : <Clock className="size-4" />}
            </span>
            <p className="min-w-0 flex-1 truncate text-[14px] text-[var(--hop-ink)]">
              {state === "paid" ? (
                <>
                  <span className="font-medium">Paid {money}</span> to {payee.name}
                </>
              ) : state === "declined" ? (
                <>
                  <span className="font-medium">Declined</span> {money} to {payee.name}
                </>
              ) : (
                <>
                  <span className="font-medium">Expired</span>, {money} to {payee.name} wasn't paid
                </>
              )}
            </p>
            <span className="shrink-0 text-[12px] text-[var(--hop-muted)]">just now</span>
          </motion.div>
        ) : (
          <motion.div
            key="card"
            role="group"
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-desc`}
            onKeyDown={onKeyDown}
            initial={false}
            exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
            transition={spring}
          >
            <motion.div key={shake} animate={shake ? { x: [0, -6, 6, -4, 4, 0] } : {}} transition={{ duration: 0.35 }} className="p-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--hop-mist)] text-[13px] font-semibold text-[var(--hop-ink)]">
                  {requester.icon ?? requester.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="overflow-hidden text-[13px] font-medium text-ellipsis whitespace-nowrap text-[var(--hop-ink)]">{requester.name} wants to pay</p>
                  {requester.note && <p className="overflow-hidden text-[12px] text-ellipsis whitespace-nowrap text-[var(--hop-muted)]">{requester.note}</p>}
                </div>
                {expiresIn ? (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] tabular-nums ${left <= 30 ? "bg-[var(--hop-danger)]/10 text-[var(--hop-danger)]" : "bg-[var(--hop-mist)] text-[var(--hop-muted)]"}`}
                    aria-label={`Expires in ${mm} minutes ${ss} seconds`}
                  >
                    {mm}:{ss}
                  </span>
                ) : null}
              </div>

              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p id={`${id}-title`} className="text-[30px] leading-none font-semibold tracking-[-0.03em] text-[var(--hop-ink)]">
                    {money}
                  </p>
                  <p className="mt-1.5 overflow-hidden text-[13px] text-ellipsis whitespace-nowrap text-[var(--hop-body)]">
                    to <span className="font-medium text-[var(--hop-ink)]">{payee.name}</span>
                    {payee.note && <span className="text-[var(--hop-muted)]"> {payee.note}</span>}
                  </p>
                </div>
                {payee.icon && <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--hop-mist)]">{payee.icon}</span>}
              </div>

              <div id={`${id}-desc`}>
                {reason && <p className="mt-3 text-[13px] text-[var(--hop-body)]">{reason}</p>}
                {details.length > 0 && (
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
                    {details.map((d) => (
                      <div key={d.label} className="contents">
                        <dt className="text-[var(--hop-muted)]">{d.label}</dt>
                        <dd className="min-w-0 truncate text-[var(--hop-ink)]">{d.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {limitNote && (
                  <p
                    className={`mt-3 rounded-lg px-2.5 py-1.5 text-[12px] ${
                      limitTone === "over" ? "bg-[var(--hop-warn-bg,#fff4e5)] text-[var(--hop-warn-text,#8a4b00)]" : "bg-[var(--hop-mist)] text-[var(--hop-body)]"
                    }`}
                  >
                    {limitNote}
                  </p>
                )}
              </div>

              <p className="mt-2 min-h-0 text-[12px] text-[var(--hop-danger)]" aria-live="polite">
                {error}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={decline}
                  disabled={state === "paying"}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 disabled:opacity-50"
                >
                  Decline <kbd className="hidden rounded bg-[var(--hop-mist)] px-1 text-[11px] font-normal text-[var(--hop-muted)] @[22rem]:inline">Esc</kbd>
                </button>
                <motion.button
                  type="button"
                  onClick={approve}
                  whileTap={{ scale: 0.96 }}
                  aria-busy={state === "paying"}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--hop-ink)] px-4 text-[13px] font-medium whitespace-nowrap text-[var(--hop-on-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                >
                  {state === "paying" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden /> Paying
                    </>
                  ) : (
                    <>
                      Pay {money} <kbd className="hidden rounded bg-[var(--hop-on-ink)]/15 px-1 text-[11px] font-normal text-[var(--hop-on-ink)]/75 @[22rem]:inline">{mod}↵</kbd>
                    </>
                  )}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
