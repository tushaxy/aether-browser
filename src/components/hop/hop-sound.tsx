import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

/**
 * Hop Sound: small sounds for money moments, made in code with the Web Audio
 * API. There are no audio files to host, nothing to license, and the whole
 * thing is a few kilobytes. Every sound is short, quiet and tied to one meaning,
 * so people learn them without thinking about it.
 *
 * Off by default. Wrap your app in <SoundProvider> and give people a switch.
 * Components call useHopSound(); without a provider it does nothing.
 */

export type SoundName =
  | "tick" // a keypad digit; pass the digit and each one has its own note
  | "tock" // delete, or a key that did nothing
  | "pin" // a passcode digit; one fixed note so the sound never gives the digit away
  | "detent" // one notch while scrubbing; pass 0–1 and higher values sound higher
  | "ratchet" // one click while sliding to pay; pass progress 0–1
  | "latch" // the slider locks at the end
  | "pop" // choosing a tab or chip; pass its index
  | "snap" // copied to clipboard
  | "drip" // a toast arrives
  | "slot" // a row drops into a new place
  | "reveal" // balance shown
  | "hide" // balance hidden
  | "tap" // an action starts
  | "success" // a small thing went right: code verified, saved
  | "wrong" // wrong code, over the limit, cancelled, invalid
  | "pending" // waiting on the bank
  | "failed" // money didn't move
  | "paid"; // the signature: a coin settles and rings

export interface SoundInfo {
  name: SoundName;
  /** What it means. */
  meaning: string;
  /** What it sounds like. */
  character: string;
}

/** The palette, in the order the docs show it. */
export const SOUNDS: SoundInfo[] = [
  { name: "paid", meaning: "Money arrived or left", character: "A coin spins down on a counter and rings. The Hop signature, kept for success only." },
  { name: "tick", meaning: "A digit typed on the keypad", character: "Glassy and short. Each digit has its own note, so typing ₹2,500 plays a tiny phrase." },
  { name: "tock", meaning: "Delete, or a key that can't do anything", character: "The same glass, a fifth lower and softer." },
  { name: "pin", meaning: "A passcode digit", character: "One muted note for every digit, so nobody nearby can hear your passcode." },
  { name: "wrong", meaning: "Wrong code, over the limit, approval cancelled", character: "Two soft falling notes, like a polite shake of the head. Never a buzzer." },
  { name: "detent", meaning: "A notch while scrubbing a chart", character: "A tiny dial click. Higher prices click higher, so you can hear the trend." },
  { name: "ratchet", meaning: "Sliding to pay", character: "Clicks that climb as the handle travels, like winding something up." },
  { name: "latch", meaning: "The slider reaches the end", character: "A small mechanical lock: the commitment moment." },
  { name: "pending", meaning: "Waiting on the bank", character: "One soft, held note. Calm, not alarming." },
  { name: "failed", meaning: "The payment didn't go through", character: "A low, muffled thud with no melody. Serious without panic." },
  { name: "success", meaning: "A small win: code verified, saved", character: "Two quick notes going up. Lighter than paid on purpose." },
  { name: "reveal", meaning: "Balance shown", character: "A short paper slide upwards, like pulling a note from a wallet." },
  { name: "hide", meaning: "Balance hidden", character: "The same slide, going back in." },
  { name: "pop", meaning: "A tab or chip chosen", character: "A soft bubble. Tabs further right pop slightly higher." },
  { name: "slot", meaning: "A row drops into a new place", character: "A light wooden knock, like a tile settling." },
  { name: "snap", meaning: "Copied", character: "Two tiny clicks, like a clasp closing." },
  { name: "drip", meaning: "A notification arrives", character: "A single falling drop." },
  { name: "tap", meaning: "An action starts", character: "Barely there. Confirms the press without stealing focus." },
];

// ---------- the engine ----------

type Ctx = { ctx: BaseAudioContext; out: GainNode; noise: AudioBuffer };
let engine: (Ctx & { ctx: AudioContext }) | null = null;

/** Wires a context the same way for live playback and for exporting files. */
function makeEngine<C extends BaseAudioContext>(ctx: C): Ctx & { ctx: C } {
  const out = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  out.connect(comp).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return { ctx, out, noise };
}

function getEngine() {
  if (typeof window === "undefined") return null;
  if (engine) {
    if (engine.ctx.state === "suspended") engine.ctx.resume().catch(() => {});
    return engine;
  }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  engine = makeEngine(new AC());
  return engine;
}

interface ToneOpts {
  type?: OscillatorType;
  at?: number;
  attack?: number;
  decay: number;
  peak: number;
  to?: number;
}

