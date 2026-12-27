import { motion } from "motion/react";
import { useRef, type KeyboardEvent } from "react";
import { useHopSound } from "./hop-sound";

export interface SavedCard {
  id: string;
  /** Card name, e.g. "HDFC Millennia". */
  name: string;
  /** Last four digits only. Never pass a full card number. */
  last4: string;
  /** e.g. "Visa", "RuPay", "Mastercard". */
  network?: string;
  /** e.g. "08/28". */
  expiry?: string;
  /** Card background: any CSS background, e.g. a gradient. */
  background?: string;
  /** Text colour on the card. */
  color?: string;
  /** Small tag on the open card, e.g. "Default". */
  tag?: string;
}

export interface CardStackProps {
  cards: SavedCard[];
  /** The open card's id. */
  value: string;
  onChange: (id: string) => void;
  /** How much of each closed card shows, in px. */
  peek?: number;
  label?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.18, duration: 0.55 } as const;
const RATIO = 0.6;

/**
 * Saved cards as a stack. The open card sits on top at full size; the rest
 * wait below as tabs. Tap one and it slides up while the others make room,
 * like pulling a card out of a wallet. Shows masked numbers only.
 */
export function CardStack({ cards, value, onChange, peek = 44, label = "Saved cards", className = "" }: CardStackProps) {
  const play = useHopSound();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const open = cards.find((c) => c.id === value) ?? cards[0];
  const rest = cards.filter((c) => c.id !== open?.id);

  function pick(c: SavedCard, focus = false) {
    if (c.id !== value) {
      play("slot");
      onChange(c.id);
    }
    if (focus) requestAnimationFrame(() => refs.current[c.id]?.focus({ preventScroll: true }));
  }

  function onKeyDown(e: KeyboardEvent) {
    const i = cards.findIndex((c) => c.id === open?.id);
    let n = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (i + 1) % cards.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = (i - 1 + cards.length) % cards.length;
    else return;
    e.preventDefault();
    pick(cards[n], true);
  }

  return (
    <div className={`@container w-full ${className}`}>
      <div
        role="radiogroup"
        aria-label={label}
        onKeyDown={onKeyDown}
        // Trim the stack at its bottom edge so the last card shows as a tab, while focus rings and shadows still show on the sides.
        className="relative w-full [clip-path:inset(-12px_-12px_0_-12px)]"
        style={{ height: `calc(${RATIO * 100}cqw + ${rest.length * peek + (rest.length ? 12 : 0)}px)` }}
      >
        {cards.map((c) => {
          const isOpen = c.id === open?.id;
          const slot = isOpen ? -1 : rest.findIndex((r) => r.id === c.id);
          const y = isOpen ? "0px" : `calc(${RATIO * 100}cqw + 12px + ${slot * peek}px)`;
          return (
            <motion.button
              key={c.id}
              ref={(el) => {
                refs.current[c.id] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isOpen}
              aria-label={`${c.name}, ${c.network ? c.network + " " : ""}ending ${c.last4}${c.expiry ? `, expires ${c.expiry}` : ""}`}
              tabIndex={isOpen ? 0 : -1}
              onClick={() => pick(c)}
              initial={false}
              animate={{ top: y, scale: isOpen ? 1 : 0.96 }}
              transition={spring}
              style={{
                zIndex: isOpen ? cards.length + 1 : slot + 1,
                background: c.background ?? "linear-gradient(135deg,#1b1f2a,#3a3f52)",
                color: c.color ?? "#fff",
                aspectRatio: `1 / ${RATIO}`,
              }}
              className="absolute inset-x-0 flex w-full flex-col justify-between overflow-hidden rounded-[18px] p-[6cqw] text-left shadow-[0_1px_2px_rgba(17,17,17,0.12),0_12px_28px_-14px_rgba(17,17,17,0.45)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/50"
            >
              <span className="flex items-start justify-between gap-3" style={{ minHeight: peek - 12 }}>
                <span className="truncate text-[14px] font-semibold">{c.name}</span>
                <span className="shrink-0 text-[12px] font-semibold tracking-wide opacity-90">{c.network}</span>
              </span>
              <motion.span className="flex items-end justify-between gap-3" initial={false} animate={{ opacity: isOpen ? 1 : 0 }} transition={{ duration: 0.25 }}>
                <span>
                  <span className="block font-mono text-[clamp(15px,5.5cqw,22px)] tracking-[0.12em]">•••• {c.last4}</span>
                  {c.expiry && <span className="mt-1 block text-[12px] opacity-75">Expires {c.expiry}</span>}
                </span>
                {c.tag && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm">{c.tag}</span>}
              </motion.span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
