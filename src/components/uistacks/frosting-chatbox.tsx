"use client";

import {
  type CSSProperties,
  type ComponentProps,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
  cloneElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowUp, Check, ChevronDown, File, Microphone, Plus, Snowflake, X } from "meya-icons/react/outline";

export interface FrostingChatboxProps {
  placeholder?: string;
  models?: string[];
  onSubmit: (text: string, model: string, files: File[]) => void;
  /**
   * Return a transcript to add to the draft. Pressing the mic again aborts the signal: stop listening and return
   * what you heard. Call onLevel with the mic level (0 to 1) to move the meter. Throw an Error to show its message.
   * Omit this to hide the mic.
   */
  onVoice?: (signal: AbortSignal, onLevel: (level: number) => void) => string | Promise<string>;
  /** Keep the ice still, for example in a paused preview. */
  paused?: boolean;
  className?: string;
}

// Paint each corner once at 2x. The mask grows over this texture without a
// render loop or a layout read. Angles are measured from the nearest edge.
function paintIce(canvas: HTMLCanvasElement, seed: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 160, 96);
  ctx.lineCap = "round";
  ctx.strokeStyle = ctx.fillStyle = "#d2eaff";

  function branch(c: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, depth: number) {
    const n = Math.ceil(length / (depth ? 3 : 5));
    const dx = (Math.cos(angle) * length) / n,
      dy = (Math.sin(angle) * length) / n;
    for (let i = 0; i < n; i++) {
      const taper = 1 - i / n;
      c.lineWidth = (depth === 0 ? 1.1 : depth === 1 ? 0.65 : 0.44) * (0.55 + 0.45 * taper);
      c.globalAlpha = (0.4 + random() * 0.5) * (0.6 + 0.4 * taper) * (1 - depth * 0.18);
      c.beginPath();
      c.moveTo(x, y);
      x += dx;
      y += dy;
      c.lineTo(x, y);
      c.stroke();
      if (depth === 2 || i === 0) continue;
      const size = length * taper * (0.12 + random() * 0.26);
      if (size < 2) continue;
      for (const side of [-1, 1]) {
        branch(c, x, y, angle + (side * Math.PI) / 3, size * (0.65 + random() * 0.4), depth + 1);
      }
    }
  }

  // Long spines interleaved with little six-sided crystals at the rim.
  for (const [x, y, degrees, length] of [
    [21, 0, 7, 118],
    [37, 0, 24, 65],
    [8, 4, 29, 102],
    [4, 6, 44, 73],
    [0, 10, 66, 65],
    [0, 21, 83, 55],
    [72, 0, 26, 39],
    [0, 36, 32, 36],
  ]) {
    branch(ctx, x, y, ((degrees + random() * 4) * Math.PI) / 180, length, 0);
  }
  for (let i = 0; i < 26; i++) {
    const x = random() * 121,
      y = random() * 13,
      angle = random();
    for (let j = 0; j < 6; j++) branch(ctx, x, y, angle + (j * Math.PI) / 3, 2 + random() * 9, 1);
  }
  for (let i = 0; i < 1300; i++) {
    const x = random() * 155,
      y = random() ** 2 * (86 - x * 0.45);
    ctx.globalAlpha = random() * 0.75;
    ctx.beginPath();
    ctx.arc(x, y, 0.15 + random() ** 4 * 0.82, 0, 2 * Math.PI);
    ctx.fill();
  }
  // Larger flakes glint where the ferns thin out.
  for (const [x, y, r] of [
    [51, 49, 7],
    [111, 26, 5],
    [30, 68, 3.5],
    [89, 12, 3],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(random());
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, r);
      ctx.moveTo(-r * 0.23, r * 0.78);
      ctx.lineTo(0, r * 0.54);
      ctx.lineTo(r * 0.23, r * 0.78);
    }
    ctx.stroke();
    ctx.restore();
  }
  // Soft falloff keeps the edges organic even on narrow composers.
  ctx.globalCompositeOperation = "destination-in";
  ctx.globalAlpha = 1;
  ctx.scale(1, 0.57);
  const fade = ctx.createRadialGradient(0, 0, 32, 0, 0, 158);
  fade.addColorStop(0, "#fff");
  fade.addColorStop(0.63, "#ffffffc0");
  fade.addColorStop(1, "#fff0");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 160, 170);
  ctx.globalCompositeOperation = "source-over";
}