function tone(e: Ctx, freq: number, o: ToneOpts) {
  const t = e.ctx.currentTime + (o.at ?? 0);
  const osc = e.ctx.createOscillator();
  const g = e.ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.attack ?? 0.002) + o.decay);
  const a = o.attack ?? 0.002;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay);
  osc.connect(g).connect(e.out);
  osc.start(t);
  osc.stop(t + a + o.decay + 0.05);
}

interface NoiseOpts {
  at?: number;
  dur: number;
  peak: number;
  type?: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
}

function noise(e: Ctx, o: NoiseOpts) {
  const t = e.ctx.currentTime + (o.at ?? 0);
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  const f = e.ctx.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.frequency.setValueAtTime(o.freq, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  f.Q.value = o.q ?? 1;
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.peak, t + Math.min(0.004, o.dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(e.out);
  src.start(t, Math.random() * 0.3);
  src.stop(t + o.dur + 0.02);
}

/** Metal has partials that don't line up neatly; these ratios read as "coin". */
function bell(e: Ctx, f: number, at: number, peak: number, length = 1.1) {
  tone(e, f, { at, decay: length, peak });
  tone(e, f * 2.76, { at, decay: length * 0.45, peak: peak * 0.35 });
  tone(e, f * 5.4, { at, decay: length * 0.2, peak: peak * 0.15 });
}

// D major pentatonic over two octaves: any typed amount sounds pleasant.
const PENTA = [587.3, 659.3, 740, 880, 987.8, 1174.7, 1318.5, 1480, 1760, 1975.5, 1046.5];

const lastPlayed: Partial<Record<SoundName, number>> = {};
const MIN_GAP: Partial<Record<SoundName, number>> = { detent: 0.03, ratchet: 0.035, slot: 0.06 };

function render(e: Ctx, name: SoundName, arg: number | undefined, tune: number, throttle = true) {
  const now = e.ctx.currentTime;
  const gap = MIN_GAP[name];
  if (throttle && gap && now - (lastPlayed[name] ?? -1) < gap) return;
  if (throttle) lastPlayed[name] = now;
  const k = Math.pow(2, tune / 12);
  const v = Math.min(1, Math.max(0, arg ?? 0.5));

  switch (name) {
    case "tick": {
      const f = PENTA[Math.max(0, Math.min(10, Math.round(arg ?? 4)))] * k;
      tone(e, f, { decay: 0.07, peak: 0.16 });
      tone(e, f * 2, { type: "triangle", decay: 0.03, peak: 0.04 });
      noise(e, { dur: 0.012, peak: 0.05, type: "highpass", freq: 5000 });
      break;
    }
    case "tock":
      tone(e, 392 * k, { type: "triangle", decay: 0.06, peak: 0.12, to: 330 * k });
      noise(e, { dur: 0.01, peak: 0.04, type: "lowpass", freq: 2200 });
      break;
    case "pin":
      tone(e, 740 * k, { decay: 0.05, peak: 0.1 });
      noise(e, { dur: 0.012, peak: 0.04, type: "highpass", freq: 4000 });
      break;
    case "detent":
      noise(e, { dur: 0.006, peak: 0.12, freq: (1800 + 3200 * v) * k, q: 6 });
      tone(e, (900 + 900 * v) * k, { decay: 0.018, peak: 0.05 });
      break;
    case "ratchet":
      noise(e, { dur: 0.008, peak: 0.11, freq: (1200 + 2400 * v) * k, q: 5 });
      tone(e, (400 + 500 * v) * k, { type: "triangle", decay: 0.02, peak: 0.06 });
      break;
    case "latch":
      noise(e, { dur: 0.012, peak: 0.12, type: "highpass", freq: 3000 });
      tone(e, 220 * k, { type: "triangle", decay: 0.08, peak: 0.14 });
      tone(e, 880 * k, { at: 0.035, decay: 0.05, peak: 0.08 });
      noise(e, { at: 0.035, dur: 0.01, peak: 0.08, type: "highpass", freq: 4000 });
      break;
    case "pop": {
      const f = (520 + (arg ?? 0) * 90) * k;
      tone(e, f, { decay: 0.07, peak: 0.13, to: f * 0.62 });
      break;
    }
    case "snap":
      noise(e, { dur: 0.008, peak: 0.14, type: "highpass", freq: 3500 });
      noise(e, { at: 0.03, dur: 0.008, peak: 0.16, type: "highpass", freq: 4500 });
      tone(e, 1760 * k, { at: 0.03, decay: 0.035, peak: 0.07 });
      break;
    case "drip":
      tone(e, 1400 * k, { decay: 0.1, peak: 0.11, to: 520 * k });
      break;
    case "slot":
      tone(e, 262 * k, { type: "triangle", decay: 0.05, peak: 0.12 });
      noise(e, { dur: 0.02, peak: 0.06, freq: 1100, q: 3 });
      break;
    case "reveal":
      noise(e, { dur: 0.16, peak: 0.16, freq: 700, to: 4200, q: 1.4 });
      tone(e, 1318.5 * k, { at: 0.1, decay: 0.12, peak: 0.06 });
      break;
    case "hide":
      noise(e, { dur: 0.14, peak: 0.14, freq: 4200, to: 700, q: 1.4 });
      break;
    case "tap":
      tone(e, 520 * k, { decay: 0.03, peak: 0.07 });
      break;
    case "success":
      tone(e, 784 * k, { decay: 0.09, peak: 0.12 });
      tone(e, 1174.7 * k, { at: 0.075, decay: 0.16, peak: 0.12 });
      tone(e, 2349 * k, { at: 0.075, type: "triangle", decay: 0.06, peak: 0.02 });
      break;
    case "wrong":
      tone(e, 415.3 * k, { type: "triangle", decay: 0.08, peak: 0.12 });
      tone(e, 349.2 * k, { type: "triangle", at: 0.1, decay: 0.14, peak: 0.12 });
      break;
    case "pending":
      tone(e, 523.3 * k, { attack: 0.08, decay: 0.7, peak: 0.06 });
      tone(e, 784 * k, { attack: 0.08, decay: 0.5, peak: 0.02 });
      break;
    case "failed":
      tone(e, 150 * k, { decay: 0.22, peak: 0.15, to: 80 * k });
      noise(e, { dur: 0.06, peak: 0.06, type: "lowpass", freq: 600 });
      break;
    case "paid": {
      // A coin spinning down: clicks come faster and quieter as it settles...
      let t = 0;
      let gapMs = 0.085;
      for (let i = 0; i < 9; i++) {
        const p = 0.07 * (1 - i / 12);
        tone(e, 3100 * k, { at: t, decay: 0.025, peak: p * 0.6 });
        noise(e, { at: t, dur: 0.01, peak: p, freq: 6000, q: 4 });
        t += gapMs;
        gapMs *= 0.8;
      }
      // ...then it rings: a rising third, the Hop sign-off.
      bell(e, 1046.5 * k, t + 0.04, 0.2, 1.1);
      bell(e, 1318.5 * k, t + 0.13, 0.17, 1.3);
      break;
    }
  }
}

const HAPTICS: Partial<Record<SoundName, number | number[]>> = {
  tick: 4,
  pin: 4,
  ratchet: 3,
  latch: 18,
  wrong: [24, 50, 24],
  failed: 60,
  success: [8, 40, 12],
  paid: [10, 30, 10, 30, 40],
};

// ---------- your own sounds ----------

const BUILT_IN = new Set<string>(SOUNDS.map((s) => s.name));
export const isBuiltInSound = (name: string): name is SoundName => BUILT_IN.has(name);

/**
 * What a sound name plays instead of its default:
 * - false mutes it
 * - another built-in name borrows that sound, e.g. { success: "paid" }
 * - a URL plays your own file, e.g. { paid: "/sounds/our-ding.mp3" }
 * Keys can also be new names, e.g. { "cha-ching": "/sounds/cha-ching.mp3" },
 * which you then play with play("cha-ching").
 */
export type SoundOverride = false | SoundName | (string & {});
export type SoundOverrides = Record<string, SoundOverride>;

const fileCache = new Map<string, Promise<AudioBuffer | null>>();

function loadFile(e: Ctx, url: string) {
  let p = fileCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => e.ctx.decodeAudioData(b))
      .catch(() => null);
    fileCache.set(url, p);
  }
  return p;
}

