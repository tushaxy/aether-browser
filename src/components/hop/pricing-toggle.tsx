import { motion } from "motion/react";
import { useId, useRef, type KeyboardEvent } from "react";
import { useHopSound } from "./hop-sound";

export interface PricingOption<T extends string = string> {
  value: T;
  label: string;
}

export interface PricingToggleProps<T extends string = string> {
  /** The selected billing period. */
  value: T;
  onChange: (value: T) => void;
  /** Two or more periods. Defaults to Monthly and Yearly. */
  options?: PricingOption<T>[];
  /** Small badge on the last option, e.g. "Save 20%". Pops when that option is picked. */
  badge?: string;
  /** Name for screen readers. */
  label?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.2, duration: 0.45 } as const;

/**
 * The monthly / yearly switch above a pricing table. A pill slides to the
 * period you pick and the savings badge pops when it applies, so the reason
 * to switch is visible the moment you do. Pair it with NumberTicker so the
 * prices roll to their new values.
 */
export function PricingToggle<T extends string = string>({
  value,
  onChange,
  options = [
    { value: "monthly", label: "Monthly" },
    { value: "yearly", label: "Yearly" },
  ] as PricingOption<T>[],
  badge,
  label = "Billing period",
  className = "",
}: PricingToggleProps<T>) {
  const id = useId();
  const play = useHopSound();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  function pick(i: number, focus = false) {
    const o = options[i];
    if (!o || o.value === value) return;
    play("snap");
    onChange(o.value);
    if (focus) refs.current[i]?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") pick((index + 1) % options.length, true);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") pick((index - 1 + options.length) % options.length, true);
    else return;
    e.preventDefault();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`inline-flex items-center gap-1 rounded-full bg-[var(--hop-mist)] p-1 ring-1 ring-[var(--hop-line)] ${className}`}
    >
      {options.map((o, i) => {
        const on = i === index;
        const last = i === options.length - 1;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => pick(i)}
            className={`relative flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${
              on ? "text-[var(--hop-ink)]" : "text-[var(--hop-muted)] hover:text-[var(--hop-ink)]"
            }`}
          >
            {on && (
              <motion.span
                layoutId={`${id}-thumb`}
                transition={spring}
                className="absolute inset-0 rounded-full bg-[var(--hop-surface)] shadow-[0_1px_2px_rgba(17,17,17,0.08),0_2px_8px_-2px_rgba(17,17,17,0.12)]"
              />
            )}
            <span className="relative">{o.label}</span>
            {last && badge && (
              <motion.span
                className="relative rounded-full px-1.5 py-0.5 text-[11px] leading-4 font-semibold"
                animate={on ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                style={{
                  background: on ? "color-mix(in srgb, var(--hop-success) 14%, transparent)" : "transparent",
                  color: on ? "var(--hop-success-text, #0b7a4c)" : "var(--hop-muted)",
                  boxShadow: on ? "none" : "inset 0 0 0 1px var(--hop-line)",
                }}
              >
                {badge}
              </motion.span>
            )}
          </button>
        );
      })}
    </div>
  );
}
