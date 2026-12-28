import { alarm, ambience, noises, playEffect, type Effect, type Out } from "./effects";
import { Music, type Mood } from "./music";
import { RADIO_LINES, type RadioCall } from "./radio-lines";
import { storedSettings, storeSettings, type SoundSettings } from "./settings";

/**
 * The one place where the game makes sound. Browsers allow sound only after the first click or key, so
 * everything asked for before that is dropped. Three volumes: sounds, radio and music (settings.ts).
 */
interface Desk { ctx: AudioContext; all: GainNode; sounds: Out; radio: GainNode; band: Music }

let desk: Desk | null = null;
let settings = storedSettings();
let mood: Mood = "quiet";
let voices: AudioBuffer | null = null, asked = false;
let place: { sea: boolean; stop: (() => void) | null } | null = null;
const listeners = new Set<() => void>();

/** What is said on the radio now, and what waits for it to end. */
let talkingUntil = 0;
const waiting: { call: RadioCall; take: number; at: number }[] = [];
let voice: AudioBufferSourceNode | null = null;
/** Longest time a call waits for its turn, seconds, and how many can wait. */
export const RADIO_RULES = { waitS: 4.5, most: 2, gapS: 0.5 } as const;

function open(): void {
  if (desk) { if (desk.ctx.state === "suspended" && settings.on) void desk.ctx.resume(); return; }
  try {
    const ctx = new AudioContext(), all = ctx.createGain(), squash = ctx.createDynamicsCompressor(), sfx = ctx.createGain(), radio = ctx.createGain(), music = ctx.createGain();
    squash.threshold.value = -14; squash.ratio.value = 6; squash.attack.value = 0.004; squash.release.value = 0.25;
    all.connect(squash).connect(ctx.destination);
    for (const b of [sfx, radio, music]) b.connect(all);
    const n = noises(ctx), out = (to: AudioNode): Out => ({ ctx, to, ...n });
    desk = { ctx, all, sounds: out(sfx), radio, band: new Music(out(music)) };
    buses = { sfx, radio, music };
    apply();
  } catch { /* no sound on this computer: the game goes on without */ }
}
let buses: { sfx: GainNode; radio: GainNode; music: GainNode } | null = null;

function apply(): void {
  if (!desk || !buses) return;
  const { ctx } = desk, t = ctx.currentTime;
  desk.all.gain.setTargetAtTime(settings.on ? 0.9 : 0, t, 0.05);
  buses.sfx.gain.setTargetAtTime(settings.sounds * 0.9, t, 0.05);
  buses.radio.gain.setTargetAtTime(settings.radio * 0.85, t, 0.05);
  buses.music.gain.setTargetAtTime(settings.music * 0.75, t, 0.05);
  // Off means off: nothing is worked out for sound that nobody hears.
  if (settings.on) void ctx.resume(); else setTimeout(() => { if (!settings.on) void ctx.suspend(); }, 300);
  if (settings.on && settings.music > 0) { desk.band.start(); desk.band.set(mood); } else desk.band.stop();
  scenery();
}
function scenery(): void {
  if (!place || !desk || !settings.on) return;
  place.stop ??= ambience(desk.sounds, place.sea);
}
const ready = (): Desk | null => (desk && settings.on && desk.ctx.state !== "closed" ? desk : null);

async function loadVoices(d: Desk): Promise<void> {
  if (voices || asked) return;
  asked = true;
  try { const r = await fetch("./audio/radio.mp3"); if (!r.ok) throw new Error(String(r.status)); voices = await d.ctx.decodeAudioData(await r.arrayBuffer()); } catch { asked = false; }
}
/**
 * What makes a voice sound like a radio: only the middle tones, and a little too loud for the speaker. More of
 * either makes the words hard to understand (measured with speech recognition: from 10 to 17 unclear calls of 53).
 */
