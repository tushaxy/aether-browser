import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface ExpandItem {
  id: string;
  title: string;
  subtitle: string;
  /** A small visual: an emoji, an icon or an image. */
  media: ReactNode;
  /** Shown only once the card is open. */
  details: ReactNode;
}

const spring = { type: "spring", bounce: 0.18, duration: 0.5 } as const;

/**
 * A list where each row grows into a full card in place. The title and media
 * travel with it, so the person never loses track of what they tapped.
 */
export function ExpandCardList({ items }: { items: ExpandItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const play = useHopSound();
  const scope = useId();
  const open = items.find((i) => i.id === openId) ?? null;
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // Move focus into the card without scrolling the page.
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative w-full">
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <motion.li key={item.id} layoutId={`${scope}-card-${item.id}`} transition={spring} className="rounded-2xl bg-[var(--hop-surface)]" style={{ borderRadius: 16 }}>
            <button
              type="button"
              onClick={() => {
                play("reveal");
                setOpenId(item.id);
              }}
              className="flex w-full items-center gap-3 rounded-2xl p-3 text-left outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
            >
              <motion.span layoutId={`${scope}-media-${item.id}`} transition={spring} className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--hop-mist)] text-xl">
                {item.media}
              </motion.span>
              <span className="min-w-0">
                <motion.span layoutId={`${scope}-title-${item.id}`} transition={spring} className="block font-semibold text-[var(--hop-ink)]">
                  {item.title}
                </motion.span>
                <motion.span layoutId={`${scope}-sub-${item.id}`} transition={spring} className="block text-sm text-[var(--hop-muted)]">
                  {item.subtitle}
                </motion.span>
              </span>
            </button>
          </motion.li>
        ))}
      </ul>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpenId(null)}
              className="absolute -inset-3 z-10 rounded-3xl bg-[var(--hop-mist)]/70 backdrop-blur-[2px]"
            />
            <motion.div
              key="card"
              layoutId={`${scope}-card-${open.id}`}
              transition={spring}
              role="dialog"
              aria-modal="true"
              aria-label={open.title}
              className="absolute inset-x-0 top-0 z-20 overflow-hidden bg-[var(--hop-surface)] p-5 shadow-[0_20px_50px_-20px_rgba(27,31,42,0.4)]"
              style={{ borderRadius: 24 }}
            >
              <div className="flex items-start gap-4">
                <motion.span layoutId={`${scope}-media-${open.id}`} transition={spring} className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[var(--hop-mist)] text-3xl">
                  {open.media}
                </motion.span>
                <div className="min-w-0 flex-1 pt-1">
                  <motion.span layoutId={`${scope}-title-${open.id}`} transition={spring} className="block text-lg font-semibold text-[var(--hop-ink)]">
                    {open.title}
                  </motion.span>
                  <motion.span layoutId={`${scope}-sub-${open.id}`} transition={spring} className="block text-sm text-[var(--hop-muted)]">
                    {open.subtitle}
                  </motion.span>
                </div>
                <button
                  type="button"
                  ref={closeRef}
                  onClick={() => setOpenId(null)}
                  aria-label="Close"
                  className="grid size-8 place-items-center rounded-full bg-[var(--hop-mist)] text-[var(--hop-muted)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                >
                  <X className="size-4" />
                </button>
              </div>
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                className="mt-4 text-[var(--hop-ink)]/80"
              >
                {open.details}
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
