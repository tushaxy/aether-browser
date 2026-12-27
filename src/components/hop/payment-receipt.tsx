import { motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";
import { CopyButton } from "./copy-button";

export type ReceiptStatus = "success" | "pending" | "failed";

export interface ReceiptRow {
  label: string;
  value: ReactNode;
  /** Adds a copy button for this row, e.g. the reference number. */
  copy?: string;
}

export interface PaymentReceiptProps {
  status?: ReceiptStatus;
  amount: number;
  currency?: string;
  locale?: string;
  /** Headline, e.g. "Paid to Priya Sharma". */
  title: string;
  /** Line under the headline, e.g. the time. */
  subtitle?: string;
  /** Detail rows: reference, account, method. */
  rows?: ReceiptRow[];
  /** Buttons under the receipt, e.g. Share and Done. */
  actions?: ReactNode;
  className?: string;
}

const spring = { type: "spring", bounce: 0.3, duration: 0.5 } as const;
const tone: Record<ReceiptStatus, string> = {
  success: "var(--hop-success)",
  pending: "#d98e04",
  failed: "var(--hop-danger)",
};

/** The circle draws itself, then the mark inside it. */
function StatusMark({ status }: { status: ReceiptStatus }) {
  const color = tone[status];
  const draw = (delay: number) => ({
    initial: { pathLength: 0, opacity: 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: { pathLength: { duration: 0.45, ease: [0.65, 0, 0.35, 1] as [number, number, number, number], delay }, opacity: { duration: 0.01, delay } },
  });
  return (
    <div className="relative grid size-16 place-items-center">
      {status === "success" && (
        <div aria-hidden className="absolute inset-0">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <motion.span
                key={i}
                className="absolute top-1/2 left-1/2 size-1.5 rounded-full"
                style={{ background: i % 2 ? "var(--hop-accent)" : color, marginLeft: -3, marginTop: -3 }}
                initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                animate={{ x: Math.cos(a) * 44, y: Math.sin(a) * 44, scale: [0, 1, 0.6], opacity: [1, 1, 0] }}
                transition={{ duration: 0.7, delay: 0.75, ease: [0.22, 1, 0.36, 1] }}
              />
            );
          })}
        </div>
      )}
      <motion.svg
        viewBox="0 0 64 64"
        className="size-16"
        initial={{ scale: 0.6 }}
        animate={{ scale: 1 }}
        transition={spring}
        aria-hidden
      >
        <motion.circle cx="32" cy="32" r="29" fill="none" stroke={color} strokeWidth="3" {...draw(0)} />
        <motion.circle
          cx="32"
          cy="32"
          r="29"
          fill={color}
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.1 }}
          transition={{ delay: 0.4, duration: 0.3 }}
        />
        {status === "success" && (
          <motion.path d="M20 33 l8 8 l16 -17" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" {...draw(0.4)} />
        )}
        {status === "failed" && (
          <>
            <motion.path d="M23 23 l18 18" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" {...draw(0.4)} />
            <motion.path d="M41 23 l-18 18" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" {...draw(0.55)} />
          </>
        )}
        {status === "pending" && (
          <motion.path d="M32 18 v15 l9 6" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" {...draw(0.4)} />
        )}
      </motion.svg>
    </div>
  );
}

/**
 * The screen after money moves. The status mark draws itself, a small burst
 * marks a success (and only a success), and the amount and details settle in
 * below with a copyable reference. Pending and failed get their own marks and
 * no celebration.
 */
export function PaymentReceipt({
  status = "success",
  amount,
  currency = "₹",
  locale = "en-IN",
  title,
  subtitle,
  rows = [],
  actions,
  className = "",
}: PaymentReceiptProps) {
  const play = useHopSound();
  const played = useRef(false);
  // The coin starts spinning as the mark draws and rings with the burst.
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    play(status === "success" ? "paid" : status === "pending" ? "pending" : "failed");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rise = (i: number) => ({
    initial: { y: 14, opacity: 0, filter: "blur(4px)" },
    animate: { y: 0, opacity: 1, filter: "blur(0px)" },
    transition: { ...spring, delay: 0.55 + i * 0.06 },
  });

  return (
    <div className={`flex w-full flex-col items-center text-center ${className}`} role="status" aria-live="polite">
      <StatusMark status={status} />
      <motion.p {...rise(0)} className="mt-4 text-[15px] font-medium text-[var(--hop-ink)]">
        {title}
      </motion.p>
      <motion.p
        {...rise(1)}
        className={`mt-1 text-[36px] leading-tight font-semibold tracking-[-0.04em] tabular-nums ${
          status === "failed" ? "text-[var(--hop-muted)] line-through decoration-2" : "text-[var(--hop-ink)]"
        }`}
      >
        <span className="mr-[0.06em] align-[0.22em] text-[0.62em] leading-none font-medium">{currency}</span>
        {amount.toLocaleString(locale)}
      </motion.p>
      {subtitle && (
        <motion.p {...rise(2)} className="text-[13px] text-[var(--hop-muted)]">
          {subtitle}
        </motion.p>
      )}

      {rows.length > 0 && (
        <motion.dl {...rise(3)} className="relative mt-5 w-full rounded-2xl bg-[var(--hop-mist)] px-4 py-1 text-left text-[13px]">
          {rows.map((r, i) => (
            <div key={r.label} className={`flex min-h-11 items-center justify-between gap-3 py-2 ${i ? "border-t border-dashed border-black/10" : ""}`}>
              <dt className="text-[var(--hop-muted)]">{r.label}</dt>
              <dd className="flex min-w-0 items-center gap-1 font-medium text-[var(--hop-ink)]">
                <span className="truncate">{r.value}</span>
                {r.copy && <CopyButton value={r.copy} label={`Copy ${r.label.toLowerCase()}`} className="-my-1 size-7" />}
              </dd>
            </div>
          ))}
        </motion.dl>
      )}

      {actions && (
        <motion.div {...rise(4)} className="mt-5 flex w-full gap-2">
          {actions}
        </motion.div>
      )}
    </div>
  );
}
