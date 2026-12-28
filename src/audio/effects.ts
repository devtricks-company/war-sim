/**
 * Sound effects, made by the computer from noise and tones: no recordings. Far sounds come later (sound needs
 * about three seconds for a kilometre), softer and duller, as they do in reality.
 */
export interface Out { ctx: AudioContext; to: AudioNode; noise: AudioBuffer; brown: AudioBuffer }
export type EffectKind = "blast" | "airblast" | "launch" | "gun" | "laser" | "jet" | "missile" | "drone" | "siren" | "splash" | "prop";
export interface Effect { kind: EffectKind; /** Strength: metres across of the blast. */ size: number; /** Metres away. */ away: number; /** -1 left to 1 right. */ pan: number }

export const SOUND_MS = 343;
/** How long after it happens a sound is heard, seconds: never more than this, or it would seem to belong to nothing. */
export const heardAfter = (awayM: number): number => Math.min(3.2, awayM / SOUND_MS);
/** How loud (0 to 1) and how dull (highest tone left, Hz) something is from that far. */
export function fromAfar(size: number, awayM: number): { gain: number; tone: number } {
  const d = Math.max(20, awayM);
  return { gain: Math.min(1, (size / 14) * (300 / (d + 160)) ** 0.8), tone: 220 + 13_000 * Math.exp(-d / 1500) };
}

/** Two seconds of hiss, and of a deep rumble. */
export function noises(ctx: BaseAudioContext): { noise: AudioBuffer; brown: AudioBuffer } {
  const n = ctx.sampleRate * 2, noise = ctx.createBuffer(1, n, ctx.sampleRate), brown = ctx.createBuffer(1, n, ctx.sampleRate), a = noise.getChannelData(0), b = brown.getChannelData(0);
  let s = 12345, low = 0;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; const w = (s / 2147483647) * 2 - 1; a[i] = w; low = (low + 0.02 * w) / 1.02; b[i] = low * 3.5; }
  // The end runs into the start, so that it can go round and round without a click.
  const k = 2000;
  for (const d of [a, b]) for (let i = 0; i < k; i++) d[n - k + i] = d[n - k + i]! * (1 - i / k) + d[i]! * (i / k);
  return { noise, brown };
}

type Curve = readonly (readonly [at: number, value: number])[];
const follow = (p: AudioParam, t0: number, c: Curve) => { p.setValueAtTime(Math.max(1e-4, c[0]![1]), t0 + c[0]![0]); for (const [at, v] of c.slice(1)) p.exponentialRampToValueAtTime(Math.max(1e-4, v), t0 + at); };

/** Small things that are loud for their size: how big they sound at least. */
const LOUD: Partial<Record<EffectKind, number>> = { gun: 8, laser: 12, missile: 4, drone: 9, prop: 24 };

