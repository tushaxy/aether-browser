import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface Toast {
  id: number;
  title: string;
  description?: string;
  icon?: ReactNode;
}

interface ToastApi {
  toast: (t: Omit<Toast, "id">) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Call `toast({ title })` from anywhere inside <ToastProvider>. */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

const MAX_VISIBLE = 3;
const spring = { type: "spring", bounce: 0.2, duration: 0.5 } as const;

/**
 * Toasts pile into a neat stack. Hover or focus the stack to fan it out
 * and read every message; move away and it tucks back in.
 */
export function ToastProvider({
  children,
  duration = 5000,
}: {
  children: ReactNode;
  /** How long each toast stays (ms). */
  duration?: number;
}) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [expanded, setExpanded] = useState(false);
  const play = useHopSound();

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = Date.now() + Math.random();
      setToasts((all) => [...all, { ...t, id }]);
      play("drip");
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss, duration, play],
  );

  // Newest first.
  const visible = [...toasts].reverse().slice(0, MAX_VISIBLE);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <ol
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 w-[min(360px,calc(100vw-2rem))]"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={() => setExpanded(false)}
      >
        <AnimatePresence initial={false}>
          {visible.map((t, index) => (
            <motion.li
              key={t.id}
              layout
              initial={{ opacity: 0, y: 40, scale: 0.9 }}
              animate={{
                opacity: index === MAX_VISIBLE - 1 && !expanded ? 0.6 : 1,
                y: expanded ? -index * 76 : -index * 12,
                scale: expanded ? 1 : 1 - index * 0.05,
              }}
              exit={{ opacity: 0, y: 24, scale: 0.9, transition: { duration: 0.2 } }}
              transition={spring}
              style={{ zIndex: MAX_VISIBLE - index }}
              className="pointer-events-auto absolute right-0 bottom-0 left-0 flex items-start gap-3 rounded-2xl bg-[var(--hop-surface)] p-4 text-[var(--hop-ink)] shadow-[0_8px_30px_-12px_rgba(27,31,42,0.35)] ring-1 ring-[var(--hop-ink)]/5"
            >
              {t.icon && <span className="mt-0.5 shrink-0">{t.icon}</span>}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.title}</p>
                {t.description && <p className="truncate text-sm text-[var(--hop-muted)]">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss"
                className="grid size-7 place-items-center rounded-lg text-[var(--hop-muted)] outline-none hover:bg-[var(--hop-ink)]/5 focus-visible:ring-2 focus-visible:ring-[var(--hop-accent)]"
              >
                <X className="size-4" />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </ToastContext.Provider>
  );
}
