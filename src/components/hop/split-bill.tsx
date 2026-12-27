import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Bell, Check, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ActionButton } from "./action-button";
import { useHopSound } from "./hop-sound";
import { NumberTicker } from "./number-ticker";

export interface SplitPerson {
  id: string;
  name: string;
  /** Avatar and bar colour. Keep it dark enough for white initials. */
  color: string;
}

export interface SplitShare {
  id: string;
  amount: number;
}

export interface SplitBillProps {
  /** What the bill was for, e.g. "Dinner at Mezze". */
  title: string;
  total: number;
  /** The person who paid. Their share is never asked for. */
  you: SplitPerson;
  people: SplitPerson[];
  /**
   * Send everyone their amount: a payment link, a QR or a chat message.
   * Don't build this on UPI collect requests: NPCI stopped person-to-person
   * collect in October 2025. Each friend pays you from their own app.
   */
  onSend: (shares: SplitShare[]) => Promise<unknown>;
  /** Ids of people whose payment your backend has confirmed. */
  paid: string[];
  /** Nudge someone who hasn't paid. */
  onRemind?: (id: string) => void;
  onDone?: () => void;
  currency?: string;
  locale?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.15, duration: 0.5 } as const;
const MAX_SHARES = 9;

/** Whole amounts for everyone; whoever paid absorbs the leftover, so it always adds up. */
function divide(total: number, shares: Record<string, number>, youId: string) {
  const count = Object.values(shares).reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  if (!count) return out;
  let others = 0;
  for (const [id, n] of Object.entries(shares)) {
    if (id === youId) continue;
    out[id] = Math.floor((total * n) / count);
    others += out[id];
  }
  out[youId] = Math.round((total - others) * 100) / 100;
  return out;
}

/**
 * Splitting a bill after someone has paid it. Everyone starts with one equal
 * share; add a share for whoever covers two, or take one away to leave someone
 * out, and the bar and amounts re-balance so they always add up to the bill.
 * Send the links and the same bar becomes the progress: each person's part
 * fills in as their payment lands.
 */