export function playEffect(o: Out, e: Effect): void {
  const { ctx } = o, { gain, tone } = fromAfar(Math.max(e.size, LOUD[e.kind] ?? 0), e.away), t = ctx.currentTime + 0.01 + (e.kind === "siren" ? 0 : heardAfter(e.away));
  if (gain < 0.004) return;
  const pan = ctx.createStereoPanner(), far = ctx.createBiquadFilter(), all = ctx.createGain();
  pan.pan.value = e.pan; far.type = "lowpass"; far.frequency.value = tone; all.gain.value = gain;
  all.connect(far).connect(pan).connect(o.to);
  let end = t;
  const hiss = (buffer: AudioBuffer, type: BiquadFilterType, freq: Curve, loud: Curve, q = 0.7, rate = 1): GainNode => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), last = loud[loud.length - 1]![0];
    src.buffer = buffer; src.loop = true; src.playbackRate.value = rate; f.type = type; f.Q.value = q;
    follow(f.frequency, t, freq); follow(g.gain, t, loud);
    src.connect(f).connect(g).connect(all);
    src.start(t, Math.random() * 1.5); src.stop(t + last + 0.05); end = Math.max(end, t + last);
    return g;
  };
  const note = (type: OscillatorType, freq: Curve, loud: Curve, to: AudioNode = all): OscillatorNode => {
    const osc = ctx.createOscillator(), g = ctx.createGain(), last = loud[loud.length - 1]![0];
    osc.type = type; follow(osc.frequency, t, freq); follow(g.gain, t, loud);
    osc.connect(g).connect(to); osc.start(t); osc.stop(t + last + 0.05); end = Math.max(end, t + last);
    return osc;
  };
  /** Shakes the loudness of something, `hz` times a second. */
  const shake = (g: GainNode, hz: number, depth: number, type: OscillatorType, s: number) => { const l = ctx.createOscillator(), d = ctx.createGain(); l.type = type; l.frequency.value = hz; d.gain.value = depth; l.connect(d).connect(g.gain); l.start(t); l.stop(t + s); };
  const big = Math.min(1.6, 0.6 + e.size / 24);

  switch (e.kind) {
    case "blast":
      hiss(o.noise, "highpass", [[0, 1800], [0.2, 600]], [[0, 0.7], [0.16, 0.001]]);
      hiss(o.brown, "lowpass", [[0, 2600], [0.5 * big, 420], [2.2 * big, 90]], [[0, 0.001], [0.015, 1.5], [0.5 * big, 0.7], [2.4 * big, 0.001]]);
      note("sine", [[0, 92], [0.25, 46], [1.1 * big, 27]], [[0, 0.001], [0.02, 1.1], [1.2 * big, 0.001]]);
      hiss(o.brown, "lowpass", [[0, 240], [5.5 * big, 70]], [[0, 0.001], [0.5, 0.5], [2.2, 0.28], [5.5 * big, 0.001]]);
      for (let i = 0; i < 5; i++) { const at = 0.5 + Math.random() * 1.8; hiss(o.noise, "bandpass", [[0, 900 + Math.random() * 2200], [at + 0.12, 700]], [[0, 0.0001], [at, 0.0001], [at + 0.01, 0.1], [at + 0.12, 0.001]], 3); }
      break;
    case "airblast":
      hiss(o.noise, "bandpass", [[0, 2400], [0.3, 500]], [[0, 0.9], [0.25, 0.001]]);
      hiss(o.brown, "lowpass", [[0, 1400], [1.6, 110]], [[0, 0.001], [0.01, 1.4], [1.8, 0.001]]);
      note("sine", [[0, 110], [0.6, 38]], [[0, 0.6], [0.7, 0.001]]);
      break;
    case "splash":
      hiss(o.brown, "lowpass", [[0, 700], [0.8, 120]], [[0, 0.001], [0.02, 1.2], [1, 0.001]]);
      hiss(o.noise, "bandpass", [[0, 700], [0.7, 2600], [3.2, 1500]], [[0, 0.001], [0.5, 0.32], [1.4, 0.2], [3.4, 0.001]]);
      break;
    case "launch": {
      const g = hiss(o.noise, "bandpass", [[0, 500], [0.25, 1700], [2.8, 480]], [[0, 0.001], [0.06, 0.9], [0.9, 0.6], [3.6, 0.001]], 0.5);
      shake(g, 31, 0.22, "sawtooth", 3.6);
      hiss(o.brown, "lowpass", [[0, 900], [3.5, 110]], [[0, 0.001], [0.04, 1.3], [1.2, 0.8], [4, 0.001]]);
      note("sine", [[0, 74], [0.4, 40]], [[0, 0.8], [0.5, 0.001]]);
      break;
    }
    case "gun": {
      const g = hiss(o.noise, "bandpass", [[0, 900], [1.3, 760]], [[0, 0.5], [1.25, 0.5], [1.4, 0.001]], 0.9);
      shake(g, 74, 0.5, "square", 1.4);
      note("sawtooth", [[0, 74], [1.3, 72]], [[0, 0.3], [1.25, 0.3], [1.4, 0.001]]);
      break;
    }
    case "laser":
      note("sawtooth", [[0, 118], [1.6, 122]], [[0, 0.001], [0.1, 0.12], [1.5, 0.12], [1.7, 0.001]]);
      note("sine", [[0, 1900], [1.6, 2300]], [[0, 0.001], [0.1, 0.05], [1.5, 0.05], [1.7, 0.001]]);
      break;
    case "jet":
      hiss(o.noise, "bandpass", [[0, 420], [2.4, 1500], [6.5, 260]], [[0, 0.001], [2.2, 0.7], [3.4, 0.5], [7, 0.001]], 0.5);
      hiss(o.brown, "lowpass", [[0, 200], [2.6, 700], [7, 90]], [[0, 0.001], [2.4, 1.3], [7.4, 0.001]]);
      break;
    case "missile":
      hiss(o.noise, "bandpass", [[0, 1500], [3.4, 2100], [4.4, 700]], [[0, 0.001], [3.2, 0.6], [4.6, 0.001]], 1.4);
      note("sawtooth", [[0, 210], [3.3, 230], [4.3, 150]], [[0, 0.001], [3.2, 0.1], [4.6, 0.001]]);
      break;
    case "drone":
    case "prop": {
      // A small petrol engine with a propeller: like a moped in the sky.
      const f = e.kind === "drone" ? 104 : 72, lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 1500; lp.connect(all);
      for (const [k, v] of [[1, 0.3], [2.01, 0.2], [3.02, 0.12], [0.5, 0.18]] as const) note("sawtooth", [[0, f * k], [6, f * k * 1.05], [8, f * k * 0.86]], [[0, 0.001], [4.5, v], [6.4, v], [9, 0.001]], lp);
      shake(hiss(o.noise, "bandpass", [[0, 700], [9, 600]], [[0, 0.001], [5, 0.12], [9, 0.001]], 1), 26, 0.06, "sine", 9);
      break;
    }
    case "siren": {
      // An air raid siren winds up, holds and winds down, twice.
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 1700; lp.connect(all);
      for (const [k, v] of [[1, 0.2], [1.19, 0.13], [2.005, 0.05]] as const) note("sawtooth", [[0, 160 * k], [3, 470 * k], [5, 480 * k], [7.4, 250 * k], [10, 475 * k], [12, 480 * k], [16, 130 * k]], [[0, 0.001], [1.2, v], [12, v], [16, 0.001]], lp);
      break;
    }
  }
  setTimeout(() => all.disconnect(), (end - ctx.currentTime + 1) * 1000);
}

