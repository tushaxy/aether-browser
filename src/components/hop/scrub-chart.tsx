import { motion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { NumberTicker } from "./number-ticker";
import { useHopSound } from "./hop-sound";

export interface ChartPoint {
  /** Shown while this point is selected, e.g. "12 Mar". */
  label: string;
  value: number;
}

export interface ScrubChartProps {
  data: ChartPoint[];
  /** Text before the value, e.g. "₹". */
  prefix?: string;
  /** Locale for grouping, e.g. "en-IN". */
  locale?: string;
  /** Decimal places for the value. */
  decimals?: number;
  /** Chart height in pixels. */
  height?: number;
  /** Shown when nobody is scrubbing, e.g. "Past 30 days". */
  restingLabel?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.15, duration: 0.35 } as const;

/**
 * A price chart you drag across. The number on top rolls to the value under
 * your finger and the line after that point fades back, so you can feel how
 * the value moved. Arrow keys scrub too.
 */
export function ScrubChart({
  data,
  prefix = "",
  locale = "en-US",
  decimals = 0,
  height = 160,
  restingLabel = "",
  className = "",
}: ScrubChartProps) {
  const clipId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const play = useHopSound();

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.offsetWidth));
    ro.observe(el);
    setWidth(el.offsetWidth);
    return () => ro.disconnect();
  }, []);

  const last = data.length - 1;
  const index = active ?? last;
  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 8;
  const x = (i: number) => (last === 0 ? 0 : (i / last) * width);
  const y = (v: number) => pad + (1 - (v - min) / (max - min || 1)) * (height - pad * 2);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;

  // One soft notch per point you pass; higher values click higher.
  useEffect(() => {
    if (active === null) return;
    play("detent", (data[active].value - min) / (max - min || 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const current = data[index];
  const change = current.value - data[0].value;
  const pct = (change / data[0].value) * 100;
  const up = change >= 0;

  function pick(e: PointerEvent) {
    const rect = box.current!.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setActive(Math.round(t * last));
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, index + step)));
  }

  return (
    <div className={className}>
      <div className="mb-3">
        <NumberTicker
          value={current.value}
          prefix={prefix}
          locale={locale}
          decimals={decimals}
          className="text-[30px] font-semibold tracking-[-0.03em] text-[var(--hop-ink)]"
        />
        <p className="mt-1 flex gap-2 text-[13px]">
          <span className={`font-medium tabular-nums ${up ? "text-[var(--hop-success-text,#0b7a4c)]" : "text-[var(--hop-danger)]"}`}>
            {up ? "+" : "−"}
            {Math.abs(pct).toFixed(1)}%
          </span>
          <span className="text-[var(--hop-muted)]">{active === null ? restingLabel : current.label}</span>
        </p>
      </div>

      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label="Price history"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={index}
        aria-valuetext={`${current.label}: ${prefix}${current.value.toLocaleString(locale)}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || e.buttons) pick(e);
        }}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onPointerUp={(e) => e.pointerType !== "mouse" && setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className="relative cursor-crosshair touch-pan-y rounded-lg outline-none select-none focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40"
        style={{ height }}
      >
        {width > 0 && (
          <svg width={width} height={height} className="block overflow-visible" aria-hidden>
            <defs>
              <linearGradient id={`${clipId}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--hop-accent)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--hop-accent)" stopOpacity="0" />
              </linearGradient>
              <clipPath id={clipId}>
                <motion.rect y={-pad} height={height + pad * 2} initial={false} animate={{ width: x(index) + 1 }} transition={spring} />
              </clipPath>
            </defs>
            <path d={line} fill="none" stroke="var(--hop-ink)" strokeOpacity={0.14} strokeWidth={2} strokeLinejoin="round" />
            <g clipPath={`url(#${clipId})`}>
              <path d={area} fill={`url(#${clipId}-fill)`} />
              <motion.path
                d={line}
                fill="none"
                stroke="var(--hop-accent)"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />
            </g>
            {active !== null && (
              <line x1={x(index)} x2={x(index)} y1={0} y2={height} stroke="var(--hop-ink)" strokeOpacity={0.12} strokeDasharray="3 3" />
            )}
            <motion.circle
              r={5}
              fill="white"
              stroke="var(--hop-accent)"
              strokeWidth={2.5}
              initial={false}
              animate={{ cx: x(index), cy: y(current.value) }}
              transition={spring}
            />
          </svg>
        )}
      </div>
    </div>
  );
}
