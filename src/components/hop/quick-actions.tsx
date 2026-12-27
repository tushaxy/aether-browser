import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface QuickAction {
  id: string;
  label: string;
  icon: ReactNode;
  /** Shown briefly after it runs, e.g. "Receipt shared". */
  done?: string;
  /** "danger" tints it, for things like Report or Block. */
  tone?: "default" | "danger";
  onSelect: () => void | Promise<unknown>;
}

export interface QuickActionsProps {
  actions: QuickAction[];
  /** The action whose label shows when nothing is pointed at. Defaults to the first. */
  primary?: string;
  label?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.2, duration: 0.4 } as const;

/**
 * The things you can do with a payment, in one compact row. The action you
 * point at or focus grows to show its name while the others slide aside, and
 * once it runs it says so in place, like "Receipt shared".
 */
export function QuickActions({ actions, primary, label = "Actions", className = "" }: QuickActionsProps) {
  const play = useHopSound();
  const uid = useId();
  const [active, setActive] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const shown = done ?? active ?? primary ?? actions[0]?.id;

  async function run(a: QuickAction) {
    if (busy) return;
    setBusy(a.id);
    try {
      await a.onSelect();
      play("pop");
      setDone(a.id);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setDone(null), 1600);
    } catch {
      play("wrong");
    } finally {
      setBusy(null);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    let n = -1;
    if (e.key === "ArrowRight") n = (focusIndex + 1) % actions.length;
    else if (e.key === "ArrowLeft") n = (focusIndex - 1 + actions.length) % actions.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = actions.length - 1;
    else return;
    e.preventDefault();
    setFocusIndex(n);
    refs.current[n]?.focus();
  }

  return (
    <div
      role="toolbar"
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerLeave={() => setActive(null)}
      className={`inline-flex max-w-full items-center gap-0.5 rounded-full bg-[var(--hop-surface)] p-1 ring-1 ring-[var(--hop-line)] shadow-[0_1px_2px_rgba(17,17,17,0.04)] ${className}`}
    >
      {actions.map((a, i) => {
        const open = shown === a.id;
        const isDone = done === a.id;
        const danger = a.tone === "danger";
        return (
          <motion.button
            key={a.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            tabIndex={i === focusIndex ? 0 : -1}
            aria-label={open ? undefined : a.label}
            aria-busy={busy === a.id || undefined}
            onPointerEnter={() => setActive(a.id)}
            onFocus={() => {
              setActive(a.id);
              setFocusIndex(i);
            }}
            onBlur={() => setActive(null)}
            onClick={() => run(a)}
            whileTap={{ scale: 0.95 }}
            className={`relative flex h-9 shrink-0 items-center rounded-full px-2.5 text-[13px] font-medium outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${
              danger ? "text-[var(--hop-danger)]" : "text-[var(--hop-ink)]"
            }`}
          >
            {open && (
              <motion.span
                layoutId={`${uid}-pill`}
                transition={spring}
                className={`absolute inset-0 rounded-full ${danger ? "bg-[var(--hop-danger)]/10" : "bg-[var(--hop-mist)]"}`}
              />
            )}
            <span className="relative grid size-4 place-items-center" aria-hidden>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={isDone ? "check" : "icon"}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={{ type: "spring", bounce: 0.4, duration: 0.3 }}
                  className={`grid place-items-center [&>svg]:size-4 ${isDone && !danger ? "text-[var(--hop-success-text,#0b7a4c)]" : ""}`}
                >
                  {isDone ? <Check strokeWidth={2.5} /> : a.icon}
                </motion.span>
              </AnimatePresence>
            </span>
            {/* Only the label's width animates, so text never stretches and neighbours glide. */}
            <motion.span
              initial={false}
              animate={{ width: open ? "auto" : 0, opacity: open ? 1 : 0 }}
              transition={spring}
              className="relative overflow-hidden whitespace-nowrap"
              aria-hidden={!open}
            >
              <span className="block pl-1.5">{isDone ? a.done ?? "Done" : a.label}</span>
            </motion.span>
          </motion.button>
        );
      })}
      <span className="sr-only" aria-live="polite">
        {done ? actions.find((a) => a.id === done)?.done ?? "Done" : ""}
      </span>
    </div>
  );
}