// Each seed is painted once per page and copied after that, so a form full of frosted controls costs one paint.
const painted = new Map<number, HTMLCanvasElement>();
function iceTexture(seed: number) {
  let texture = painted.get(seed);
  if (!texture) {
    texture = document.createElement("canvas");
    texture.width = 320;
    texture.height = 192;
    paintIce(texture, seed);
    painted.set(seed, texture);
  }
  return texture;
}

function Ice({
  lower,
  melted = false,
  paused = false,
  small = false,
}: {
  lower?: boolean;
  melted?: boolean;
  paused?: boolean;
  small?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 320, 192);
    ctx.drawImage(iceTexture(lower ? 12 : 3), 0, 0);
  }, [lower]);
  return (
    <canvas
      aria-hidden
      ref={ref}
      width={320}
      height={192}
      className={`pointer-events-none absolute ${paused || small ? "" : "motion-safe:starting:[mask-size:94%_94%]!"} origin-center bg-[radial-gradient(ellipse_at_top_left,#d2eaff72,transparent_69%)] brightness-[0.6] saturate-[1.9] dark:brightness-100 dark:saturate-100 motion-reduce:transition-none! ${
        small
          ? "right-0 top-0 size-full -scale-x-100"
          : lower
            ? "bottom-0 left-0 h-[72px] w-[98px] -scale-y-100"
            : "right-0 top-0 h-[91px] w-[min(38%,160px)] -scale-x-100"
      }`}
      style={{
        maskImage: "radial-gradient(ellipse 100% 100% at top left, black 27%, transparent 64%)",
        maskRepeat: "no-repeat",
        maskSize: melted ? "32% 32%" : "222% 222%",
        opacity: melted ? 0.38 : 1,
        transition: paused
          ? "none"
          : melted
            ? "mask-size 280ms cubic-bezier(.23,1,.32,1), opacity 180ms ease"
            : "mask-size 3200ms 420ms cubic-bezier(.25,.65,.25,1), opacity 900ms 420ms ease",
      }}
    />
  );
}

const ring = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const icon = `grid size-9 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-subtle hover:text-fg motion-safe:transition-transform active:scale-95 ${ring}`;