/** The place itself: wind over land, or waves. Returns how to stop it. */
export function ambience(o: Out, sea: boolean): () => void {
  const { ctx } = o, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  src.buffer = sea ? o.noise : o.brown; src.loop = true;
  f.type = "bandpass"; f.frequency.value = sea ? 520 : 260; f.Q.value = 0.4;
  g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.linearRampToValueAtTime(sea ? 0.05 : 0.16, ctx.currentTime + 2);
  lfo.frequency.value = sea ? 0.13 : 0.07; depth.gain.value = sea ? 0.028 : 0.06;
  lfo.connect(depth).connect(g.gain);
  src.connect(f).connect(g).connect(o.to);
  src.start(); lfo.start();
  return () => { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); src.stop(ctx.currentTime + 1.6); lfo.stop(ctx.currentTime + 1.6); };
}

/** The alarm on the map: something is coming at one of your bases. */
export function alarm(o: Out): void {
  const { ctx } = o, lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 2400; lp.connect(o.to);
  for (let i = 0; i < 6; i++) {
    const t = ctx.currentTime + 0.02 + i * 0.27, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = "square"; osc.frequency.value = i % 2 ? 560 : 745;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.015); g.gain.setValueAtTime(0.13, t + 0.2); g.gain.linearRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(g).connect(lp); osc.start(t); osc.stop(t + 0.27);
  }
}
