import { motion } from "motion/react";

export interface NumberTickerProps {
  value: number;
  /** Text before the number, e.g. "₹" or "$". */
  prefix?: string;
  /** Text after the number, e.g. "%". */
  suffix?: string;
  /** Locale for grouping, e.g. "en-IN" gives 1,00,000. */
  locale?: string;
  /** Decimal places to show. */
  decimals?: number;
  className?: string;
}

const spring = { type: "spring", bounce: 0.15, duration: 0.7 } as const;

/** One rolling column of digits 0–9. */
function Digit({ digit }: { digit: number }) {
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] overflow-hidden leading-none" aria-hidden>
      {/* In-flow digit nobody sees: gives the clipped box a real text baseline, so it lines up with the prefix. */}
      <span className="invisible block h-[1em] leading-none">0</span>
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col items-center"
        initial={false}
        animate={{ y: `${-digit}em` }}
        transition={spring}
      >
        {Array.from({ length: 10 }, (_, n) => (
          <span key={n} className="block h-[1em] leading-none">
            {n}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

/**
 * A number that rolls to its new value like an odometer, digit by digit.
 * Screen readers get the plain formatted value.
 */
export function NumberTicker({
  value,
  prefix = "",
  suffix = "",
  locale = "en-US",
  decimals = 0,
  className = "",
}: NumberTickerProps) {
  const formatted = value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  // Key characters from the right so the ones column stays stable as numbers grow.
  const chars = formatted.split("");

  return (
    <span className={`inline-flex items-baseline tabular-nums ${className}`}>
      <span className="sr-only">{`${prefix}${formatted}${suffix}`}</span>
      {prefix && <span className="leading-none" aria-hidden>{prefix}</span>}
      <span className="inline-flex items-baseline" aria-hidden>
        {chars.map((ch, i) => {
          const key = chars.length - i;
          return /\d/.test(ch) ? (
            <Digit key={key} digit={Number(ch)} />
          ) : (
            <span key={key} className="inline-block leading-none">
              {ch}
            </span>
          );
        })}
      </span>
      {suffix && <span className="leading-none" aria-hidden>{suffix}</span>}
    </span>
  );
}
