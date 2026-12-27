import { AnimatePresence, motion } from "motion/react";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useHopSound } from "./hop-sound";

export interface CopyButtonProps {
  /** The text to put on the clipboard. */
  value: string;
  /** Accessible label, e.g. "Copy install command". */
  label?: string;
  className?: string;
}

/** Copies text and morphs its icon into a check, then back. */
export function CopyButton({ value, label = "Copy", className = "" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const play = useHopSound();

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard can be blocked in some embeds; fall back to a hidden textarea.
      const t = document.createElement("textarea");
      t.value = value;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    play("snap");
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <motion.button
      type="button"
      onClick={copy}
      whileTap={{ scale: 0.9 }}
      aria-label={copied ? "Copied" : label}
      className={`relative grid size-9 place-items-center rounded-xl text-current outline-none hover:bg-[var(--hop-ink)]/5 focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 ${className}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={copied ? "check" : "copy"}
          initial={{ scale: 0.4, opacity: 0, rotate: copied ? -45 : 45 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ type: "spring", bounce: 0.4, duration: 0.35 }}
          className={copied ? "text-[var(--hop-success)]" : ""}
        >
          {copied ? <Check className="size-4" strokeWidth={3} /> : <Copy className="size-4" />}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
