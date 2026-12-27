import { AnimatePresence, motion, useAnimate } from "motion/react";
import { Delete } from "lucide-react";
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface AmountInputProps {
  /** The amount as typed, e.g. "1250" or "99.5". Empty string for nothing yet. */
  value: string;
  onChange: (value: string) => void;
  /** Symbol shown before the amount. */
  currency?: string;
  /** Locale for grouping. "en-IN" gives 1,25,000. */
  locale?: string;
  /** Most the person can send, e.g. their balance. Going over shakes and shows `overMessage`. */
  max?: number;
  /** Shown when the amount is above `max`. */
  overMessage?: (max: string) => string;
  /** Decimal places allowed. 0 hides the decimal key. */
  decimals?: number;
  /** Largest number of whole digits, so the amount can't grow forever. */
  maxDigits?: number;
  /** One-tap amounts shown as chips under the number. */
  quickAmounts?: number[];
  /** Show the on-screen keypad. Turn off if you only want the display. */
  keypad?: boolean;
  /** Line under the amount when nothing is wrong, e.g. "Balance ₹48,250". */
  hint?: ReactNode;
  /** Name for the amount, read by screen readers. */
  label?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.25, duration: 0.4 } as const;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;

/** Formats the raw string with grouping, keeping a trailing "." or zeros the person typed. */
function format(raw: string, locale: string) {
  if (!raw) return "0";
  const [whole, frac] = raw.split(".");
  const grouped = Number(whole || "0").toLocaleString(locale);
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

/**
 * The big number at the top of every pay or send screen, with its own keypad.
 * Digits rise into place as you type and drop away when you delete; grouping
 * commas slide to make room. Go over the limit and the amount shakes and says
 * why. Physical keyboards work too: digits, the decimal point and Backspace.
 */
export function AmountInput({
  value,
  onChange,
  currency = "₹",
  locale = "en-IN",
  max,
  overMessage = (m) => `That's more than your balance of ${m}`,
  decimals = 2,
  maxDigits = 7,
  quickAmounts,
  keypad = true,
  hint,
  label = "Amount",
  className = "",
}: AmountInputProps) {
  const [scope, animate] = useAnimate();
  const play = useHopSound();
  const hintId = useId();
  const amount = Number(value || "0");
  const over = max !== undefined && amount > max;
  const wasOver = useRef(false);
  const holdTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (over && !wasOver.current && scope.current) {
      animate(scope.current, { x: [0, -10, 10, -6, 6, 0] }, { duration: 0.4 });
      play("wrong");
    }
    wasOver.current = over;
  }, [over, animate, scope]);

  function press(key: (typeof KEYS)[number]) {
    if (key === "back") {
      play("tock");
      return onChange(value.slice(0, -1));
    }
    // Each digit has its own note; the decimal point sits at the top of the scale.
    play("tick", key === "." ? 10 : Number(key));
    const [whole, frac] = value.split(".");
    if (key === ".") {
      if (decimals === 0 || value.includes(".")) return;
      return onChange((value || "0") + ".");
    }
    if (frac !== undefined) {
      if (frac.length >= decimals) return;
      return onChange(value + key);
    }
    if (whole === "0" || whole === "") return onChange(key === "0" && !whole ? "" : key);
    if (whole.length >= maxDigits) {
      animate(scope.current, { x: [0, -4, 4, 0] }, { duration: 0.25 });
      play("tock");
      return;
    }
    onChange(value + key);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (/^[0-9]$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
    else if (e.key === "." || e.key === ",") press(".");
    else if (e.key === "Backspace") press("back");
    else return;
    e.preventDefault();
  }

  const text = format(value, locale);
  const size = text.length > 10 ? 34 : text.length > 7 ? 42 : 52;
  const maxText = max !== undefined ? `${currency}${max.toLocaleString(locale)}` : "";

  return (
    <div className={`flex w-full flex-col items-center ${className}`}>
      <div className="relative rounded-2xl px-3 has-[input:focus-visible]:ring-4 has-[input:focus-visible]:ring-[var(--hop-accent)]/40">
        {/* A real input, read-only, so screen readers announce the amount and
            keyboards can type into it, while inputMode="none" keeps the phone's
            own keyboard closed in favour of the keypad below. */}
        <input
          readOnly
          inputMode="none"
          value={`${currency}${text}`}
          aria-label={label}
          aria-invalid={over}
          aria-describedby={hintId}
          onKeyDown={onKeyDown}
          className="absolute inset-0 z-10 w-full cursor-default bg-transparent text-transparent caret-transparent opacity-0 outline-none"
        />
        <motion.div
          ref={scope}
          animate={{ fontSize: size }}
          transition={spring}
          className={`flex h-[1.25em] items-center font-semibold tracking-[-0.04em] tabular-nums transition-colors duration-200 ${
            over ? "text-[var(--hop-danger)]" : value ? "text-[var(--hop-ink)]" : "text-[var(--hop-ink)]/25"
          }`}
          aria-hidden
        >
          <motion.span layout transition={spring} className="mr-[0.06em] text-[0.62em] font-medium">
            {currency}
          </motion.span>
          <AnimatePresence mode="popLayout" initial={false}>
            {text.split("").map((ch, i) => (
              <motion.span
                key={`${i}-${ch}`}
                layout
                initial={{ y: "0.5em", opacity: 0, filter: "blur(4px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ y: "0.5em", opacity: 0, filter: "blur(4px)" }}
                transition={spring}
                className="inline-block"
              >
                {ch}
              </motion.span>
            ))}
          </AnimatePresence>
        </motion.div>
      </div>

      <div id={hintId} aria-live="polite" className="mt-1 h-5 text-center text-[13px]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={over ? "over" : "hint"}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={spring}
            className={over ? "text-[var(--hop-danger)]" : "text-[var(--hop-muted)]"}
          >
            {over ? overMessage(maxText) : hint}
          </motion.p>
        </AnimatePresence>
      </div>

      {quickAmounts && quickAmounts.length > 0 && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {quickAmounts.map((q) => {
            const on = amount === q;
            return (
              <motion.button
                key={q}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  play("pop", quickAmounts.indexOf(q));
                  onChange(String(q));
                }}
                aria-pressed={on}
                className={`h-8 rounded-full px-3 text-[13px] font-medium tabular-nums outline-none transition-colors focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${
                  on ? "bg-[var(--hop-ink)] text-[var(--hop-on-ink)]" : "bg-[var(--hop-mist)] text-[var(--hop-ink)] hover:bg-[var(--hop-ink)]/[0.07]"
                }`}
              >
                {currency}
                {q.toLocaleString(locale)}
              </motion.button>
            );
          })}
        </div>
      )}

      {keypad && (
        <div className="mt-4 grid w-full max-w-[300px] grid-cols-3 gap-1" role="group" aria-label="Keypad">
          {KEYS.map((k) => {
            if (k === "." && decimals === 0) return <span key={k} />;
            const back = k === "back";
            return (
              <motion.button
                key={k}
                type="button"
                tabIndex={-1}
                aria-label={back ? "Delete, hold to clear" : k === "." ? "Decimal point" : k}
                whileTap={{ scale: 0.9, backgroundColor: "var(--hop-line, rgba(0,0,0,0.06))" }}
                transition={{ type: "spring", bounce: 0.3, duration: 0.25 }}
                onClick={() => press(k)}
                onPointerDown={() => {
                  if (!back) return;
                  holdTimer.current = window.setTimeout(() => {
                    play("hide");
                    onChange("");
                  }, 550);
                }}
                onPointerUp={() => window.clearTimeout(holdTimer.current)}
                onPointerLeave={() => window.clearTimeout(holdTimer.current)}
                className="grid h-12 place-items-center rounded-2xl text-[22px] font-medium text-[var(--hop-ink)] select-none outline-none"
              >
                {back ? <Delete className="size-5" strokeWidth={1.75} /> : k}
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