function playFile(e: Ctx, url: string) {
  loadFile(e, url).then((buf) => {
    if (!buf) return;
    const src = e.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(e.out);
    src.start();
  });
}

// ---------- exporting ----------

/** Length to render each sound for when exporting, in seconds. */
const EXPORT_LENGTH: Partial<Record<SoundName, number>> = { paid: 2.4, pending: 1.2 };

/** Renders one sound to a WAV file in the browser (or anywhere with OfflineAudioContext). */
export async function exportSound(name: SoundName, arg?: number, tune = 0): Promise<Blob> {
  const rate = 44100;
  const seconds = EXPORT_LENGTH[name] ?? 0.8;
  const OAC = (globalThis as unknown as { OfflineAudioContext: typeof OfflineAudioContext }).OfflineAudioContext;
  const e = makeEngine(new OAC(1, Math.ceil(rate * seconds), rate));
  e.out.gain.value = 0.9;
  render(e, name, arg, tune, false);
  const data = (await e.ctx.startRendering()).getChannelData(0);
  let end = 0;
  for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > 0.0015) end = i;
  return toWav(data.subarray(0, Math.min(data.length, end + Math.round(rate * 0.02))), rate);
}

function toWav(samples: Float32Array, rate: number) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([buf], { type: "audio/wav" });
}

// ---------- React ----------

