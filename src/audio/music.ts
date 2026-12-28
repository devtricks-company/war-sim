import type { Out } from "./effects";

/**
 * Music that follows the war. It is not a recording: the computer plays it bar by bar from a few chords, and
 * adds or takes away instruments with what happens. Planning is quiet, a raid on the way brings in the
 * pulse, and a fight brings in the drums.
 */
export type Mood = "quiet" | "calm" | "tension" | "combat" | "won" | "lost";
export const MOODS: readonly Mood[] = ["quiet", "calm", "tension", "combat", "won", "lost"];
type Layer = "pad" | "bass" | "pulse" | "strings" | "drums" | "ticks" | "bells" | "horn";
/** How loud each instrument is in each mood. */
export const MIX: Record<Mood, Record<Layer, number>> = {
  quiet:   { pad: 1.5, bass: 0.0, pulse: 0.0, strings: 0.0, drums: 0.0, ticks: 0.0, bells: 1.1, horn: 0.0 },
  calm:    { pad: 1.2, bass: 0.5, pulse: 0.3, strings: 0.0, drums: 0.0, ticks: 0.2, bells: 0.9, horn: 0.3 },
  tension: { pad: 0.8, bass: 0.9, pulse: 0.9, strings: 0.35, drums: 0.45, ticks: 0.6, bells: 0.0, horn: 0.0 },
  combat:  { pad: 0.6, bass: 1.0, pulse: 0.9, strings: 1.0, drums: 1.0, ticks: 0.9, bells: 0.0, horn: 0.8 },
  won:     { pad: 1.0, bass: 0.8, pulse: 0.2, strings: 0.3, drums: 0.4, ticks: 0.0, bells: 0.7, horn: 1.0 },
  lost:    { pad: 0.9, bass: 0.6, pulse: 0.0, strings: 0.0, drums: 0.0, ticks: 0.0, bells: 0.5, horn: 0.5 },
};
export const BPM: Record<Mood, number> = { quiet: 66, calm: 72, tension: 88, combat: 100, won: 84, lost: 60 };
/** Four chords, two bars each, as steps above D: minor for the war, major when it is won. */
const MINOR = [[0, 3, 7, 12], [-4, 0, 3, 8], [-7, 0, 5, 8], [-5, -1, 2, 7]] as const, MAJOR = [[0, 4, 7, 12], [-5, 2, 7, 11], [-3, 0, 4, 9], [-7, 0, 5, 9]] as const;
const CHORDS: Record<Mood, readonly (readonly number[])[]> = { quiet: MINOR, calm: MINOR, tension: MINOR, combat: MINOR, won: MAJOR, lost: MINOR };
const DRUM: Record<Mood, readonly number[]> = {
  quiet: [], calm: [], lost: [],
  tension: [1, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0.4, 0, 0, 0, 0],
  combat: [1, 0, 0, 0.5, 0, 0, 0.75, 0, 1, 0, 0.45, 0, 0.8, 0, 0.5, 0.6],
  won: [1, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0.5, 0, 0.5, 0],
};
const HORN = [[0, 12, 6], [6, 15, 2], [8, 14, 6], [16, 12, 6], [22, 10, 2], [24, 7, 8]] as const, BELL = [0, 7, 12, 15, 19, 14, 10, 7];
/** Notes: D3 is 0. */
export const hz = (step: number): number => 146.83 * 2 ** (step / 12);