function say(d: Desk, call: RadioCall, take: number): void {
  const l = RADIO_LINES[call][take], { ctx } = d;
  if (!l || !voices) return;
  const t = ctx.currentTime + 0.03, end = t + l[1];
  const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), bend = ctx.createWaveShaper(), g = ctx.createGain();
  src.buffer = voices; hp.type = "highpass"; hp.frequency.value = 300; hp.Q.value = 0.9; lp.type = "lowpass"; lp.frequency.value = 3400; lp.Q.value = 0.9;
  const curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 1.6) * 0.67; }
  bend.curve = curve; g.gain.value = 1.15;
  src.connect(hp).connect(bend).connect(lp).connect(g).connect(d.radio);
  src.start(t, l[0], l[1]);
  // The hiss of the open channel, and the short crackle when it closes.
  const hiss = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), h = ctx.createGain();
  hiss.buffer = d.sounds.noise; hiss.loop = true; bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 0.5;
  h.gain.setValueAtTime(0.0001, t - 0.02); h.gain.linearRampToValueAtTime(0.02, t + 0.02); h.gain.setValueAtTime(0.02, end); h.gain.linearRampToValueAtTime(0.085, end + 0.02); h.gain.setValueAtTime(0.085, end + 0.1); h.gain.linearRampToValueAtTime(0.0001, end + 0.13);
  hiss.connect(bp).connect(h).connect(d.radio); hiss.start(t); hiss.stop(end + 0.15);
  voice = src;
  talkingUntil = end + RADIO_RULES.gapS;
  // Music steps back while somebody talks.
  if (buses) { const v = settings.music * 0.75; buses.music.gain.cancelScheduledValues(t); buses.music.gain.setTargetAtTime(v * 0.45, t, 0.12); buses.music.gain.setTargetAtTime(v, end + 0.2, 0.5); }
}
function nextCall(): void {
  const d = ready();
  if (!d) { waiting.length = 0; return; }
  const now = d.ctx.currentTime;
  while (waiting.length && now - waiting[0]!.at > RADIO_RULES.waitS) waiting.shift();
  if (now >= talkingUntil && waiting.length && voices) { const c = waiting.shift()!; say(d, c.call, c.take); }
  if (waiting.length) setTimeout(nextCall, 150);
}

export const sound = {
  /** Call once: sound starts with the first click or key. */
  listen(): () => void {
    const go = () => { open(); if (desk) void loadVoices(desk); };
    window.addEventListener("pointerdown", go); window.addEventListener("keydown", go);
    // A page in the background is quiet.
    const hide = () => { if (!desk) return; if (document.hidden) void desk.ctx.suspend(); else if (settings.on) void desk.ctx.resume(); };
    document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); document.removeEventListener("visibilitychange", hide); };
  },
  settings: (): SoundSettings => settings,
  change(x: Partial<SoundSettings>): void { settings = { ...settings, ...x }; storeSettings(settings); if (settings.on) open(); apply(); listeners.forEach((f) => f()); },
  subscribe(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; },
  effect(e: Effect): void { const d = ready(); if (d && settings.sounds > 0) playEffect(d.sounds, e); },
  alarm(): void { const d = ready(); if (d && settings.sounds > 0) alarm(d.sounds); },
  /** Says something on the radio, after what is being said now. `now` breaks in. */
  radio(call: RadioCall, take = Math.floor(Math.random() * RADIO_LINES[call].length), now = false): void {
    const d = ready();
    if (!d || settings.radio <= 0) return;
    void loadVoices(d);
    if (now) { waiting.length = 0; try { voice?.stop(); } catch { /* it had ended */ } talkingUntil = 0; }
    if (waiting.length >= RADIO_RULES.most) waiting.shift();
    waiting.push({ call, take, at: d.ctx.currentTime });
    nextCall();
  },
  hush(): void { waiting.length = 0; try { voice?.stop(); } catch { /* it had ended */ } talkingUntil = 0; },
  mood(m: Mood): void { if (m === mood) return; mood = m; const d = ready(); if (d && settings.music > 0) d.band.set(m); },
  /** Wind or waves while the 3D view is open. */
  place(on: { sea: boolean } | null): void { place?.stop?.(); place = on ? { sea: on.sea, stop: null } : null; scenery(); },
  /** For checks: what is going on. */
  state: () => ({ open: !!desk, running: desk?.ctx.state ?? "none", mood, voices: !!voices, talking: !!desk && desk.ctx.currentTime < talkingUntil, waiting: waiting.map((w) => w.call) }),
};
