import { AnimatePresence, motion } from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useHopSound } from "./hop-sound";

export interface BalanceRevealProps {
  amount: number;
  /** Symbol before the amount. */
  currency?: string;
  /** Locale for grouping, e.g. "en-IN". */
  locale?: string;
  /** Decimal places. */
  decimals?: number;
  /** Line above the amount. */
  label?: string;
  /** Start hidden. Good for screens people open in public. */
  defaultHidden?: boolean;
  /** Control it yourself instead. */
  hidden?: boolean;
  onHiddenChange?: (hidden: boolean) => void;
  /** Hide again after this many seconds. 0 keeps it showing. */
  autoHideAfter?: number;
  className?: string;
}

const spring = { type: "spring", bounce: 0.3, duration: 0.4 } as const;

/**
 * A balance that stays hidden until you ask for it. Tap the eye and the dots
 * turn into digits one by one, left to right; it can hide itself again after a
 * few seconds, so a balance never sits on screen in a crowded train.
 */
export function BalanceReveal({
  amount,
  currency = "₹",
  locale = "en-IN",
  decimals = 0,
  label = "Available balance",
  defaultHidden = true,
  hidden: hiddenProp,
  onHiddenChange,
  autoHideAfter = 10,
  className = "",
}: BalanceRevealProps) {
  const [own, setOwn] = useState(defaultHidden);
  const play = useHopSound();
  const hidden = hiddenProp ?? own;
  const setHidden = (h: boolean) => {
    setOwn(h);
    onHiddenChange?.(h);
  };

  useEffect(() => {
    if (hidden || !autoHideAfter) return;
    const t = window.setTimeout(() => {
      play("hide");
      setHidden(true);
    }, autoHideAfter * 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, autoHideAfter]);

  const text = amount.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const chars = text.split("");
  let digitIndex = 0;

  return (
    <div className={className}>
      <p className="text-[13px] text-[var(--hop-muted)]">{label}</p>
      <div className="mt-1 flex items-center gap-3">
        <p
          className="flex items-center text-[34px] leading-none font-semibold tracking-[-0.04em] text-[var(--hop-ink)] tabular-nums"
          aria-live="polite"
        >
          <span className="sr-only">{hidden ? "Balance hidden" : `${currency}${text}`}</span>
          <span aria-hidden className="mr-[0.06em] text-[0.62em] font-medium">
            {currency}
          </span>
          {chars.map((ch, i) => {
            const isDigit = /\d/.test(ch);
            const order = isDigit ? digitIndex++ : digitIndex;
            if (!isDigit) {
              return (
                <motion.span
                  key={`sep-${i}`}
                  aria-hidden
                  animate={{ opacity: hidden ? 0 : 1, width: hidden ? 0 : "auto" }}
                  transition={{ ...spring, delay: hidden ? 0 : order * 0.035 }}
                  className="inline-block overflow-hidden"
                >
                  {ch}
                </motion.span>
              );
            }
            return (
              <span key={`d-${i}`} aria-hidden className="relative inline-grid w-[0.62em] place-items-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  {hidden ? (
                    <motion.span
                      key="dot"
                      initial={{ y: "-0.6em", opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: "0.6em", opacity: 0 }}
                      transition={{ ...spring, delay: order * 0.035 }}
                      className="block size-[0.22em] rounded-full bg-current"
                    />
                  ) : (
                    <motion.span
                      key="digit"
                      initial={{ y: "-0.6em", opacity: 0, filter: "blur(4px)" }}
                      animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                      exit={{ y: "0.6em", opacity: 0, filter: "blur(4px)" }}
                      transition={{ ...spring, delay: order * 0.035 }}
                      className="block"
                    >
                      {ch}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            );
          })}
        </p>
        <motion.button
          type="button"
          onClick={() => {
            play(hidden ? "reveal" : "hide");
            setHidden(!hidden);
          }}
          aria-pressed={!hidden}
          aria-label={hidden ? "Show balance" : "Hide balance"}
          whileTap={{ scale: 0.88 }}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--hop-mist)] text-[var(--hop-ink)] outline-none hover:bg-[var(--hop-ink)]/[0.07] focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={hidden ? "show" : "hide"}
              initial={{ scale: 0.4, opacity: 0, rotate: -30 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.4, opacity: 0, rotate: 30 }}
              transition={{ type: "spring", bounce: 0.4, duration: 0.35 }}
            >
              {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>
    </div>
  );
}
