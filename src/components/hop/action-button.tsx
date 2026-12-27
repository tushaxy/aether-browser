import { AnimatePresence, motion } from "motion/react";
import { Check, Loader2, X } from "lucide-react";
import { useState } from "react";
import { useHopSound } from "./hop-sound";

type Status = "idle" | "loading" | "success" | "error";

export interface ActionButtonProps {
  /** Label shown before the action runs, e.g. "Pay ₹499". */
  label: string;
  /** Label while the action runs, e.g. "Paying". */
  loadingLabel?: string;
  /** Label after success, e.g. "Paid". Keep it the past tense of `label`. */
  successLabel?: string;
  /** Label after failure, e.g. "Try again". */
  errorLabel?: string;
  /** The async work. Resolve for success, reject for error. */
  onAction: () => Promise<unknown>;
  /** How long the success or error state stays before resetting (ms). */
  resetAfter?: number;
  className?: string;
}

const spring = { type: "spring", bounce: 0.25, duration: 0.45 } as const;

/**
 * One button, three states. The button resizes smoothly to fit each label
 * and the content swaps vertically, so the person always sees what changed.
 */
export function ActionButton({
  label,
  loadingLabel = "Working",
  successLabel = "Done",
  errorLabel = "Try again",
  onAction,
  resetAfter = 1800,
  className = "",
}: ActionButtonProps) {
  const [status, setStatus] = useState<Status>("idle");
  const play = useHopSound();

  async function run() {
    if (status === "loading") return;
    setStatus("loading");
    play("tap");
    try {
      await onAction();
      setStatus("success");
      play("success");
    } catch {
      setStatus("error");
      play("wrong");
    }
    window.setTimeout(() => setStatus("idle"), resetAfter);
  }

  const content = {
    idle: { icon: null, text: label },
    loading: { icon: <Loader2 className="size-4 animate-spin" aria-hidden />, text: loadingLabel },
    success: { icon: <Check className="size-4" strokeWidth={3} aria-hidden />, text: successLabel },
    error: { icon: <X className="size-4" strokeWidth={3} aria-hidden />, text: errorLabel },
  }[status];

  const tone = {
    idle: "bg-[var(--hop-ink)] text-[var(--hop-on-ink)]",
    loading: "bg-[var(--hop-ink)] text-[var(--hop-on-ink)]/80",
    success: "bg-[var(--hop-success)] text-white",
    error: "bg-[var(--hop-danger)] text-white",
  }[status];

  return (
    <motion.button
      type="button"
      layout
      transition={spring}
      onClick={run}
      aria-live="polite"
      aria-busy={status === "loading"}
      whileTap={{ scale: 0.96 }}
      className={`relative inline-flex h-12 items-center justify-center overflow-hidden rounded-full px-6 font-semibold transition-colors duration-300 outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${tone} ${className}`}
      style={{ borderRadius: 999 }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          layout
          initial={{ y: 24, opacity: 0, filter: "blur(4px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: -24, opacity: 0, filter: "blur(4px)" }}
          transition={spring}
          className="flex items-center gap-2 whitespace-nowrap"
        >
          {content.icon}
          {content.text}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
