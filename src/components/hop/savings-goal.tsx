import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { useHopSound } from "./hop-sound";
import { NumberTicker } from "./number-ticker";

export interface SavingsGoalProps {
  /** Saved so far. */
  saved: number;
  /** The target. */
  goal: number;
  /** What it's for, e.g. "Goa trip". */
  label?: string;
  /** Points where a notch lights up, as fractions of the goal. */
  milestones?: number[];
  /** Ring size in px. */
  size?: number;
  currency?: string;
  locale?: string;
  /** Called once when saved first reaches the goal. */
  onReach?: () => void;
  className?: string;
}

const ringSpring = { type: "spring", bounce: 0.12, duration: 0.9 } as const;

/**
 * A ring that fills as savings grow toward a goal. Notches light up as you
 * pass each milestone, and reaching the goal turns the ring green with a
 * small burst: the one big moment, so it gets the celebration.
 */
export function SavingsGoal({
  saved,
  goal,
  label = "Savings goal",
  milestones = [0.25, 0.5, 0.75],
  size = 168,
  currency = "₹",
  locale = "en-IN",
  onReach,
  className = "",
}: SavingsGoalProps) {
  const play = useHopSound();
  const p = goal > 0 ? Math.min(1, Math.max(0, saved / goal)) : 0;
  const done = p >= 1;
  const prev = useRef<number | null>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = p;
    if (before === null || p <= before) return;
    if (p >= 1 && before < 1) {
      play("success");
      onReach?.();
    } else if (milestones.some((m) => before < m && p >= m)) play("slot");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p]);

  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = size / 2;
  const pct = Math.round(p * 100);
  const fmt = (n: number) => `${currency}${n.toLocaleString(locale)}`;

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div
        className="relative"
        style={{ width: size, height: size }}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={Math.min(saved, goal)}
        aria-valuetext={`${fmt(saved)} of ${fmt(goal)} saved, ${pct}%`}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <circle cx={c} cy={c} r={r} fill="none" stroke="var(--hop-mist)" strokeWidth={stroke} />
          <motion.circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            initial={false}
            animate={{ pathLength: Math.max(p, 0.001), stroke: done ? "var(--hop-success)" : "var(--hop-ink)" }}
            transition={ringSpring}
          />
          {milestones.map((m) => {
            const a = m * Math.PI * 2;
            const lit = p >= m;
            return (
              <motion.circle
                key={m}
                cx={c + r * Math.cos(a)}
                cy={c + r * Math.sin(a)}
                r={2.5}
                initial={false}
                animate={{ fill: lit ? "var(--hop-surface, #ffffff)" : "var(--hop-dim, rgba(17,17,17,0.18))", scale: lit ? [1, 1.6, 1] : 1 }}
                transition={{ duration: 0.4 }}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <AnimatePresence mode="popLayout" initial={false}>
            {done ? (
              <motion.span
                key="done"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: "spring", bounce: 0.45, duration: 0.45 }}
                className="mb-1 grid size-7 place-items-center rounded-full bg-[var(--hop-success)] text-white"
                aria-hidden
              >
                <Check className="size-4" strokeWidth={3} />
              </motion.span>
            ) : null}
          </AnimatePresence>
          <NumberTicker value={saved} prefix={currency} locale={locale} className="text-[24px] leading-none font-semibold tracking-[-0.03em] text-[var(--hop-ink)]" />
          <span className="mt-1.5 text-[12px] text-[var(--hop-muted)]">of {fmt(goal)}</span>
        </div>

        <AnimatePresence>
          {done && (
            <motion.div key="burst" className="pointer-events-none absolute inset-0" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => {
                const a = (i / 10) * Math.PI * 2;
                const d = size / 2 + 14;
                return (
                  <motion.span
                    key={i}
                    className="absolute top-1/2 left-1/2 size-1.5 rounded-full"
                    style={{ background: i % 2 ? "var(--hop-success)" : "var(--hop-accent)" }}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d, opacity: 0, scale: 0.4 }}
                    transition={{ duration: 0.8, ease: [0.2, 0.7, 0.3, 1] }}
                  />
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <p className="mt-4 text-[14px] font-medium text-[var(--hop-ink)]">{label}</p>
      <p className="mt-0.5 text-[13px] text-[var(--hop-muted)]" aria-live="polite">
        {done ? "Goal reached" : `${pct}% there, ${fmt(Math.max(0, goal - saved))} to go`}
      </p>
    </div>
  );
}
