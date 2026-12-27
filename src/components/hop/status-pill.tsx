import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export type StatusTone = "neutral" | "working" | "success" | "danger";

export interface StatusPillProps {
  /** Short state name, e.g. "Analyzing". A new label animates in. */
  label: string;
  /** Optional second line, e.g. "Checking the contract". */
  detail?: string;
  /** Sets the icon and colour. */
  tone?: StatusTone;
  /** Replace the tone's default icon. */
  icon?: ReactNode;
  className?: string;
}

const spring = { type: "spring", bounce: 0.25, duration: 0.5 } as const;

const toneIcon: Record<StatusTone, ReactNode> = {
  neutral: <span className="size-2 rounded-full bg-[var(--hop-on-ink)]/60" />,
  working: <Loader2 className="size-4 animate-spin" />,
  success: <Check className="size-4" strokeWidth={3} />,
  danger: <AlertTriangle className="size-4" strokeWidth={2.5} />,
};

const toneDot: Record<StatusTone, string> = {
  neutral: "bg-[var(--hop-on-ink)]/10 text-[var(--hop-on-ink)]",
  working: "bg-[var(--hop-on-ink)]/10 text-[var(--hop-on-ink)]",
  success: "bg-[var(--hop-success)] text-white",
  danger: "bg-[var(--hop-danger)] text-white",
};

/**
 * A dark pill that follows something through its states, like a payment going
 * from Sending to Checking to Safe. It reshapes to fit each label and the new
 * state rolls in, so a glance tells you what changed.
 */
export function StatusPill({ label, detail, tone = "neutral", icon, className = "" }: StatusPillProps) {
  const play = useHopSound();
  const prev = useRef(label);
  useEffect(() => {
    if (prev.current === label) return;
    prev.current = label;
    play(tone === "success" ? "success" : tone === "danger" ? "wrong" : "detent", 0.4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);
  return (
    <motion.div
      layout
      transition={spring}
      role="status"
      aria-live="polite"
      className={`inline-flex items-center overflow-hidden bg-[var(--hop-ink)] py-2 pr-4 pl-2 text-[var(--hop-on-ink)] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.5)] ${className}`}
      style={{ borderRadius: 999 }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={label}
          layout
          initial={{ y: 20, opacity: 0, filter: "blur(4px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: -20, opacity: 0, filter: "blur(4px)" }}
          transition={spring}
          className="flex items-center gap-2.5"
        >
          <motion.span
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.5, duration: 0.4 }}
            className={`grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-300 ${toneDot[tone]}`}
            aria-hidden
          >
            {icon ?? toneIcon[tone]}
          </motion.span>
          <span className="flex flex-col leading-tight whitespace-nowrap">
            <span className="text-[14px] font-semibold">{label}</span>
            {detail && <span className="text-[12px] text-[var(--hop-on-ink)]/60">{detail}</span>}
          </span>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