export class Music {
  private layers = {} as Record<Layer, GainNode>;
  private mood: Mood = "quiet";
  private next = 0;
  private step = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private wet: ConvolverNode;
  constructor(private o: Out) {
    const { ctx } = o, n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let s = 77 + c; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = ((s / 2147483647) * 2 - 1) * (1 - i / n) ** 3.2; } }
    this.wet = ctx.createConvolver(); this.wet.buffer = ir;
    const room = ctx.createGain(); room.gain.value = 0.5; this.wet.connect(room).connect(o.to);
    for (const l of ["pad", "bass", "pulse", "strings", "drums", "ticks", "bells", "horn"] as const) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(o.to);
      const send = ctx.createGain(); send.gain.value = l === "bass" || l === "ticks" ? 0.08 : l === "bells" || l === "horn" ? 0.7 : 0.35;
      g.connect(send).connect(this.wet);
      this.layers[l] = g;
    }
  }
  start(): void { if (this.timer) return; this.next = this.o.ctx.currentTime + 0.1; this.step = 0; this.timer = setInterval(() => this.ahead(), 60); this.set(this.mood); }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; for (const g of Object.values(this.layers)) g.gain.setTargetAtTime(0, this.o.ctx.currentTime, 0.4); }
  set(m: Mood): void {
    this.mood = m;
    // Instruments join quickly when it gets serious and leave slowly.
    for (const [l, v] of Object.entries(MIX[m]) as [Layer, number][]) this.layers[l].gain.setTargetAtTime(this.timer ? v : 0, this.o.ctx.currentTime, m === "combat" || m === "tension" ? 0.7 : 2.2);
  }
  /** Writes down the notes of the next fraction of a second. A step is a sixteenth note. */
  private ahead(): void {
    const { ctx } = this.o;
    if (this.next < ctx.currentTime - 0.5) this.next = ctx.currentTime + 0.05; // the page slept
    while (this.next < ctx.currentTime + 0.25) { this.play(this.step, this.next, 15 / BPM[this.mood]); this.next += 15 / BPM[this.mood]; this.step = (this.step + 1) % 512; }
  }
  private play(n: number, t: number, s: number): void {
    const m = this.mood, x = MIX[m], bar = Math.floor(n / 16), in16 = n % 16, chord = CHORDS[m][Math.floor(bar / 2) % 4]!, root = chord[0]!;
    if (n % 32 === 0 && x.pad) for (const k of chord) for (const d of [-7, 6]) this.tone("pad", "sawtooth", hz(k), t, s * 34, 0.028, { attack: s * 7, release: s * 8, cut: m === "combat" ? 1300 : 1000, detune: d });
    if (x.bass && (m === "combat" ? in16 % 8 === 0 || in16 === 6 : in16 === 0)) this.tone("bass", "sawtooth", hz(root - 12), t, s * (m === "combat" ? 3 : 12), 0.13, { attack: 0.01, release: s * 2, cut: 620 });
    if (x.pulse && in16 % 2 === 0) this.tone("pulse", "sawtooth", hz(root + (in16 % 8 === 6 ? 7 : 0)), t, s * 0.9, 0.075, { attack: 0.006, release: 0.09, cut: 520 + 620 * (0.5 + 0.5 * Math.sin(n / 21)) });
    if (x.strings) { const k = chord[[0, 2, 1, 2, 3, 2, 1, 2][in16 % 8]!]!; if (m === "combat" || in16 % 2 === 0) this.tone("strings", "sawtooth", hz(k + 12), t, s * 0.55, in16 % 4 === 0 ? 0.05 : 0.032, { attack: 0.012, release: 0.07, cut: 2300 }); }
    const d = DRUM[m][in16];
    if (d) this.drum(t, d, in16 % 8 === 0 ? 58 : 82);
    if (x.ticks && in16 % 2 === (m === "combat" ? in16 % 2 : 0)) this.tick(t, in16 % 4 === 0 ? 0.05 : 0.025);
    if (x.bells && n % 6 === 0 && ((n * 7919) % 13) < 5) this.bell(t, hz(BELL[(n * 31) % BELL.length]! + 12 + (m === "won" && [15, 10].includes(BELL[(n * 31) % BELL.length]!) ? 1 : 0)));
    if (x.horn && bar % 8 >= (m === "combat" || m === "won" ? 4 : 6)) for (const [at, k, len] of HORN) if (n % 32 === at) this.tone("horn", "sawtooth", hz(k + (m === "won" && k === 15 ? 1 : 0)), t, s * len, 0.07, { attack: 0.06, release: s * 2, cut: 1100, vibrato: true });
  }
  private tone(l: Layer, type: OscillatorType, f: number, t: number, len: number, v: number, a: { attack: number; release: number; cut: number; detune?: number; vibrato?: boolean }): void {
    const { ctx } = this.o, osc = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + Math.max(len, a.attack + 0.02);
    osc.type = type; osc.frequency.value = f; osc.detune.value = a.detune ?? 0;
    lp.type = "lowpass"; lp.frequency.value = a.cut; lp.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a.attack); g.gain.setValueAtTime(v, end); g.gain.linearRampToValueAtTime(0.0001, end + a.release);
    if (a.vibrato) { const l2 = ctx.createOscillator(), d = ctx.createGain(); l2.frequency.value = 4.6; d.gain.value = 6; l2.connect(d).connect(osc.detune); l2.start(t); l2.stop(end + a.release); }
    osc.connect(lp).connect(g).connect(this.layers[l]); osc.start(t); osc.stop(end + a.release + 0.02);
  }
  private bell(t: number, f: number): void {
    const { ctx } = this.o;
    for (const [k, v, len] of [[1, 0.06, 2.6], [2.76, 0.018, 1.2], [5.4, 0.007, 0.6]] as const) { const osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.value = f * k; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); osc.connect(g).connect(this.layers.bells); osc.start(t); osc.stop(t + len + 0.02); }
  }
  private drum(t: number, v: number, f: number): void {
    const { ctx, noise } = this.o, osc = ctx.createOscillator(), g = ctx.createGain(), src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), h = ctx.createGain();
    osc.frequency.setValueAtTime(f * 2.1, t); osc.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    g.gain.setValueAtTime(0.45 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(g).connect(this.layers.drums); osc.start(t); osc.stop(t + 0.62);
    src.buffer = noise; bp.type = "bandpass"; bp.frequency.value = 380; h.gain.setValueAtTime(0.34 * v, t); h.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(bp).connect(h).connect(this.layers.drums); src.start(t, 0.3); src.stop(t + 0.14);
  }
  private tick(t: number, v: number): void {
    const { ctx, noise } = this.o, src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; hp.type = "highpass"; hp.frequency.value = 7000; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(hp).connect(g).connect(this.layers.ticks); src.start(t, (t * 13) % 1.8); src.stop(t + 0.06);
  }
}