// The listening line: dots that drift left, raised into bars by the mic level. The newest sample enters at the right,
// next to the stop button. Drawn on a canvas, and only while listening, so an idle composer runs no loop.
function VoiceMeter({ active, levelRef }: { active: boolean; levelRef: RefObject<number> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!active || !el || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pitch = 6;
    const tick = 70;
    const dot = 2.5;
    const tall = 22;
    let width = 0;
    let height = 0;
    let step = 0;
    let thin = 0;
    let full = 0;
    let ink = "";
    let bars: number[] = [];
    const size = () => {
      // Drawn in the screen's own pixels, page zoom and pixel ratio included, so every bar sits on whole pixels and
      // stays sharp while it moves.
      const box = el.getBoundingClientRect();
      width = el.width = Math.round(box.width * (window.devicePixelRatio || 1));
      height = el.height = Math.round(box.height * (window.devicePixelRatio || 1));
      const unit = el.clientWidth ? width / el.clientWidth : 1;
      step = Math.max(2, Math.round(pitch * unit));
      thin = Math.max(1, Math.round(dot * unit));
      full = Math.round(tall * unit);
      ink = getComputedStyle(el).color;
      const count = Math.ceil(width / step) + 1;
      bars = Array.from({ length: count }, (_, i) => bars[bars.length - count + i] ?? 0);
    };
    size();
    const resize = new ResizeObserver(size);
    resize.observe(el);
    levelRef.current = 0;
    let last = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      if (now - last > tick * 8) last = now - tick;
      while (now - last >= tick) {
        bars.push(Math.min(1, levelRef.current));
        bars.shift();
        levelRef.current = 0;
        last += tick;
      }
      const drift = still ? 0 : Math.round(((now - last) / tick) * step);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = ink;
      bars.forEach((value, i) => {
        const h = Math.round(thin + value ** 0.7 * (full - thin));
        const x = width - thin - (bars.length - 1 - i) * step - drift;
        // The left end fades over the message's own inset, so the full line starts where the text does.
        ctx.globalAlpha = Math.min(1, Math.max(0, x / step));
        ctx.beginPath();
        // Two-pixel dots (1x screens) stay square: a rounded corner that small only blurs them.
        ctx.roundRect(x, Math.round((height - h) / 2), thin, h, thin > 2 ? thin / 2 : 0);
        ctx.fill();
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [active, levelRef]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className={`pointer-events-none absolute top-0 left-0 h-full w-[calc(100%-2px)] text-fg-muted motion-safe:transition-opacity motion-safe:duration-150 ${active ? "" : "opacity-0"}`}
    />
  );
}

export function FrostingChatbox({
  placeholder = "Ask Stacks anything…",
  models = ["Auto", "Fast", "Thinking"],
  onSubmit,
  onVoice,
  paused = false,
  className = "",
}: FrostingChatboxProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const flakes = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [selected, setSelected] = useState("");
  const [listening, setListening] = useState(false);
  const voice = useRef<AbortController | null>(null);
  const level = useRef(0);
  const [error, setError] = useState("");
  const model = models.includes(selected) ? selected : (models[0] ?? "Auto");
  const melted = !!text || !!files.length || listening;
  const ready = !listening && (!!text.trim() || files.length > 0);

  // Stop listening if the composer goes away mid-dictation.
  useEffect(() => () => voice.current?.abort(), []);

  async function dictate() {
    if (!onVoice) return;
    if (voice.current) {
      voice.current.abort();
      return;
    }
    const controller = new AbortController();
    voice.current = controller;
    setListening(true);
    setError("");
    try {
      level.current = 0;
      const words = (await onVoice(controller.signal, (value) => (level.current = Math.max(level.current, value)))).trim();
      if (words) setText((draft) => [draft.trimEnd(), words].filter(Boolean).join(" "));
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "Couldn’t add dictation. Try again.");
    } finally {
      voice.current = null;
      setListening(false);
      input.current?.focus();
    }
  }

  function send() {
    if (!ready) return;
    onSubmit(text.trim(), model, files);
    setFiles([]);
    setText("");
    setError("");
    input.current?.focus();
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    flakes.current?.querySelectorAll("i").forEach((flake, i) => {
      const side = i % 2 ? -1 : 1;
      const drift = side * (10 + ((i * 17) % 48));
      flake.animate?.(
        [
          { transform: "translate(0,0)", opacity: 0 },
          { transform: `translate(${drift * 0.35}px,-${5 + (i % 9)}px)`, opacity: 1, offset: 0.22 },
          { transform: `translate(${drift}px,${32 + (i % 5) * 8}px) rotate(140deg)`, opacity: 0 },
        ],
        { duration: 490 + ((i * 31) % 260), easing: "ease-out" },
      );
    });
  }

  return (
    <div
      className={`relative isolate w-full rounded-[20px] bg-surface p-3 text-fg shadow-[var(--shadow-card)] has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select/50 ${className}`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <Ice melted={melted} paused={paused} />
        <div
          className="absolute inset-0"
          style={{ maskImage: "radial-gradient(circle at 30px calc(100% - 30px), transparent 9px, black 30px)" }}
        >
          <Ice lower melted={melted} paused={paused} />
        </div>
      </div>
      {files.length > 0 && (
        <div className="relative mb-2 flex flex-wrap gap-1.5">
          {files.map((file, i) => (
            <button
              type="button"
              key={i}
              aria-label={`Remove ${file.name}`}
              className={`flex max-w-full items-center gap-1.5 rounded-xl bg-subtle px-2.5 py-2 text-[13px] ${ring}`}
              onClick={() => {
                setFiles(files.filter((_, index) => index !== i));
                input.current?.focus();
              }}
            >
              <File size={15} aria-hidden />
              <span className="truncate">{file.name}</span>
              <X size={14} aria-hidden />
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={input}
        aria-label="Message"
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value);
          setError("");
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.preventDefault();
          if (!event.repeat) send();
        }}
        className="relative block max-h-44 min-h-[74px] w-full resize-none rounded-xl bg-transparent px-1.5 py-1 text-[16px] leading-6 outline-none [field-sizing:content] placeholder:text-fg-subtle sm:text-[15px]"
      />
      <div className="relative mt-2.5 flex items-center gap-1.5">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const added = Array.from(e.currentTarget.files ?? []);
            setFiles((prev) => [...prev, ...added]);
            e.currentTarget.value = "";
            input.current?.focus();
          }}
        />
        <div className="relative flex min-w-0 flex-1 items-center">
          {/* While the mic listens, the meter takes this whole stretch of the row and the controls under it step back. */}
          <div
            inert={listening}
            className={`flex min-w-0 items-center gap-1.5 motion-safe:transition-opacity motion-safe:duration-150 ${listening ? "opacity-0" : ""}`}
          >
            <button type="button" className={icon} aria-label="Attach files" onClick={() => picker.current?.click()}>
              <Plus size={22} aria-hidden />
            </button>
            {models.length > 0 && (
              <label className="relative flex h-8 min-w-0 items-center gap-2 rounded-full bg-subtle px-3 text-[13px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-select">
                <Snowflake size={16} className="shrink-0" aria-hidden />
                <span className="truncate">{model}</span>
                <ChevronDown size={14} className="shrink-0 text-fg-muted" aria-hidden />
                <select
                  aria-label="Model"
                  value={model}
                  onChange={(e) => setSelected(e.target.value)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  {models.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {onVoice && <VoiceMeter active={listening} levelRef={level} />}
        </div>
        {onVoice && (
          <button
            type="button"
            aria-label={listening ? "Stop dictation" : "Dictate"}
            onClick={dictate}
            className={`grid size-9 shrink-0 place-items-center rounded-full motion-safe:transition-[background-color,color,scale] active:scale-95 ${listening ? "bg-track-strong text-fg" : "text-fg-muted hover:bg-subtle hover:text-fg"} ${ring}`}
          >
            {/* Mic and stop square share one cell, so a fast second click never stacks them. */}
            <span className="grid place-items-center [&>*]:col-start-1 [&>*]:row-start-1">
              <Microphone
                size={21}
                aria-hidden
                className={`motion-safe:transition-[opacity,scale] motion-safe:duration-150 ${listening ? "scale-50 opacity-0" : ""}`}
              />
              <span
                aria-hidden
                className={`size-3 rounded-[3px] bg-current motion-safe:transition-[opacity,scale] motion-safe:duration-150 ${listening ? "" : "scale-50 opacity-0"}`}
              />
            </span>
          </button>
        )}
        <button
          type="button"
          aria-label="Send"
          disabled={!ready}
          onClick={send}
          className={`grid size-9 shrink-0 place-items-center rounded-full bg-[var(--inverse)] text-[var(--inverse-fg)] disabled:opacity-35 motion-safe:transition-[opacity,transform] enabled:active:scale-95 ${ring}`}
        >
          <ArrowUp size={22} aria-hidden />
        </button>
      </div>
      <div
        ref={flakes}
        aria-hidden
        className="pointer-events-none absolute inset-0 text-[#78acd4] dark:text-[#d5eaff] motion-reduce:hidden"
      >
        {Array.from({ length: 18 }, (_, i) => (
          <i
            key={i}
            className="absolute rounded-[1px] bg-current opacity-0"
            style={{
              [i % 2 ? "right" : "left"]: 10 + ((i * 7) % 26),
              [i % 2 ? "top" : "bottom"]: 6 + ((i * 9) % 15),
              width: 1.5 + (i % 3),
              height: 1.5 + (i % 2),
            }}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// The compact controls crop the same crystal texture to fit their edge.
// Only the decoration clips, so focus rings and popovers can extend outside.
function FrostEdge({ className, onEmpty = false, outer = "" }: { className: string; onEmpty?: boolean; outer?: string }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] motion-safe:transition-opacity ${onEmpty ? "opacity-0 peer-[:placeholder-shown:not(:focus)]:opacity-100" : ""} ${outer}`}
    >
      <span
        className={`absolute end-0 top-0 motion-safe:transition-opacity motion-safe:duration-150 rtl:-scale-x-100 ${className}`}
      >
        <Ice small />
      </span>
    </span>
  );
}

export function FrostButton({
  children,
  type = "button",
  className = "",
  static: fixed = false,
  ...props
}: ComponentProps<"button"> & { static?: boolean }) {
  return (
    <button
      {...props}
      type={type}
      className={`group/frost-button relative inline-flex min-h-11 items-center justify-center rounded-full bg-[#233342] px-6 text-sm font-medium text-white shadow-[inset_0_1px_0_#ffffff24,0_1px_3px_#0002] enabled:hover:bg-[#2c4053] disabled:cursor-not-allowed disabled:opacity-45 motion-safe:transition-[background-color,scale] ${fixed ? "" : "motion-safe:enabled:active:scale-[.96]"} ${ring} ${className}`}
    >
      <FrostEdge className="h-9 w-[min(40%,62px)] brightness-[1.67] saturate-50 group-[:enabled:hover]/frost-button:opacity-30 group-focus-visible/frost-button:opacity-30 dark:brightness-100 dark:saturate-100" />
      <span className="relative inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
}

type FrostInputProps = Omit<ComponentProps<"input">, "type" | "children"> & {
  type?: "text" | "email" | "search" | "tel" | "url" | "password";
};

export function FrostInput({ className = "", placeholder = " ", type = "text", ...props }: FrostInputProps) {
  return (
    <span className="relative block w-full rounded-[14px]">
      <input
        {...props}
        type={type}
        placeholder={placeholder || " "}
        className={`peer block h-11 w-full rounded-[inherit] bg-subtle px-3.5 text-base text-fg shadow-[inset_0_0_0_1px_var(--edge)] placeholder:text-fg-subtle disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${ring} ${className}`}
      />
      <FrostEdge onEmpty className="h-11 w-[min(28%,82px)]" />
    </span>
  );
}

export function FrostSwitch({ className = "", ...props }: Omit<ComponentProps<"input">, "type" | "role" | "children">) {
  const edge = `frost-knob-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <span className="relative inline-flex size-11 shrink-0 items-center">
      <input
        {...props}
        type="checkbox"
        role="switch"
        className={`peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed ${className}`}
      />
      <span
        aria-hidden
        className="pointer-events-none block h-[26px] w-full rounded-full text-track-strong peer-checked:text-[#47759c] peer-focus-visible:ring-2 peer-focus-visible:ring-select peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface peer-disabled:opacity-45 motion-safe:transition-colors peer-checked:[&_.knob]:translate-x-[18px] peer-checked:[&_.knob]:text-[#39688d]"
      >
        {/* Track, disc and flake are one drawing, so no zoom or scale can round them apart: the gap around the disc
            stays 3 px above, below and at the end, and the flake stays dead centre. overflow-visible: under a zoom
            the browser can round the drawing's box down and would clip the end of the track. */}
        <svg viewBox="0 0 44 26" className="block size-full overflow-visible rtl:-scale-x-100">
          <defs>
            <filter id={edge}>
              <feDropShadow dx="0" dy="0" stdDeviation=".6" floodOpacity=".22" />
            </filter>
          </defs>
          <rect width="44" height="26" rx="13" fill="currentColor" />
          <g className="knob text-transparent motion-safe:transition-[translate,color] motion-safe:duration-150">
            <circle cx="13" cy="13" r="10" fill="#fff" filter={`url(#${edge})`} />
            <Snowflake x={5.5} y={5.5} size={15} />
          </g>
        </svg>
      </span>
    </span>
  );
}

export function FrostCard({ className = "", children, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={`relative isolate rounded-[20px] bg-surface p-5 text-fg shadow-[var(--shadow-card)] ${className}`}
    >
      <FrostEdge className="h-[78px] w-[min(38%,138px)]" />
      <div className="relative">{children}</div>
    </div>
  );
}

// Selection controls share the switch's ice blue. A native input sits on top, so forms, labels and keys work as usual.
const mark = "pointer-events-none grid size-[22px] place-items-center bg-surface text-transparent shadow-[inset_0_0_0_1.5px_var(--track-strong)] peer-checked:bg-[#47759c] peer-checked:text-white peer-checked:shadow-none peer-focus-visible:ring-2 peer-focus-visible:ring-select peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface peer-disabled:opacity-45 motion-safe:transition-colors";

export function FrostCheckbox({ className = "", ...props }: Omit<ComponentProps<"input">, "type" | "children">) {
  return (
    <span className="relative inline-grid size-11 shrink-0 place-items-center">
      <input {...props} type="checkbox" className={`peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed ${className}`} />
      <span aria-hidden className={`${mark} rounded-[7px]`}>
        <Check size={16} />
      </span>
    </span>
  );
}

/** One option. Give every radio in a group the same name; arrow keys move between them. */
export function FrostRadio({ className = "", ...props }: Omit<ComponentProps<"input">, "type" | "children">) {
  return (
    <span className="relative inline-grid size-11 shrink-0 place-items-center">
      <input {...props} type="radio" className={`peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed ${className}`} />
      <span aria-hidden className={`${mark} rounded-full`}>
        <span className="size-2 rounded-full bg-current" />
      </span>
    </span>
  );
}

export function FrostSelect({ className = "", children, ...props }: Omit<ComponentProps<"select">, "multiple">) {
  return (
    <span className="relative block w-full rounded-[14px]">
      <select
        {...props}
        className={`peer block h-11 w-full cursor-pointer appearance-none rounded-[inherit] bg-subtle ps-3.5 pe-10 text-base text-fg shadow-[inset_0_0_0_1px_var(--edge)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${ring} ${className}`}
      >
        {children}
      </select>
      {/* The ice fades out before the chevron so the arrow stays easy to read. */}
      <FrostEdge
        outer="peer-focus-visible:opacity-30 [mask-image:linear-gradient(to_left,transparent_34px,black_78px)] rtl:[mask-image:linear-gradient(to_right,transparent_34px,black_78px)]"
        className="h-11 w-[min(34%,120px)]"
      />
      <ChevronDown size={20} aria-hidden className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg" />
    </span>
  );
}

export function FrostTextarea({ className = "", placeholder = " ", rows = 3, ...props }: Omit<ComponentProps<"textarea">, "children">) {
  return (
    <span className="relative block w-full rounded-[14px]">
      <textarea
        {...props}
        rows={rows}
        placeholder={placeholder || " "}
        className={`peer block max-h-48 min-h-24 w-full resize-none rounded-[inherit] bg-subtle px-3.5 py-2.5 text-base leading-6 text-fg shadow-[inset_0_0_0_1px_var(--edge)] [field-sizing:content] placeholder:text-fg-subtle disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${ring} ${className}`}
      />
      <FrostEdge onEmpty className="h-14 w-[min(32%,110px)]" />
    </span>
  );
}

export interface FrostSegmentedProps {
  /** Names the group for screen readers. */
  label: string;
  options: string[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Adds a hidden field, so the choice is sent with a form. */
  name?: string;
  className?: string;
}

/** A row of options with a sliding thumb. Tab enters once, then arrow keys, Home and End pick. */
export function FrostSegmented({ label, options, value, defaultValue, onValueChange, name, className = "" }: FrostSegmentedProps) {
  const [inner, setInner] = useState(defaultValue ?? options[0] ?? "");
  const current = value ?? inner;
  const index = Math.max(0, options.indexOf(current));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function pick(next: number) {
    const option = options[(next + options.length) % options.length];
    if (option === undefined) return;
    if (value === undefined) setInner(option);
    onValueChange?.(option);
    buttons.current[options.indexOf(option)]?.focus();
  }
  function onKeyDown(event: KeyboardEvent) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const step = { ArrowRight: rtl, ArrowDown: 1, ArrowLeft: -rtl, ArrowUp: -1 }[event.key];
    if (step) pick(index + step);
    else if (event.key === "Home") pick(0);
    else if (event.key === "End") pick(options.length - 1);
    else return;
    event.preventDefault();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`relative isolate grid h-11 auto-cols-fr grid-flow-col rounded-full bg-subtle p-1 shadow-[inset_0_0_0_1px_var(--edge)] ${className}`}
    >
      <FrostEdge className="h-11 w-[min(20%,60px)] opacity-70" />
      <span
        aria-hidden
        className="absolute inset-y-1 start-1 rounded-full bg-raised shadow-[0_1px_3px_#0000001f,0_0_0_1px_var(--edge)] [--dir:1] motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out rtl:[--dir:-1]"
        style={{ width: `calc((100% - 8px) / ${options.length || 1})`, transform: `translateX(calc(${index * 100}% * var(--dir)))` }}
      />
      {options.map((option, i) => (
        <button
          key={option}
          ref={(el) => {
            buttons.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          onClick={() => pick(i)}
          className={`relative z-10 truncate rounded-full px-3 text-sm font-medium motion-safe:transition-colors ${i === index ? "text-fg" : "text-fg-muted"} ${ring}`}
        >
          {option}
        </button>
      ))}
      {name && <input type="hidden" name={name} value={current} />}
    </div>
  );
}

export function FrostSlider({
  className = "",
  min = 0,
  max = 100,
  value,
  defaultValue,
  onChange,
  style,
  ...props
}: Omit<ComponentProps<"input">, "type" | "children" | "min" | "max"> & { min?: number; max?: number }) {
  // With no value a native range starts halfway, so the fill does too.
  const [inner, setInner] = useState(Number(defaultValue ?? min + (max - min) / 2));
  const current = value === undefined ? inner : Number(value);
  const fill = `${(Math.min(Math.max(current - min, 0), max - min) / (max - min || 1)) * 100}%`;
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      defaultValue={value === undefined ? defaultValue : undefined}
      onChange={(event) => {
        if (value === undefined) setInner(Number(event.currentTarget.value));
        onChange?.(event);
      }}
      style={{ ...style, "--fill": fill } as CSSProperties}
      className={`block h-11 w-full cursor-pointer appearance-none bg-transparent outline-none disabled:cursor-not-allowed disabled:opacity-45
        [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,#47759c_var(--fill),var(--track-strong)_var(--fill))] rtl:[&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_left,#47759c_var(--fill),var(--track-strong)_var(--fill))]
        [&::-webkit-slider-thumb]:-mt-[7px] [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_1px_3px_#00000040,0_0_0_1px_#0000000f]
        focus-visible:[&::-webkit-slider-thumb]:shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--select)]
        [&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-track-strong [&::-moz-range-progress]:h-1.5 [&::-moz-range-progress]:rounded-full [&::-moz-range-progress]:bg-[#47759c]
        [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_1px_3px_#00000040]
        focus-visible:[&::-moz-range-thumb]:shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--select)] ${className}`}
    />
  );
}

export function FrostBadge({ className = "", children, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={`inline-flex h-6 shrink-0 items-center rounded-full bg-[#ddebf7] px-2.5 text-xs font-medium text-[#2c5373] dark:bg-[#26394a] dark:text-[#cfe5f9] ${className}`}
    >
      {children}
    </span>
  );
}

/** A short hint on hover, keyboard focus or a tap. Escape or a tap elsewhere hides it. The trigger gets aria-describedby. */
export function FrostTooltip({ label, children }: { label: string; children: ReactElement<{ "aria-describedby"?: string }> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const wrap = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const touch = useRef(false);

  // Keep the hint inside the nearest box that clips (or the window), 8 px from its edges.
  useLayoutEffect(() => {
    const el = tip.current;
    if (!open || !el) return;
    const before = el.style.marginLeft;
    el.style.marginLeft = "0px";
    let clip: Element | null = el.parentElement;
    while (clip && getComputedStyle(clip).overflowX === "visible") clip = clip.parentElement;
    const box = clip?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth };
    const r = el.getBoundingClientRect();
    const left = Math.max(box.left, 0) + 8,
      right = Math.min(box.right, window.innerWidth) - 8;
    el.style.marginLeft = before;
    setShift(r.left < left ? left - r.left : r.right > right ? right - r.right : 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !wrap.current?.contains(event.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <span
      ref={wrap}
      className="relative inline-flex"
      onPointerDown={(event) => (touch.current = event.pointerType !== "mouse")}
      onPointerEnter={(event) => event.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setOpen(false)}
      onClick={() => touch.current && setOpen((was) => !was)}
      onFocus={(event) => event.target.matches(":focus-visible") && setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span
        ref={tip}
        role="tooltip"
        id={id}
        style={{ marginLeft: shift }}
        className={`pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 w-max max-w-56 -translate-x-1/2 overflow-hidden rounded-[10px] bg-[#233342] px-2.5 py-1.5 text-xs leading-4 text-white shadow-[0_4px_12px_#0003] motion-safe:transition-[opacity,translate] ${open ? "translate-y-0 opacity-100" : "translate-y-0.5 opacity-0"}`}
      >
        <FrostEdge className="h-7 w-10 brightness-[1.67] saturate-50 dark:brightness-100 dark:saturate-100" />
        <span className="relative">{label}</span>
      </span>
    </span>
  );
}
