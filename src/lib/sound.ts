/*
 * Sound effects, generated in the browser with the Web Audio API.
 * No audio files are used. Each sound models a wooden piece on a wooden board:
 * a short click of noise, a few damped "wood" resonances, and a little room reverb.
 */

export type SoundName =
  "move" | "capture" | "castle" | "check" | "checkmate" | "promote" | "notify";

const MUTE_KEY = "brillhant-review:muted";
/** The name used before the tool was renamed: the setting is still read from there. */
const OLD_MUTE_KEY = "brilhant-review:muted";

let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = (localStorage.getItem(MUTE_KEY) ?? localStorage.getItem(OLD_MUTE_KEY)) === "1";
} catch {
  /* storage can be blocked */
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function context(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Output chain shared by all sounds: soft low-pass, dry path and a short room reverb. */
interface Bus {
  input: GainNode;
}
let bus: Bus | null = null;

function makeBus(c: AudioContext): Bus {
  const input = c.createGain();
  input.gain.value = 0.9;
  const lowpass = c.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 5200;
  input.connect(lowpass);
  lowpass.connect(c.destination);

  // Room: a 0.35 s burst of decaying noise used as an impulse response.
  const length = Math.floor(c.sampleRate * 0.35);
  const ir = c.createBuffer(2, length, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  const room = c.createConvolver();
  room.buffer = ir;
  const wet = c.createGain();
  wet.gain.value = 0.16;
  lowpass.connect(room);
  room.connect(wet);
  wet.connect(c.destination);
  return { input };
}

/** Real wood is not perfectly repeatable, so every hit varies a little. */
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/**
 * One wooden "knock". `freq` is the main body resonance, `gain` the loudness and `decay` how
 * long the wood rings. The extra partials (2.76x and 5.4x, like a struck wooden bar) are
 * damped faster than the body, which is what makes the sound dry and woody.
 */
function wood(
  c: AudioContext,
  out: AudioNode,
  t: number,
  freq: number,
  gain: number,
  decay: number,
) {
  const f = freq * vary(0.04);
  const partials: [number, number, number][] = [
    [1, 1, 1],
    [2.76, 0.45, 0.55],
    [5.4, 0.22, 0.3],
  ];
  for (const [ratio, level, life] of partials) {
    const osc = c.createOscillator();
    const g = c.createGain();
    const d = decay * life;
    osc.type = "sine";
    osc.frequency.setValueAtTime(f * ratio * 1.015, t);
    osc.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.02);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain * level, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + d + 0.02);
  }
  click(c, out, t, gain * 0.55, f * 9);
}

/** The very short "tick" of the contact: a few milliseconds of band-passed noise. */
function click(
  c: AudioContext,
  out: AudioNode,
  t: number,
  gain: number,
  freq: number,
  length = 0.012,
) {
  const frames = Math.max(1, Math.floor(c.sampleRate * length));
  const buffer = c.createBuffer(1, frames, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 2);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = Math.min(freq, 7000);
  filter.Q.value = 1.2;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(out);
  src.start(t);
}

/** A soft scrape, like a piece sliding against the board before it lands. */
function scrape(c: AudioContext, out: AudioNode, t: number, gain: number) {
  click(c, out, t, gain, 1500, 0.05);
}

export function playSound(name: SoundName): void {
  if (muted) return;
  const c = context();
  if (!c) return;
  try {
    bus ??= makeBus(c);
    const out = bus.input;
    const t = c.currentTime + 0.005;
    switch (name) {
      case "move":
        wood(c, out, t, 210, 0.55, 0.09);
        break;
      case "capture":
        scrape(c, out, t, 0.12);
        wood(c, out, t + 0.012, 165, 0.8, 0.13);
        wood(c, out, t + 0.03, 245, 0.45, 0.07);
        break;
      case "castle":
        wood(c, out, t, 230, 0.5, 0.09);
        wood(c, out, t + 0.13, 185, 0.6, 0.11);
        break;
      case "promote":
        wood(c, out, t, 210, 0.5, 0.09);
        wood(c, out, t + 0.12, 440, 0.4, 0.16);
        wood(c, out, t + 0.22, 660, 0.4, 0.22);
        break;
      case "check":
        wood(c, out, t, 210, 0.55, 0.09);
        wood(c, out, t + 0.11, 620, 0.6, 0.2);
        break;
      case "checkmate":
        wood(c, out, t, 150, 0.9, 0.16);
        wood(c, out, t + 0.22, 330, 0.55, 0.3);
        wood(c, out, t + 0.4, 262, 0.55, 0.3);
        wood(c, out, t + 0.58, 196, 0.8, 0.55);
        break;
      case "notify":
        wood(c, out, t, 700, 0.3, 0.14);
        wood(c, out, t + 0.1, 930, 0.3, 0.2);
        break;
    }
  } catch {
    /* sound is optional */
  }
}

/** Picks the sound that fits a move written in SAN. */
export function soundForSan(san: string): SoundName {
  if (san.endsWith("#")) return "checkmate";
  if (san.includes("=")) return "promote";
  if (san.endsWith("+")) return "check";
  if (san.startsWith("O-O")) return "castle";
  if (san.includes("x")) return "capture";
  return "move";
}
