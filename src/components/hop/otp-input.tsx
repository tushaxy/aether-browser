import { AnimatePresence, motion, useAnimate } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useHopSound } from "./hop-sound";

type Status = "idle" | "checking" | "success" | "error";

export interface OtpInputProps {
  /** Number of boxes. */
  length?: number;
  /**
   * Checks the code once every box is filled. Resolve `true` (or nothing) when
   * it's right, `false` when it's wrong. Rejecting counts as wrong too.
   */
  onComplete: (code: string) => Promise<boolean | void>;
  /** Show dots instead of digits, for your own app passcode. Never for a UPI PIN or card OTP. */
  mask?: boolean;
  /** Name of the field for screen readers, e.g. "One-time code". */
  label?: string;
  /** Shown under the boxes while checking. */
  checkingLabel?: string;
  /** Shown when the code is wrong. */
  errorMessage?: string;
  /** Shown when the code is right. */
  successLabel?: string;
  /** Seconds before "Resend code" is available. 0 hides resend. */
  resendAfter?: number;
  /** Called when the person asks for a new code. */
  onResend?: () => void;
  /** Focus the field when it appears. */
  autoFocus?: boolean;
  className?: string;
}

const spring = { type: "spring", bounce: 0.3, duration: 0.35 } as const;

/**
 * Boxes for a one-time code or your app's own passcode. Each digit pops into its box, pasting a
 * whole code or SMS autofill works, and a wrong code shakes, turns red and
 * clears so you can try again. A right one turns the boxes green, one after
 * another. Built on a single real input, so phones offer the code from SMS.
  *
 * Use it for sign-in codes and your app's own lock passcode. A UPI PIN, ATM PIN
 * or card OTP must never be collected here: UPI PINs go into NPCI's common
 * library and card OTPs into the bank's 3-D Secure page.
 */
export function OtpInput({
  length = 6,
  onComplete,
  mask = false,
  label = "One-time code",
  checkingLabel = "Checking",
  errorMessage = "That code didn't match. Check the message and try again.",
  successLabel = "Verified",
  resendAfter = 30,
  onResend,
  autoFocus = false,
  className = "",
}: OtpInputProps) {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [focused, setFocused] = useState(false);
  const [left, setLeft] = useState(resendAfter);
  const [scope, animate] = useAnimate();
  const play = useHopSound();
  const input = useRef<HTMLInputElement>(null);
  const msgId = useId();

  useEffect(() => {
    if (!resendAfter || left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left, resendAfter]);

  useEffect(() => {
    if (autoFocus) input.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  async function update(next: string) {
    const digits = next.replace(/\D/g, "").slice(0, length);
    // Masked passcodes share one note so the sound never reveals a digit.
    if (digits.length > code.length) play(mask ? "pin" : "tick", mask ? undefined : Number(digits[digits.length - 1]));
    else if (digits.length < code.length) play("tock");
    setCode(digits);
    if (status === "error") setStatus("idle");
    if (digits.length < length) return;
    setStatus("checking");
    let ok = false;
    try {
      ok = (await onComplete(digits)) !== false;
    } catch {
      ok = false;
    }
    if (ok) {
      setStatus("success");
      play("success");
      input.current?.blur();
      return;
    }
    setStatus("error");
    play("wrong");
    await animate(scope.current, { x: [0, -10, 10, -6, 6, 0] }, { duration: 0.4 });
    setCode("");
    input.current?.focus({ preventScroll: true });
  }

  const locked = status === "checking" || status === "success";
  const active = Math.min(code.length, length - 1);

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div ref={scope} className="relative flex w-full max-w-[19.5rem] justify-center gap-1.5 sm:gap-2">
        <input
          ref={input}
          value={code}
          onChange={(e) => update(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={locked}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={length}
          aria-label={label}
          aria-invalid={status === "error"}
          aria-describedby={msgId}
          className="absolute inset-0 z-10 w-full cursor-text opacity-0 disabled:cursor-default"
          style={{ caretColor: "transparent" }}
        />
        {Array.from({ length }, (_, i) => {
          const ch = code[i];
          const isActive = focused && !locked && i === active && status !== "error";
          const tone =
            status === "success"
              ? "bg-[var(--hop-success)] text-white ring-[var(--hop-success)]"
              : status === "error"
                ? "bg-[var(--hop-surface)] text-[var(--hop-danger)] ring-[var(--hop-danger)]"
                : isActive
                  ? "bg-[var(--hop-surface)] text-[var(--hop-ink)] ring-[var(--hop-accent)] ring-2"
                  : ch
                    ? "bg-[var(--hop-surface)] text-[var(--hop-ink)] ring-[var(--hop-ink)]/15"
                    : "bg-[var(--hop-mist)] text-[var(--hop-ink)] ring-transparent";
          return (
            <motion.div
              key={i}
              animate={status === "success" ? { scale: [1, 1.12, 1] } : { scale: 1 }}
              transition={{ ...spring, delay: status === "success" ? i * 0.05 : 0 }}
              className={`relative grid h-14 max-w-11 min-w-8 flex-1 place-items-center rounded-xl text-[22px] font-semibold tabular-nums ring-1 transition-colors duration-200 ${tone}`}
              style={{ transitionDelay: status === "success" ? `${i * 50}ms` : "0ms" }}
              aria-hidden
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {ch ? (
                  <motion.span
                    key={ch + i}
                    initial={{ y: 12, opacity: 0, scale: 0.6 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    exit={{ y: -8, opacity: 0, scale: 0.6 }}
                    transition={spring}
                  >
                    {mask ? <span className="block size-3 rounded-full bg-current" /> : ch}
                  </motion.span>
                ) : (
                  isActive && (
                    <motion.span
                      key="caret"
                      className="block h-6 w-[2px] rounded-full bg-[var(--hop-accent)]"
                      animate={{ opacity: [1, 0, 1] }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    />
                  )
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      <div id={msgId} aria-live="polite" className="mt-3 min-h-5 text-center text-[13px]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={status}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={spring}
            className={`flex items-center justify-center gap-1.5 ${
              status === "error"
                ? "text-[var(--hop-danger)]"
                : status === "success"
                  ? "font-medium text-[var(--hop-success-text,#0b7a4c)]"
                  : "text-[var(--hop-muted)]"
            }`}
          >
            {status === "checking" && (
              <>
                <Loader2 className="size-3.5 animate-spin" /> {checkingLabel}
              </>
            )}
            {status === "success" && (
              <>
                <Check className="size-3.5" strokeWidth={3} /> {successLabel}
              </>
            )}
            {status === "error" && errorMessage}
            {status === "idle" && resendAfter > 0 && (
              left > 0 ? (
                <span className="tabular-nums">Resend code in 0:{String(left).padStart(2, "0")}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onResend?.();
                    setLeft(resendAfter);
                  }}
                  className="rounded font-medium text-[var(--hop-accent-text,#1a6fd6)] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--hop-accent)]/50"
                >
                  Resend code
                </button>
              )
            )}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