export function SplitBill({ title, total, you, people, onSend, paid, onRemind, onDone, currency = "₹", locale = "en-IN", className = "" }: SplitBillProps) {
  const everyone = [you, ...people];
  const [shares, setShares] = useState<Record<string, number>>(() => Object.fromEntries(everyone.map((p) => [p.id, 1])));
  const [sent, setSent] = useState(false);
  const [reminded, setReminded] = useState<string[]>([]);
  const play = useHopSound();
  const amounts = divide(total, shares, you.id);
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;
  const owing = people.filter((p) => (amounts[p.id] ?? 0) > 0);
  const owed = owing.reduce((s, p) => s + amounts[p.id], 0);
  const settled = owing.filter((p) => paid.includes(p.id));
  const collected = settled.reduce((s, p) => s + amounts[p.id], 0);
  const allPaid = sent && owing.length > 0 && settled.length === owing.length;

  // One sound per payment, and a bigger one when the last arrives.
  const before = useRef(settled.length);
  useEffect(() => {
    if (sent && settled.length > before.current) play(allPaid ? "paid" : "drip");
    before.current = settled.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled.length, sent]);

  function change(id: string, by: number) {
    const next = Math.min(MAX_SHARES, Math.max(0, shares[id] + by));
    if (next === shares[id]) return;
    play(by > 0 ? "tick" : "tock", by > 0 ? next : undefined);
    setShares({ ...shares, [id]: next });
  }

  const headline = !sent ? title : allPaid ? "All settled" : `Waiting for ${owing.length - settled.length} of ${owing.length}`;

  return (
    <div className={`@container ${className}`}>
      <div className="flex min-h-8 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] text-[var(--hop-muted)]" aria-live="polite">
            {headline}
          </p>
          <p className="mt-1 flex items-baseline gap-1.5 text-[var(--hop-ink)]">
            <NumberTicker value={sent ? collected : total} prefix={currency} locale={locale} decimals={Number.isInteger(total) || sent ? 0 : 2} className="text-[32px] leading-none font-semibold tracking-[-0.03em]" />
            {sent && <span className="text-[13px] text-[var(--hop-muted)]">of {fmt(owed)}</span>}
          </p>
        </div>
        {sent && !allPaid && settled.length === 0 && (
          <button
            type="button"
            onClick={() => setSent(false)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-[13px] text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
          >
            <ArrowLeft className="size-4" aria-hidden /> Edit split
          </button>
        )}
      </div>

      {/* The bill as one bar. It stays put between steps and changes meaning: who owes what, then who has paid. */}
      <div className="mt-4 flex h-3 gap-0.5" aria-hidden>
        {(sent ? owing : everyone).map((p) => {
          const amount = amounts[p.id] ?? 0;
          return (
            <motion.span
              key={p.id}
              initial={false}
              animate={{ flexGrow: amount, opacity: amount ? 1 : 0 }}
              transition={spring}
              style={{ flexBasis: 0 }}
              className="relative min-w-0 overflow-hidden rounded-[4px] bg-[var(--hop-dim,rgba(17,17,17,0.18))]"
            >
              <motion.span
                className="absolute inset-0 origin-left"
                style={{ backgroundColor: p.color }}
                initial={false}
                animate={{ scaleX: !sent || paid.includes(p.id) ? 1 : 0 }}
                transition={{ ...spring, duration: 0.7 }}
              />
            </motion.span>
          );
        })}
      </div>

      <AutoHeight>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={sent ? "track" : "split"}
            initial={{ opacity: 0, x: sent ? 24 : -24, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: sent ? -24 : 24, filter: "blur(4px)" }}
            transition={spring}
            className="pt-3"
          >
            <ul className="flex flex-col">
              {(sent ? owing : everyone).map((p) => {
                const n = shares[p.id];
                const amount = amounts[p.id] ?? 0;
                const done = paid.includes(p.id);
                const nudged = reminded.includes(p.id);
                return (
                  <li key={p.id} className="flex h-14 items-center gap-3">
                    <Avatar person={p} off={!sent && n === 0} done={sent && done} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-[var(--hop-ink)]">{p.id === you.id ? "You" : p.name}</span>
                      <span className="block truncate text-[12px] text-[var(--hop-muted)]">
                        {/* Narrow cards: the amount moves under the name. */}
                        {!sent && n > 0 && <span className="font-medium text-[var(--hop-ink)] tabular-nums @[19rem]:hidden">{fmt(amount)}, </span>}
                        {sent ? (done ? "Paid" : nudged ? "Reminded" : "Link sent") : n === 0 ? "Not included" : n === 1 ? "1 share" : <>{n}<span className="@[19rem]:hidden">x</span><span className="hidden @[19rem]:inline"> shares</span></>}
                      </span>
                    </span>
                    {!sent ? (
                      <>
                        <span className="hidden @[19rem]:block">
                          <NumberTicker value={amount} prefix={currency} locale={locale} decimals={Number.isInteger(amount) ? 0 : 2} className={`text-[14px] font-medium ${n ? "text-[var(--hop-ink)]" : "text-[var(--hop-muted)]"}`} />
                        </span>
                        <span className="flex shrink-0 items-center rounded-full bg-[var(--hop-mist)]" role="group" aria-label={`Shares for ${p.id === you.id ? "you" : p.name}`}>
                          <Step label={`One less share for ${p.id === you.id ? "you" : p.name}`} disabled={n === 0} onClick={() => change(p.id, -1)}>
                            <Minus />
                          </Step>
                          <Step label={`One more share for ${p.id === you.id ? "you" : p.name}`} disabled={n === MAX_SHARES} onClick={() => change(p.id, 1)}>
                            <Plus />
                          </Step>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={`text-[14px] font-medium tabular-nums ${done ? "text-[var(--hop-success-text,#0b7a4c)]" : "text-[var(--hop-ink)]"}`}>{fmt(amount)}</span>
                        {!done && onRemind && (
                          <button
                            type="button"
                            disabled={nudged}
                            onClick={() => {
                              play("pop");
                              setReminded((r) => [...r, p.id]);
                              onRemind(p.id);
                            }}
                            aria-label={nudged ? `${p.name} reminded` : `Remind ${p.name}`}
                            className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--hop-mist)] text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-ink)]/[0.07] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 disabled:text-[var(--hop-muted)]"
                          >
                            {nudged ? <Check className="size-4" aria-hidden /> : <Bell className="size-4" aria-hidden />}
                          </button>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>

            {!sent && (
              <div className="mt-3">
                {owing.length ? (
                  <ActionButton
                    className="w-full"
                    label={`Send ${owing.length === 1 ? "link" : `${owing.length} links`} for ${fmt(owed)}`}
                    loadingLabel="Sending"
                    successLabel="Sent"
                    onAction={async () => {
                      await onSend(owing.map((p) => ({ id: p.id, amount: amounts[p.id] })));
                      window.setTimeout(() => setSent(true), 600);
                    }}
                  />
                ) : (
                  <p className="py-3 text-center text-[13px] text-[var(--hop-muted)]">Add a share for someone to split this bill.</p>
                )}
              </div>
            )}
            {allPaid && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={spring}
                onClick={onDone}
                className="mt-3 h-11 w-full rounded-full bg-[var(--hop-ink)] text-[14px] font-medium text-[var(--hop-on-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
              >
                Done
              </motion.button>
            )}
          </motion.div>
        </AnimatePresence>
      </AutoHeight>
    </div>
  );
}

function Avatar({ person, off, done }: { person: SplitPerson; off: boolean; done: boolean }) {
  const initials = person.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <motion.span
      aria-hidden
      initial={false}
      animate={{ scale: off ? 0.9 : 1 }}
      transition={spring}
      style={off ? undefined : { backgroundColor: person.color }}
      className={`relative grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-semibold transition-colors ${off ? "bg-[var(--hop-mist)] text-[var(--hop-muted)] ring-1 ring-[var(--hop-line)] ring-inset" : "text-white"}`}
    >
      {initials}
      <AnimatePresence>
        {done && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.4, duration: 0.4 }}
            className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-[var(--hop-success)] text-white ring-2 ring-[var(--hop-surface,#fff)]"
          >
            <Check className="size-2.5" strokeWidth={4} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.span>
  );
}

function Step({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.88 }}
      aria-label={label}
      aria-disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-full text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-ink)]/[0.07] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 aria-disabled:text-[var(--hop-muted)]/60 [&>svg]:size-4"
    >
      {children}
    </motion.button>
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
    <motion.div initial={false} animate={{ height: h }} transition={spring} className="overflow-clip [overflow-clip-margin:8px]">
      <div ref={ref}>{children}</div>
    </motion.div>
  );
}
