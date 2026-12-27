import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface TrayStep {
  title: string;
  content: ReactNode;
}

export interface StepTrayProps {
  open: boolean;
  onClose: () => void;
  steps: TrayStep[];
  /** Render-prop for the bottom action; receives helpers to move between steps. */
  footer?: (api: { step: number; next: () => void; back: () => void; isLast: boolean }) => ReactNode;
}

const spring = { type: "spring", bounce: 0.15, duration: 0.45 } as const;

/**
 * A tray that rises from the bottom and walks the person through one step at
 * a time. Its height follows the content, and steps slide in the direction of
 * travel: forward goes left, back goes right.
 */
export function StepTray({ open, onClose, steps, footer }: StepTrayProps) {
  const [step, setStep] = useState(0);
  const play = useHopSound();
  const [direction, setDirection] = useState(1);
  const [height, setHeight] = useState<number | "auto">("auto");
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!inner.current) return;
    // Measure the border box: contentRect would leave out the padding and clip the footer.
    const el = inner.current;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(inner.current);
    return () => ro.disconnect();
  }, [open]);

  function go(delta: number) {
    setDirection(delta);
    setStep((s) => Math.min(Math.max(s + delta, 0), steps.length - 1));
    play("pop", delta > 0 ? 2 : 0);
  }

  function close() {
    onClose();
    window.setTimeout(() => setStep(0), 300);
  }

  const isLast = step === steps.length - 1;

  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-30 flex items-end justify-center p-3">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="absolute inset-0 rounded-[inherit] bg-black/30"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={steps[step].title}
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={spring}
            className="relative w-full max-w-sm overflow-hidden rounded-[28px] bg-[var(--hop-surface)] shadow-[0_24px_60px_-24px_rgba(27,31,42,0.5)]"
          >
            <motion.div animate={{ height }} transition={spring} className="overflow-hidden">
              <div ref={inner} className="p-5">
                <div className="mb-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    aria-label="Back"
                    disabled={step === 0}
                    className="grid size-8 place-items-center rounded-full bg-[var(--hop-mist)] text-[var(--hop-muted)] outline-none transition-opacity disabled:pointer-events-none disabled:opacity-0 focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                  >
                    <ArrowLeft className="size-4" />
                  </button>
                  <div className="flex gap-1.5" aria-hidden>
                    {steps.map((_, i) => (
                      <motion.span
                        key={i}
                        animate={{ width: i === step ? 18 : 6, opacity: i <= step ? 1 : 0.3 }}
                        transition={spring}
                        className="h-1.5 rounded-full bg-[var(--hop-ink)]"
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Close"
                    className="grid size-8 place-items-center rounded-full bg-[var(--hop-mist)] text-[var(--hop-muted)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                  <motion.div
                    key={step}
                    custom={direction}
                    variants={{
                      enter: (d: number) => ({ x: d * 60, opacity: 0, filter: "blur(4px)" }),
                      center: { x: 0, opacity: 1, filter: "blur(0px)" },
                      exit: (d: number) => ({ x: d * -60, opacity: 0, filter: "blur(4px)" }),
                    }}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={spring}
                  >
                    <h3 className="text-xl font-semibold text-[var(--hop-ink)]">{steps[step].title}</h3>
                    <div className="mt-2 text-[var(--hop-muted)]">{steps[step].content}</div>
                  </motion.div>
                </AnimatePresence>

                {footer && <div className="mt-5">{footer({ step, next: () => go(1), back: () => go(-1), isLast })}</div>}
              </div>
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
