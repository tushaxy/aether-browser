import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useHopSound } from "./hop-sound";

type Status = "idle" | "loading" | "success";

export interface SwipeButtonProps {
  /** Instruction on the track, e.g. "Slide to pay ₹500". */
  label: string;
  /** Shown while the action runs, e.g. "Paying". */
  loadingLabel?: string;
  /** Shown after it finishes, e.g. "Paid". */
  successLabel?: string;
  /** The work to run once the handle reaches the end. */
  onConfirm: () => Promise<unknown>;
  /** Milliseconds before the button resets after success. 0 keeps it done. */
  resetAfter?: number;
  className?: string;
}

const HANDLE = 48;
const INSET = 4;
const spring = { type: "spring", bounce: 0.2, duration: 0.45 } as const;

/**
 * Slide to confirm, for actions worth a deliberate gesture like sending money.
 * The label fades as you drag; let go early and the handle springs back.
 * Keyboard users press Enter or Space on the handle instead.
 */
export function SwipeButton({
  label,
  loadingLabel = "Working",
  successLabel = "Done",
  onConfirm,
  resetAfter = 2000,
  className = "",
}: SwipeButtonProps) {
  const track = useRef<HTMLDivElement>(null);
  const [maxX, setMaxX] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const x = useMotionValue(0);
  const play = useHopSound();
  const notch = useRef(0);
  const labelOpacity = useTransform(x, [0, Math.max(1, maxX * 0.6)], [1, 0]);
  const fill = useTransform(x, (v) => v + HANDLE + INSET * 2);
  // The dark fill only shows once you start dragging, so the resting handle stays light.
  const fillOpacity = useTransform(x, [0, 24], [0, 1]);

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setMaxX(el.offsetWidth - HANDLE - INSET * 2);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  async function confirm() {
    if (status !== "idle") return;
    animate(x, maxX, spring);
    play("latch");
    setStatus("loading");
    try {
      await onConfirm();
      setStatus("success");
      play("success");
      if (resetAfter) window.setTimeout(reset, resetAfter);
    } catch {
      play("wrong");
      reset();
    }
  }

  function reset() {
    setStatus("idle");
    animate(x, 0, spring);
  }

  const done = status !== "idle";

  return (
    <div
      ref={track}
      className={`relative h-14 overflow-hidden rounded-full bg-[var(--hop-mist)] select-none ${className}`}
      aria-live="polite"
    >
      <motion.div
        className={`absolute inset-y-0 left-0 rounded-full transition-colors duration-300 ${
          status === "success" ? "bg-[var(--hop-success)]" : "bg-[var(--hop-ink)]"
        }`}
        style={{ width: done ? "100%" : fill, opacity: done ? 1 : fillOpacity }}
      />
      <motion.span
        style={{ opacity: done ? 0 : labelOpacity }}
        className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-[15px] font-medium text-[var(--hop-muted)]"
      >
        {label}
      </motion.span>

      <AnimatePresence>
        {done && (
          <motion.span
            key={status}
            initial={{ y: 20, opacity: 0, filter: "blur(4px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -20, opacity: 0, filter: "blur(4px)" }}
            transition={spring}
            className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[15px] font-semibold text-[var(--hop-on-ink)]"
          >
            {status === "loading" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" strokeWidth={3} />}
            {status === "loading" ? loadingLabel : successLabel}
          </motion.span>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        aria-label={label}
        disabled={done}
        drag={done ? false : "x"}
        dragConstraints={{ left: 0, right: maxX }}
        dragElastic={0.04}
        dragMomentum={false}
        onDrag={() => {
          // A click every tenth of the way, climbing in pitch as it goes.
          const n = Math.floor((x.get() / Math.max(1, maxX)) * 10);
          if (n > notch.current) play("ratchet", n / 10);
          notch.current = n;
        }}
        onDragEnd={() => {
          notch.current = 0;
          if (x.get() > maxX * 0.85) confirm();
          else animate(x, 0, spring);
        }}
        onClick={(e) => e.detail === 0 && confirm()}
        style={{ x, top: INSET, left: INSET, width: HANDLE, height: HANDLE }}
        animate={{ opacity: done ? 0 : 1, scale: done ? 0.6 : 1 }}
        transition={spring}
        whileTap={{ scale: 0.94 }}
        className="absolute grid cursor-grab touch-pan-y place-items-center rounded-full bg-[var(--hop-surface)] text-[var(--hop-ink)] shadow-[0_2px_8px_-2px_rgba(0,0,0,0.25)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 active:cursor-grabbing"
      >
        <ArrowRight className="size-5" />
      </motion.button>
    </div>
  );
}
