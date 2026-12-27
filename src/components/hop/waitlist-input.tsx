import { AnimatePresence, motion, useAnimate } from "motion/react";
import { Loader2, MailCheck } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useHopSound } from "./hop-sound";

type Status = "idle" | "loading" | "success" | "error";

export interface WaitlistInputProps {
  /** Saves the email. Resolve when it's stored, reject to show `errorMessage`. */
  onSubmit: (email: string) => Promise<unknown>;
  /** Button text, e.g. "Join waitlist". */
  buttonLabel?: string;
  placeholder?: string;
  /** First line after joining. */
  successTitle?: string;
  /** Second line after joining. Gets the email they used. */
  successMessage?: (email: string) => string;
  /** Shown when onSubmit rejects. */
  errorMessage?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.2, duration: 0.45 } as const;
const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/**
 * An email field that turns into its own confirmation. A bad address gives the
 * field a small shake and says what's wrong; a good one folds the form into a
 * "You're on the list" card in the same spot.
 */
export function WaitlistInput({
  onSubmit,
  buttonLabel = "Join waitlist",
  placeholder = "you@example.com",
  successTitle = "You're on the list",
  successMessage = (email) => `We'll write to ${email} when it's ready.`,
  errorMessage = "That didn't go through. Try again in a moment.",
  className = "",
}: WaitlistInputProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const play = useHopSound();
  const [hint, setHint] = useState("");
  const [scope, animateField] = useAnimate();
  const hintId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (status === "loading") return;
    const value = email.trim();
    if (!looksLikeEmail(value)) {
      setHint(value ? "That email looks incomplete. Use the full address, like name@example.com." : "Enter your email to join.");
      animateField(scope.current, { x: [0, -6, 6, -4, 4, 0] }, { duration: 0.35 });
      play("wrong");
      return;
    }
    setHint("");
    setStatus("loading");
    try {
      await onSubmit(value);
      setStatus("success");
      play("success");
    } catch {
      setStatus("error");
      play("wrong");
      setHint(errorMessage);
    }
  }

  return (
    <motion.div layout transition={spring} className={`w-full max-w-[400px] text-left ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        {status === "success" ? (
          <motion.div
            key="done"
            role="status"
            initial={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            transition={spring}
            className="flex items-center gap-3 rounded-[20px] bg-[var(--hop-mist)] p-3 pr-4"
          >
            <motion.span
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", bounce: 0.5, duration: 0.5, delay: 0.1 }}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--hop-success)] text-white"
              aria-hidden
            >
              <MailCheck className="size-5" />
            </motion.span>
            <span className="min-w-0">
              <span className="block font-semibold text-[var(--hop-ink)]">{successTitle}</span>
              <span className="block truncate text-[13px] text-[var(--hop-muted)]">{successMessage(email.trim())}</span>
            </span>
          </motion.div>
        ) : (
          <motion.form key="form" onSubmit={submit} noValidate exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }} transition={spring}>
            <div
              ref={scope}
              className="flex h-12 items-center gap-1 rounded-full bg-[var(--hop-surface)] p-1 pl-4 ring-1 ring-[var(--hop-ink)]/10 transition-shadow focus-within:ring-2 focus-within:ring-[var(--hop-accent)]"
            >
              <label htmlFor={`${hintId}-email`} className="sr-only">
                Email
              </label>
              <input
                id={`${hintId}-email`}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (hint) setHint("");
                }}
                placeholder={placeholder}
                aria-invalid={!!hint}
                aria-describedby={hint ? hintId : undefined}
                className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--hop-ink)] outline-none placeholder:text-[var(--hop-ink)]/35"
              />
              <motion.button
                type="submit"
                layout
                whileTap={{ scale: 0.96 }}
                transition={spring}
                aria-busy={status === "loading"}
                className="flex h-10 items-center justify-center rounded-full bg-[var(--hop-ink)] px-4 text-sm font-semibold whitespace-nowrap text-[var(--hop-on-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
                style={{ borderRadius: 999 }}
              >
                {status === "loading" ? <Loader2 className="size-4 animate-spin" aria-label="Joining" /> : buttonLabel}
              </motion.button>
            </div>
            <AnimatePresence initial={false}>
              {hint && (
                <motion.p
                  id={hintId}
                  role="alert"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={spring}
                  className="overflow-hidden px-4 pt-2 text-[13px] text-[var(--hop-danger)]"
                >
                  {hint}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
