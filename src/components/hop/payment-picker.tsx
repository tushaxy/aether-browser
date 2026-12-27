import { AnimatePresence, motion } from "motion/react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export type PaymentKind = "upi" | "card" | "netbanking" | "wallet" | "other";

export interface PaymentMethod {
  id: string;
  kind: PaymentKind;
  /** e.g. "PhonePe", "HDFC Millennia •• 4417", "Netbanking". */
  title: string;
  /** Second line, e.g. a UPI ID or "Expires 08/28". */
  subtitle?: string;
  /** Shown under the chosen method: what happens when they pay. */
  detail?: string;
  /** Small tag, e.g. "Recommended" or "Default". */
  tag?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface PaymentPickerProps {
  methods: PaymentMethod[];
  /** Selected method id. */
  value: string;
  onChange: (id: string) => void;
  /** Group headings. Set a kind to "" to hide its heading. */
  headings?: Partial<Record<PaymentKind, string>>;
  label?: string;
  className?: string;
}

const ORDER: PaymentKind[] = ["upi", "card", "netbanking", "wallet", "other"];
const HEADINGS: Record<PaymentKind, string> = { upi: "UPI", card: "Cards", netbanking: "Netbanking", wallet: "Wallets", other: "Other" };
const spring = { type: "spring", bounce: 0.2, duration: 0.45 } as const;

/**
 * Choose how to pay, UPI first. The highlight slides to the method you pick
 * and that row opens to say what happens next, like "You'll approve in
 * PhonePe", so nobody is surprised by the screen that follows. Only shows
 * saved methods as you describe them; card numbers and PINs never come here.
 */
export function PaymentPicker({ methods, value, onChange, headings = {}, label = "Payment method", className = "" }: PaymentPickerProps) {
  const id = useId();
  const play = useHopSound();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const enabled = methods.filter((m) => !m.disabled);
  const heads = { ...HEADINGS, ...headings };
  const groups = ORDER.map((k) => ({ kind: k, items: methods.filter((m) => m.kind === k) })).filter((g) => g.items.length);

  function pick(m: PaymentMethod, focus = false) {
    if (m.disabled) return;
    if (m.id !== value) {
      play("tap");
      onChange(m.id);
    }
    if (focus) refs.current[m.id]?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    const i = enabled.findIndex((m) => m.id === value);
    let next = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (i + 1) % enabled.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (i - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    else return;
    e.preventDefault();
    pick(enabled[next], true);
  }

  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={`flex flex-col gap-4 ${className}`}>
      {groups.map((g) => (
        <div key={g.kind} role="group" aria-label={heads[g.kind] || undefined}>
          {heads[g.kind] && <p className="mb-1.5 px-1 text-[12px] font-medium text-[var(--hop-muted)]">{heads[g.kind]}</p>}
          <div className="flex flex-col gap-1">
            {g.items.map((m) => {
              const on = m.id === value;
              return (
                <button
                  key={m.id}
                  ref={(el) => {
                    refs.current[m.id] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-disabled={m.disabled || undefined}
                  tabIndex={on ? 0 : -1}
                  onClick={() => pick(m)}
                  className={`relative w-full rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${
                    m.disabled ? "cursor-not-allowed opacity-45" : "hover:bg-[var(--hop-mist)]/60"
                  }`}
                >
                  {on && (
                    <motion.span
                      layoutId={`${id}-sel`}
                      transition={spring}
                      className="absolute inset-0 rounded-xl bg-[var(--hop-surface)] ring-[1.5px] ring-[var(--hop-ink)] shadow-[0_1px_2px_rgba(17,17,17,0.06),0_6px_16px_-8px_rgba(17,17,17,0.18)]"
                    />
                  )}
                  <span className="relative flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-[var(--hop-mist)] text-[13px] font-semibold text-[var(--hop-ink)]">
                      {m.icon ?? m.title.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-medium text-[var(--hop-ink)]">{m.title}</span>
                        {m.tag && (
                          <span className="shrink-0 rounded-full bg-[var(--hop-mist)] px-1.5 py-px text-[11px] font-medium text-[var(--hop-body)]">{m.tag}</span>
                        )}
                      </span>
                      {m.subtitle && <span className="block truncate text-[12px] text-[var(--hop-muted)]">{m.subtitle}</span>}
                    </span>
                    <span
                      aria-hidden
                      className={`grid size-[18px] shrink-0 place-items-center rounded-full ring-[1.5px] transition-colors ${on ? "ring-[var(--hop-ink)]" : "ring-[var(--hop-ink)]/20"}`}
                    >
                      <motion.span
                        className="size-2.5 rounded-full bg-[var(--hop-ink)]"
                        initial={false}
                        animate={{ scale: on ? 1 : 0 }}
                        transition={{ type: "spring", bounce: 0.4, duration: 0.35 }}
                      />
                    </span>
                  </span>
                  <AnimatePresence initial={false}>
                    {on && m.detail && (
                      <motion.span
                        key="detail"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={spring}
                        className="relative block overflow-hidden"
                      >
                        <span className="block pt-2 pl-12 text-[12px] leading-[18px] text-[var(--hop-body)]">{m.detail}</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