/** Plays a sound by name: a built-in one, or a name you added through `sounds`. */
export type Play = (name: SoundName | (string & {}), arg?: number) => void;

interface SoundContextValue {
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  overrides: SoundOverrides;
  muted: boolean;
  /** Plays without looking at overrides. force ignores the on/off setting. */
  emit: (name: string, original: string, arg: number | undefined, force: boolean) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export interface SoundProviderProps {
  children: ReactNode;
  /** Start with sound on. Off is the polite default on the web. */
  defaultEnabled?: boolean;
  /** Control it yourself instead. */
  enabled?: boolean;
  onEnabledChange?: (on: boolean) => void;
  /** 0–1. The sounds are already quiet; 0.6 sits well under music. */
  volume?: number;
  /** Shift every built-in sound up or down in semitones to suit your brand. */
  tune?: number;
  /** Also buzz on phones that support it (Android). */
  haptics?: boolean;
  /** Remember the person's choice in localStorage under this key. */
  storageKey?: string;
  /** Mute, swap or add sounds. See SoundOverride. */
  sounds?: SoundOverrides;
  /** Called each time a sound plays, e.g. for analytics, tests or your own haptics. */
  onPlay?: (name: string, arg?: number) => void;
}

/** Turns Hop Sound on for everything inside it. */
export function SoundProvider({
  children,
  defaultEnabled = false,
  enabled: enabledProp,
  onEnabledChange,
  volume = 0.6,
  tune = 0,
  haptics = false,
  storageKey,
  sounds = {},
  onPlay,
}: SoundProviderProps) {
  const [own, setOwn] = useState(() => {
    if (!storageKey) return defaultEnabled;
    try {
      const v = localStorage.getItem(storageKey);
      return v === null ? defaultEnabled : v === "1";
    } catch {
      return defaultEnabled;
    }
  });
  const enabled = enabledProp ?? own;
  const settings = useRef({ volume, tune, haptics, enabled });
  settings.current = { volume, tune, haptics, enabled };
  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;

  const setEnabled = useCallback(
    (on: boolean) => {
      setOwn(on);
      onEnabledChange?.(on);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, on ? "1" : "0");
        } catch {
          /* storage can be blocked; the choice still holds for this visit */
        }
      }
      if (on) getEngine();
    },
    [onEnabledChange, storageKey],
  );

  const emit = useCallback<SoundContextValue["emit"]>((name, original, arg, force) => {
    const s = settings.current;
    if (!s.enabled && !force) return;
    onPlayRef.current?.(name, arg);
    const e = getEngine();
    if (!e) return;
    e.out.gain.value = s.volume * 0.9;
    if (isBuiltInSound(name)) render(e, name, arg, s.tune);
    else playFile(e, name);
    const h = HAPTICS[original as SoundName];
    if (s.haptics && !force && h && typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(h);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const value = useMemo(
    () => ({ enabled, setEnabled, overrides: sounds, muted: false, emit }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, setEnabled, emit, JSON.stringify(sounds)],
  );
  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export interface SoundScopeProps {
  children: ReactNode;
  /** Silence everything inside, e.g. a settings panel or a list that updates live. */
  muted?: boolean;
  /** Overrides for this part of the app only. They add to the provider's. */
  sounds?: SoundOverrides;
}

/** Changes sounds for one part of the app: mute it, or swap sounds just there. */
export function SoundScope({ children, muted = false, sounds = {} }: SoundScopeProps) {
  const parent = useContext(SoundContext);
  const value = useMemo(
    () => (parent ? { ...parent, muted: parent.muted || muted, overrides: { ...parent.overrides, ...sounds } } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parent, muted, JSON.stringify(sounds)],
  );
  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

/**
 * Returns play(name, arg). Does nothing without a provider, inside a muted
 * scope, or while sound is off. Pass { force: true } for previews that should
 * play even when sound is off.
 */
export function useHopSound(options?: { force?: boolean }): Play {
  const c = useContext(SoundContext);
  const force = options?.force ?? false;
  return useCallback<Play>(
    (name, arg) => {
      if (!c || c.muted) return;
      const o = c.overrides[name];
      if (o === false) return;
      const target = o === undefined ? name : o;
      if (o === undefined && !isBuiltInSound(name)) return;
      c.emit(target, name, arg, force);
    },
    [c, force],
  );
}

/** Read or change the sound setting, e.g. for a speaker toggle. */
export function useSoundSettings() {
  const c = useContext(SoundContext);
  return { enabled: c?.enabled ?? false, setEnabled: c?.setEnabled ?? (() => {}) };
}

/** Plays a built-in sound regardless of any provider, for quick previews. */
export function previewSound(name: SoundName, arg?: number, tune = 0) {
  const e = getEngine();
  if (!e) return;
  e.out.gain.value = 0.55;
  render(e, name, arg, tune, false);
}
