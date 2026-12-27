import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Pause, Play } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";
import { NumberTicker } from "./number-ticker";

export interface Mandate {
  id: string;
  /** Who gets paid, e.g. "Netflix". */
  name: string;
  amount: number;
  /** e.g. "Monthly", "Weekly", "Yearly". */
  frequency: string;
  /** When the next debit happens, as you want it shown, e.g. "28 Dec". */
  next: string;
  /** Counts toward the header total. Defaults to true. */
  dueThisPeriod?: boolean;
  paused?: boolean;
  /** Extra rows shown when the mandate is opened, e.g. limit or UPI ID. */
  details?: { label: string; value: string }[];
  icon?: ReactNode;
}

export interface AutopayListProps {
  mandates: Mandate[];
  /** Pause or resume a mandate. Do the real change with your PSP here. */
  onPauseChange: (id: string, paused: boolean) => void;
  /** Revoke a mandate for good. Leave out to hide Revoke. */
  onRevoke?: (id: string) => void;
  /** Header label for the total, e.g. "Due this month". */
  totalLabel?: string;
  currency?: string;
  locale?: string;
  label?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.15, duration: 0.45 } as const;

/**
 * Standing payments such as UPI AutoPay mandates, with what's due this month
 * at the top. Pausing one rolls the total down; opening a row shows its
 * limits, and Revoke asks once, inline, before the row slides away.
 */
export function AutopayList({
  mandates,
  onPauseChange,
  onRevoke,
  totalLabel = "Due this month",
  currency = "₹",
  locale = "en-IN",
  label = "AutoPay",
  className = "",
}: AutopayListProps) {
  const play = useHopSound();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;
  const active = mandates.filter((m) => !m.paused && m.dueThisPeriod !== false);
  const total = active.reduce((s, m) => s + m.amount, 0);
  const pausedCount = mandates.filter((m) => m.paused).length;
  const running = mandates.length - pausedCount;

  return (
    <div className={className}>
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <p className="text-[12px] text-[var(--hop-muted)]">{totalLabel}</p>
          <NumberTicker value={total} prefix={currency} locale={locale} className="text-[26px] leading-tight font-semibold tracking-[-0.03em] text-[var(--hop-ink)]" />
        </div>
        <p className="pb-1 text-[12px] text-[var(--hop-muted)]" aria-live="polite">
          {running} active{pausedCount ? `, ${pausedCount} paused` : ""}
        </p>
      </div>

      <ul aria-label={label} className="mt-3 flex flex-col">
        <AnimatePresence initial={false}>
          {mandates.map((m) => {
            const isOpen = openId === m.id;
            const confirming = confirmId === m.id;
            return (
              <motion.li
                key={m.id}
                layout="position"
                initial={false}
                exit={{ height: 0, opacity: 0 }}
                transition={spring}
                className="overflow-hidden border-b border-[var(--hop-line)] last:border-b-0"
              >
                <div className={`flex items-center gap-3 py-2.5 transition-opacity ${m.paused ? "opacity-60" : ""}`}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`mandate-${m.id}`}
                    onClick={() => {
                      setOpenId(isOpen ? null : m.id);
                      setConfirmId(null);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                  >
                    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--hop-mist)] text-[13px] font-semibold text-[var(--hop-ink)]">
                      {m.icon ?? m.name.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-[var(--hop-ink)]">{m.name}</span>
                      <span className="block truncate text-[12px] text-[var(--hop-muted)]">
                        {m.paused ? `${m.frequency}, paused` : `${m.frequency}, next on ${m.next}`}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[14px] font-semibold tabular-nums text-[var(--hop-ink)] ${m.paused ? "line-through decoration-[1.5px]" : ""}`}>
                      {fmt(m.amount)}
                    </span>
                    <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={spring} className="shrink-0 text-[var(--hop-muted)]" aria-hidden>
                      <ChevronDown className="size-4" />
                    </motion.span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={!!m.paused}
                    aria-label={`${m.paused ? "Resume" : "Pause"} ${m.name}`}
                    onClick={() => {
                      play(m.paused ? "pop" : "tock");
                      onPauseChange(m.id, !m.paused);
                    }}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-mist)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                  >
                    {m.paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={`mandate-${m.id}`}
                      key="details"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={spring}
                      className="overflow-hidden"
                    >
                      <div className="pb-3 pl-12">
                        {m.details && m.details.length > 0 && (
                          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
                            {m.details.map((d) => (
                              <div key={d.label} className="contents">
                                <dt className="text-[var(--hop-muted)]">{d.label}</dt>
                                <dd className="min-w-0 truncate text-[var(--hop-ink)]">{d.value}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        {onRevoke && (
                          <AnimatePresence mode="popLayout" initial={false}>
                            {confirming ? (
                              <motion.div
                                key="confirm"
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                transition={spring}
                                className="mt-3 rounded-lg bg-[var(--hop-danger)]/8 p-3"
                              >
                                <p className="text-[13px] text-[var(--hop-ink)]">Revoke {m.name} AutoPay? Future debits stop. You'd need to set it up again to restart.</p>
                                <div className="mt-2 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      play("tock");
                                      setConfirmId(null);
                                      setOpenId(null);
                                      onRevoke(m.id);
                                    }}
                                    className="h-9 rounded-full bg-[var(--hop-danger)] px-3.5 text-[13px] font-medium text-white outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-danger)]/40"
                                  >
                                    Revoke
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmId(null)}
                                    className="h-9 rounded-full px-3.5 text-[13px] font-medium text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-surface)] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                                  >
                                    Keep it
                                  </button>
                                </div>
                              </motion.div>
                            ) : (
                              <motion.button
                                key="ask"
                                type="button"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setConfirmId(m.id)}
                                className="mt-2 h-8 rounded-full px-2 -ml-2 text-[13px] font-medium text-[var(--hop-danger)] outline-none hover:bg-[var(--hop-danger)]/8 focus-visible:ring-4 focus-visible:ring-[var(--hop-danger)]/30"
                              >
                                Revoke AutoPay
                              </motion.button>
                            )}
                          </AnimatePresence>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {mandates.length === 0 && <p className="py-8 text-center text-[13px] text-[var(--hop-muted)]">No AutoPay set up. Standing payments will show here.</p>}
    </div>
  );
}
