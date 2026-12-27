"use client";

import { useId, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useReducedMotion, useReducedMotionConfig } from "motion/react";
import { ArrowRight } from "lucide-react";

export interface CtaAction {
  label: ReactNode;
  /** Renders a link; without it the action is a button. */
  href?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

export interface CtaBannerProps {
  /** A short line above the headline. */
  eyebrow?: ReactNode;
  title: ReactNode;
  /** One line under the headline. */
  description?: ReactNode;
  primary: CtaAction;
  secondary?: CtaAction;
  /** Holds the light where it is (also stopped under reduced motion). */
  paused?: boolean;
  /** One lap of the light around the edge, in ms. Default 9000. */
  lapDuration?: number;
  /** Heading level of the headline. Default 2. */
  headingLevel?: 2 | 3;
  className?: string;
}

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]";
const btn = `inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[14px] font-medium leading-5 tracking-[-0.006em] transition-transform motion-safe:active:scale-[0.97] ${focusRing}`;
/** Shows only the 1 px edge of a box with 1 px of padding. */
const EDGE_MASK: CSSProperties = {
  WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
  WebkitMaskComposite: "xor",
  mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
};
/** One round light, violet ahead and blue behind. Every stop eases to nothing, so it has no visible end. */
const light = (color: string, at: string) =>
  `radial-gradient(ellipse 36% 36% at ${at} 50%, ${[100, 78, 45, 18, 5, 0].map((a, i) => `color-mix(in srgb, ${color} ${a}%, transparent) ${i * 20}%`).join(", ")})`;
const LIGHT = `${light("#a78bfa", "60%")}, ${light("var(--select)", "42%")}`;

const noSubscribe = () => () => {};

/** Reduced motion, read only after hydration so the server and the first client render match. */
function useReduce() {
  const reducedByConfig = useReducedMotionConfig();
  const prefers = Boolean(useReducedMotion() || reducedByConfig);
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  return hydrated && prefers;
}

function Action({ a, className, children }: { a: CtaAction; className: string; children: ReactNode }) {
  if (a.href)
    return (
      <a href={a.href} onClick={a.onClick} className={className}>
        {children}
      </a>
    );
  return (
    <button type="button" onClick={a.onClick} className={className}>
      {children}
    </button>
  );
}

/**
 * The closing call to action of a page: headline, one line and two buttons on a card whose 1 px edge carries a soft
 * light that travels slowly around it. The light is one round gradient that follows the card's outline: the edge shows
 * it through a 1 px mask, and a much fainter copy lights the surface beside it.
 */
export function CtaBanner({ eyebrow, title, description, primary, secondary, paused = false, lapDuration = 9000, headingLevel = 2, className = "" }: CtaBannerProps) {
  const reduce = useReduce();
  const id = useId();
  const H = `h${headingLevel}` as "h2" | "h3";

  const beam = (size: number): CSSProperties => ({
    width: size,
    height: size,
    background: LIGHT,
    offsetPath: "rect(0 100% 100% 0 round 24px)",
    offsetDistance: "12%",
    animation: reduce ? undefined : `cta-lap ${lapDuration}ms linear infinite`,
    animationPlayState: paused ? "paused" : "running",
  });

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`@container relative w-full overflow-visible rounded-[24px] bg-surface bg-[radial-gradient(120%_90%_at_50%_0%,color-mix(in_srgb,var(--fg)_4%,transparent),transparent_70%)] shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-8px_rgb(0_0_0/0.08)] dark:shadow-none ${className}`}
    >
      <style>{"@keyframes cta-lap{from{offset-distance:12%}to{offset-distance:112%}}"}</style>
      {/* The light on the surface, close to the edge. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] opacity-[0.06] dark:opacity-[0.1]">
        <span className="absolute left-0 top-0" style={beam(360)} />
      </span>
      {/* The resting edge, and the light travelling on it. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] bg-[color-mix(in_srgb,var(--fg)_11%,transparent)] p-px" style={EDGE_MASK}>
        <span className="absolute left-0 top-0" style={beam(420)} />
      </span>

      <div className="relative flex flex-col gap-6 p-6 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-10 @2xl:p-10">
        <div className="min-w-0 max-w-[520px]">
          {eyebrow && <p className="mb-2 text-[13px] font-medium leading-5 text-fg-muted">{eyebrow}</p>}
          <H id={`${id}-title`} className="text-balance text-[24px] font-medium leading-[30px] tracking-[-0.022em] text-fg @2xl:text-[28px] @2xl:leading-[34px]">
            {title}
          </H>
          {description && <p className="mt-2 text-pretty text-[15px] leading-[22px] text-fg-muted">{description}</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-3 @md:flex-row @md:items-center">
          <Action a={primary} className={`${btn} group bg-[image:var(--grad-primary)] text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)]`}>
            {primary.label}
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden className="transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" />
          </Action>
          {secondary && (
            <Action a={secondary} className={`${btn} bg-subtle text-fg relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:opacity-0 after:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--fg)_18%,transparent)] dark:after:opacity-100 dark:bg-raised`}>
              {secondary.label}
            </Action>
          )}
        </div>
      </div>
    </section>
  );
}
