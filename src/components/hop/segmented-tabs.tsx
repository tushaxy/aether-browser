import { AnimatePresence, motion } from "motion/react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface SegmentedTab<T extends string> {
  value: T;
  label: string;
  /** Optional icon shown before the label. */
  icon?: ReactNode;
}

export interface SegmentedTabsProps<T extends string> {
  tabs: SegmentedTab<T>[];
  /** The selected tab's value. */
  value: T;
  onChange: (value: T) => void;
  /** Name for the tab list, read by screen readers, e.g. "Wallet actions". */
  label: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.2, duration: 0.45 } as const;

/**
 * A row of tabs where the selected pill slides to the tab you pick instead of
 * jumping. Arrow keys move between tabs. Pair it with TabSwap so the content
 * slides in the same direction as the pill.
 */
export function SegmentedTabs<T extends string>({ tabs, value, onChange, label, className = "" }: SegmentedTabsProps<T>) {
  const pillId = useId();
  const play = useHopSound();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: KeyboardEvent, index: number) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    play("pop", next);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`@container inline-flex rounded-full bg-[var(--hop-mist)] p-1 ${className}`}
    >
      {tabs.map((tab, i) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              if (!selected) play("pop", i);
              onChange(tab.value);
            }}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`relative flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm @[20rem]:px-4 font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${
              selected ? "text-[var(--hop-ink)]" : "text-[var(--hop-muted)] hover:text-[var(--hop-ink)]"
            }`}
          >
            {selected && (
              <motion.span
                layoutId={pillId}
                transition={spring}
                className="absolute inset-0 rounded-full bg-[var(--hop-surface)] shadow-[0_1px_2px_rgba(0,0,0,0.06),0_2px_8px_-2px_rgba(0,0,0,0.08)]"
                style={{ borderRadius: 999 }}
              />
            )}
            <span className="relative flex min-w-0 items-center gap-1.5">
              {/* Icons step aside when the row is tight, so labels never clip. */}
              {tab.icon && <span className="hidden shrink-0 @[22rem]:inline-flex">{tab.icon}</span>}
              <span className="truncate">{tab.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface TabSwapProps {
  /** Index of the selected tab. Content slides left when it grows, right when it shrinks. */
  index: number;
  children: ReactNode;
  className?: string;
}

/**
 * Swaps tab content with a slide whose direction matches the move: going to a
 * tab on the right slides the new content in from the right.
 */
export function TabSwap({ index, children, className = "" }: TabSwapProps) {
  const prev = useRef(index);
  const direction = index >= prev.current ? 1 : -1;
  prev.current = index;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div
          key={index}
          custom={direction}
          variants={{
            enter: (d: number) => ({ x: 48 * d, opacity: 0, filter: "blur(4px)" }),
            center: { x: 0, opacity: 1, filter: "blur(0px)" },
            exit: (d: number) => ({ x: -48 * d, opacity: 0, filter: "blur(4px)" }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={spring}
          role="tabpanel"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
