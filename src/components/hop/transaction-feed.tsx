import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface Transaction {
  id: string;
  /** Who or what, e.g. "Aditi Rao" or "Third Wave Coffee". */
  title: string;
  /** Second line, e.g. "Today, Indiranagar". */
  subtitle?: string;
  /** Positive for money in, negative for money out. */
  amount: number;
  /** An icon or avatar for the row. */
  icon?: ReactNode;
}

export interface TransactionFeedProps {
  /** Newest first. Add to the start of the array and the new row slides in. */
  items: Transaction[];
  currency?: string;
  locale?: string;
  /** Rows to show before the rest are left out. */
  max?: number;
  /** Shown when there are no items. */
  emptyLabel?: string;
  /** Name for screen readers. */
  label?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.18, duration: 0.5 } as const;

/**
 * An activity list where new payments arrive the way you'd expect: the list
 * makes room at the top, the new row slides in and glows for a moment, and
 * money in is green. Rows already on screen don't animate on load.
 */
export function TransactionFeed({
  items,
  currency = "₹",
  locale = "en-IN",
  max = 6,
  emptyLabel = "No payments yet. They'll show up here.",
  label = "Recent activity",
  className = "",
}: TransactionFeedProps) {
  const play = useHopSound();
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [announce, setAnnounce] = useState("");
  const timers = useRef<number[]>([]);

  useEffect(
    () => () => timers.current.forEach((t) => window.clearTimeout(t)),
    [],
  );

  const fmt = (n: number) =>
    `${n < 0 ? "−" : "+"}${currency}${Math.abs(n).toLocaleString(locale)}`;

  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(items.map((t) => t.id));
      return;
    }
    const added = items.filter((t) => !seen.current!.has(t.id));
    added.forEach((t) => seen.current!.add(t.id));
    if (!added.length) return;
    const first = added[0];
    play(first.amount >= 0 ? "drip" : "tock");
    setAnnounce(
      `${first.amount >= 0 ? "Received" : "Paid"} ${fmt(first.amount).slice(1)} ${first.amount >= 0 ? "from" : "to"} ${first.title}`,
    );
    setFresh((f) => new Set([...f, ...added.map((t) => t.id)]));
    // Each new row glows for a moment on its own timer, even if more arrive meanwhile.
    const ids = added.map((t) => t.id);
    timers.current.push(
      window.setTimeout(
        () =>
          setFresh((f) => new Set([...f].filter((id) => !ids.includes(id)))),
        1600,
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const shown = items.slice(0, max);

  return (
    <div className={className}>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {shown.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-[var(--hop-muted)]">
          {emptyLabel}
        </p>
      ) : (
        <ul aria-label={label} className="flex flex-col">
          <AnimatePresence initial={false}>
            {shown.map((t) => {
              const isNew = fresh.has(t.id);
              const credit = t.amount >= 0;
              return (
                <motion.li
                  key={t.id}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={spring}
                  className="-mx-2 overflow-hidden"
                >
                  <motion.div
                    initial={{ y: -14, filter: "blur(4px)" }}
                    animate={{ y: 0, filter: "blur(0px)" }}
                    exit={{ y: 8, filter: "blur(4px)" }}
                    transition={spring}
                    className="relative flex items-center gap-3 rounded-xl px-2 py-2.5"
                  >
                    <motion.span
                      aria-hidden
                      className="absolute inset-0 rounded-xl"
                      initial={false}
                      animate={{
                        backgroundColor: isNew
                          ? "rgba(36,128,237,0.08)"
                          : "rgba(36,128,237,0)",
                      }}
                      transition={{ duration: isNew ? 0.2 : 1.2 }}
                    />
                    <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--hop-mist)] text-[var(--hop-ink)]">
                      {t.icon ?? (
                        <span className="text-[13px] font-semibold">
                          {t.title.slice(0, 1)}
                        </span>
                      )}
                    </span>
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-[var(--hop-ink)]">
                        {t.title}
                      </span>
                      {t.subtitle && (
                        <span className="block truncate text-[12px] text-[var(--hop-muted)]">
                          {t.subtitle}
                        </span>
                      )}
                    </span>
                    <span
                      className={`relative shrink-0 text-[14px] font-semibold tabular-nums ${
                        credit
                          ? "text-[var(--hop-success-text,#0b7a4c)]"
                          : "text-[var(--hop-ink)]"
                      }`}
                    >
                      <span className="sr-only">
                        {credit ? "Received " : "Paid "}
                      </span>
                      {fmt(t.amount)}
                    </span>
                  </motion.div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
