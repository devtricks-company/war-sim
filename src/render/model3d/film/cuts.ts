import { EQUIPMENT_BY_ID } from "../../../data";
import { blastOf, lookOf as wayOf } from "../../base3d/clip";
import { airBlast, fire, groundBlast, seeded, type Puff, type Rnd } from "../../base3d/fx";
import { frameOf, posesOf, type Look, type Pose, type Wish } from "../catalog";
import { onSand } from "../coats";
import type { Who } from "./act";
import { add, around, clamp, ease, heading, len, mix, mul, newCut, sub, unit, type Actor, type Cut, type P3, type Path, type Wardrobe } from "./cut";

/** The cuts that films are made of. Speeds, distances and seconds are for the eye; who fires, how often and what comes of it is given. */
export interface Shot { /** Which of the ones in the picture it goes for. */ on: number; hit: boolean }
const kindOf = (id: string) => EQUIPMENT_BY_ID.get(id);
export const isShip = (id: string): boolean => kindOf(id)?.kind === "ship";
export const isSub = (id: string): boolean => { const e = kindOf(id); return e?.kind === "ship" && e.role === "submarine"; };
export const flies = (id: string): boolean => id === "@helicopter" || !!frameOf(id);
const PROPS: ReadonlySet<string> = new Set(["c-130", "an-26", "y-8", "e-2d", "e-2k", "saab-340-aew", "erieye", "kj-500", "il-20m", "y-9jz", "p-3c", "kq-200"]), HIGH: ReadonlySet<string> = new Set(["rq-4b", "mq-4c", "wz-7"]);
const slow = (id: string): boolean => id === "@helicopter" || (kindOf(id)?.kind === "drone" && !HIGH.has(id));
const speedOf = (id: string): number => (slow(id) ? 50 : PROPS.has(id) ? 130 : 200);
const ALT = 3000, UP: P3 = [0, 1, 0];

export class Reel {
  readonly r: Rnd;
  constructor(readonly w: Wardrobe, seed = 7) { this.r = seeded(seed); }
  /** How a type looks when nothing else is said. */
  pose(id: string, want?: Pose): Pose { if (id.startsWith("@")) return "ground"; const all = posesOf(id); return want && all.includes(want) ? want : all[0]!; }
  look(who: Who, want?: Pose, o: Partial<Wish> = {}): { wish: Wish; look: Look } { const wish: Wish = { ...o, pose: this.pose(who.id, want), country: who.country }; return { wish, look: this.w.get(who.id, wish) }; }
  /** Puts somebody or something into a cut. */
  put(c: Cut, who: Who, at: Path, o: { pose?: Pose; wish?: Partial<Wish>; from?: number; to?: number; nose?: Path; roll?: (t: number) => number; burnt?: number; wake?: boolean } = {}): Actor {
    const { wish, look } = this.look(who, o.pose, o.wish);
    const a: Actor = { id: who.id, wish, from: o.from ?? 0, to: o.to ?? c.length, at, nose: o.nose, roll: o.roll, burnt: o.burnt, wake: o.wake, len: look.len };
    c.actors.push(a);
    return a;
  }
  /** How high a model reaches above its middle or the ground. */
  private top(l: Look): number { let y = 0; for (const g of l.built.values()) { if (!g.boundingBox) g.computeBoundingBox(); y = Math.max(y, g.boundingBox!.max.y); } return y - (l.scene === "field" ? 0 : l.floor); }
  // ---------------------------------------------------------------- smoke and light
  /** Clouds that pass, so that speed can be seen. */
  private clouds(c: Cut, p: Path, v: number): void {
    const far = clamp(v * 0.5, 30, 110);
    for (let i = 0; i < c.length * 5; i++) { const t = i / 5 - 1, b = p(t + 1.4), s = this.r() < 0.5 ? -1 : 1, size = far * (0.25 + 0.5 * this.r()); c.puffs.push({ kind: "smoke", t: t - 1.4, life: 6, at: [b[0] + s * far * (0.75 + 1.6 * this.r()), b[1] - far * (0.2 + 0.7 * this.r()), b[2]], size: [size, size * 1.3], shade: 1, opacity: 0.16 }); }
  }
  private contrail(c: Cut, id: string, p: Path, L: Look, from = -3, to = c.length): void {
    if (slow(id)) return;
    for (const s of L.span > 30 ? [-0.22, 0.22] : [0]) c.trails.push({ at: (t) => add(p(t), [L.span * s, 0, -L.len * 0.52]), from, to, size: [L.span > 30 ? 1.2 : 0.6, 3.4], life: 3.4, shade: 1, opacity: 0.3 });
  }
  /** The smoke of a rocket motor. */
  private smoke(c: Cut, p: Path, from: number, to: number, L: number, o: { size?: number; life?: number; opacity?: number } = {}): void {
    const s = o.size ?? clamp(L * 0.09, 0.25, 1.3);
    if (to > from + 0.05) c.trails.push({ at: (t) => add(p(t), heading(p, t), -L * 0.55), from, to, size: [s, s * 7], life: o.life ?? 9, shade: 0.93, opacity: o.opacity ?? 0.75 });
  }
  /** Fire and dust at the place where a missile leaves. */
  private blastOff(c: Cut, t: number, at: P3, dir: P3, L: number, dust: number, deck: number): void {
    const s = clamp(L * 0.2, 0.5, 3), back = mul(dir, -1), foot = Math.max(deck, at[1] - L), up = dir[1] > 0.8;
    c.flashes.push({ t, at, power: s });
    c.puffs.push({ kind: "flash", t, life: 0.35, at, size: [s * 6, s * 3] }, { kind: "glow", t, life: 1.1, at, size: [s * 12, s * 6], shade: 0.5 });
    for (let i = 0; i < 46; i++) { const a = this.r() * 6.283, k = s * (3 + 9 * this.r()), b = up ? [Math.cos(a) * k, 0.4 + this.r() * 2, Math.sin(a) * k] : add(mul(back, k * 1.6), [Math.cos(a) * k * 0.35, 0.6 + this.r(), Math.sin(a) * k * 0.35]); c.puffs.push({ kind: "smoke", t: t + this.r() * 0.7, life: 3 + 4 * this.r(), at: [at[0] + back[0] * L * 0.5, up ? foot + 0.6 : Math.max(foot + 0.4, at[1] + back[1] * L * 0.5), at[2] + back[2] * L * 0.5], v: b as P3, size: [s * 0.8, s * (3.4 + 3 * this.r())], shade: 0.85, dust: dust * (0.3 + 0.5 * this.r()), drag: 1.3, opacity: 0.55 }); }
    for (let i = 0; i < 8; i++) c.puffs.push({ kind: "fire", t: t + i * 0.05, life: 0.35, at, v: mul(back, s * 9), size: [s, s * 1.8], opacity: 0.9 });
    c.sounds.push({ t, kind: "launch", at, size: clamp(L * 1.5, 4, 22) });
  }
  /** Something blows up on the ground, with sparks that fit a camera this close. */
  private boom(c: Cut, t: number, at: P3, s: number): void { const from = c.puffs.length; groundBlast(c.puffs, this.r, t, at, s); for (let i = from; i < c.puffs.length; i++) { const p = c.puffs[i]!; if (p.kind === "spark") c.puffs[i] = { ...p, size: [0.12 + s * 0.045, 0.08] }; } }
  private flak(c: Cut, t: number, at: P3, s: number): void { airBlast(c.puffs, this.r, t, at, s, [0, 0, 0], false); c.flashes.push({ t, at, power: s }); c.sounds.push({ t, kind: "airblast", at, size: s }); }

  // ---------------------------------------------------------------- in the air
  /** An aircraft, or several of one unit, on their way. `land`: low over sand or fields; `sea`: low over water. */
  fly(name: string, who: Who, o: { text: string; n?: number | undefined; weapon?: string | null | undefined; length?: number; over?: "land" | "sea" | undefined; from?: number; up?: number; near?: number; cone?: number }): Cut {
    const c = newCut(name, o.length ?? 7, o.over === "land" ? "field" : o.over === "sea" ? "sea" : "sky", { sand: onSand(who.country), size: 160, text: o.text }), v = speedOf(who.id), n = Math.min(4, o.n ?? 1);
    const { look } = this.look(who, "air", { weapon: o.weapon ?? null }), y = o.over ? (slow(who.id) ? 90 : 140) : ALT, wide = Math.max(look.span, 4), p: Path = (t) => [Math.sin(t * 0.5) * wide * 0.05, y + Math.sin(t * 0.8) * wide * 0.03, v * t];
    for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2), s = i % 2 ? -1 : 1, off: P3 = [s * k * wide * 1.3, k * wide * 0.1, -k * Math.max(look.len, wide) * 0.9], q: Path = (t) => add(p(t - i * 0.13), add(off, [0, 0, v * i * 0.13])); this.put(c, who, q, { pose: "air", wish: { weapon: o.weapon ?? null }, nose: () => [0, 0, 1], roll: (t) => Math.sin(t * 0.7 + i) * 0.05 }); if (!o.over) this.contrail(c, who.id, q, look); }
    if (!o.over) this.clouds(c, p, v); else if (o.over === "land") c.bushes = { out: 420, clear: 0, ahead: v * c.length };
    const D = Math.max(look.len, wide) * (n > 1 ? 2.9 : 1.9) * (o.near ?? 1), a0 = o.from ?? 140, up = o.up ?? 12;
    c.cam = (t) => { const f = t / c.length, at = add(p(t), [n > 1 ? wide * 0.1 : 0, 0, n > 2 ? -wide : 0]); return { eye: around(at, a0 - 62 * f, up - 5 * f, D * (1 - 0.12 * f)), look: at, fov: 32 }; };
    c.sounds.push({ t: 0.1, kind: slow(who.id) ? "drone" : PROPS.has(who.id) ? "prop" : "jet", at: p(0), size: 12 });
    return c;
  }
  /** Bombs or missiles leave an aircraft. */
  release(name: string, who: Who, weapon: string, n: number, o: { text: string; over?: "sea" | "land" | undefined; escorts?: number }): Cut {
    const c = newCut(name, 7.4, o.over === "sea" ? "sea" : o.over === "land" ? "field" : "sky", { sand: onSand(who.country), size: 160, text: o.text }), v = speedOf(who.id), fish = wayOf(weapon) === "torpedo", y = fish ? 62 : o.over ? 260 : ALT, p: Path = (t) => [0, y, v * t];
    const { look } = this.look(who, "air", { weapon: null }), f = frameOf(who.id), shown = Math.min(4, Math.max(1, n)), W: Who = { id: weapon, country: who.country }, wl = this.look(W, "missile", { cold: true }).look, way = wayOf(weapon), bomb = way === "bomb" || way === "torpedo";
    this.put(c, who, p, { pose: "air", wish: { weapon: null }, nose: () => [0, 0, 1] });
    for (let i = 0; i < (o.escorts ?? 0); i++) { const s = i % 2 ? 1 : -1, off: P3 = [s * look.span * 1.7, 2, -look.len * 1.5]; this.put(c, who, (t) => add(p(t), off), { pose: "air", wish: { weapon }, nose: () => [0, 0, 1] }); }
    const pylons = (f?.pylons ?? []).filter((q) => q[0] > 0.3), low = -(f ? Math.max(0.6, look.len * 0.05) : 1), ways: Path[] = [];
    for (let i = 0; i < shown; i++) {
      const q = pylons[Math.floor(i / 2) % Math.max(1, pylons.length)], s = i % 2 ? -1 : 1, from: P3 = q ? [q[0] * s, q[2] - 0.24 - wl.span * 0.2, look.len / 2 - q[1]] : [0.7 * s, low, 0], go = 1.5 + i * 0.7, lit = go + (bomb ? 99 : 0.75), wet = fish ? go + Math.sqrt((y + from[1]) / 4.9) : 99;
      const way_: Path = (t) => { const u = Math.max(0, Math.min(t, wet) - go), m = Math.max(0, t - lit), a = way === "cruise" || way === "drone" ? 12 : 70, fall = bomb ? 4.9 * u * u : u < 0.75 ? 4.9 * u * u : 2.76 + 7.35 * (1 - Math.exp(-(u - 0.75) * 1.6)) / 1.6; return add(p(Math.min(t, wet)), [from[0] + s * u * 0.6, from[1] - fall, from[2] - (bomb ? 1.6 * u * u : 0) + (a / 2) * m * m]); };
      const nose: Path = (t) => { const u = Math.max(0, t - go); return bomb ? unit([0, -Math.min(0.9, u * 0.2), 1]) : [0, 0, 1]; };
      this.put(c, W, way_, { pose: "missile", wish: { cold: true }, to: Math.min(lit, wet), nose, from: f?.pylons && !["f-35a", "f-22a"].includes(who.id) ? 0 : go - 0.25 });
      if (!bomb) { this.put(c, W, way_, { pose: "missile", from: lit, nose }); if (way !== "cruise" && way !== "drone") this.smoke(c, way_, lit, c.length, wl.len, { life: 6 }); c.sounds.push({ t: lit, kind: "launch", at: way_(lit), size: 8 }); }
      if (fish) { groundBlast(c.puffs, this.r, wet, way_(wet), 2.6, true); c.sounds.push({ t: wet, kind: "splash", at: way_(wet), size: 8 }); }
      ways.push(way_);
    }
    this.contrail(c, who.id, p, look); if (!o.over) this.clouds(c, p, v);
    const D = Math.max(look.len, look.span * 0.8) * 1.75, first = ways[0]!;
    c.cam = (t) => { const near = ease(t, 0, 2), away = fish ? ease(t, 1.8, 3) : bomb ? ease(t, 2.6, 6.8) : ease(t, 2.3, 3.7), w = first(t), gap = Math.min(70, len(sub(w, p(t)))), small = bomb ? clamp(wl.len * 7, 16, D) : clamp(wl.len * 5, 9, D), at = mix(p(t), w, 0.12 * near + 0.88 * away); return { eye: around(at, 128 + 18 * away, fish ? 4 : -7 + 15 * away, D * (1 - 0.14 * near) * (1 - away) + (small + (bomb ? gap * 0.12 : 0)) * away), look: at, fov: 32 }; };
    c.sounds.push({ t: 0.1, kind: slow(who.id) ? "drone" : "jet", at: p(0), size: 12 });
    return c;
  }
  /** Two aircraft joined by a boom or a hose. */
  refuel(name: string, tanker: Who, taker: Who, o: { text: string; n: number; boom: boolean }): Cut {
    const c = newCut(name, 11, "sky", { size: 160, text: o.text }), v = 180, p: Path = (t) => [0, ALT + Math.sin(t * 0.6) * 0.5, v * t], big = this.look(tanker, "air", { weapon: null }).look, small = this.look(taker, "air", { weapon: null }).look, fixed: Path = () => [0, 0, 1], n = o.boom ? 1 : Math.min(2, o.n), at0 = 5;
    this.put(c, tanker, p, { pose: "air", nose: fixed }); this.contrail(c, tanker.id, p, big); this.clouds(c, p, v);
    const own = tanker.id === taker.id;
    for (let i = 0; i < Math.min(o.boom ? 3 : 2, Math.max(1, o.n)); i++) {
      const s = i % 2 ? -1 : 1, joined = i < n, top: P3 = o.boom ? [0, -big.len * 0.035, -big.len * 0.4] : [big.span * 0.3 * s, -big.len * 0.02, -big.len * 0.05], end: P3 = o.boom ? add(top, [0, -7.5, -11]) : add(top, [0, -5.5, -Math.max(20, big.len * 0.55)]);
      const spot: P3 = joined ? o.boom ? [0, end[1] - small.len * 0.075, end[2] - small.len * 0.12] : [end[0] - small.span * 0.06, end[1] - 0.6, end[2] - small.len * 0.47] : [-big.span * (0.62 + 0.2 * (i - n)), 3, -big.len * 0.3 - small.len * 1.3 * (i - n)];
      const q: Path = (t) => add(p(t), add(spot, joined ? mul([s * 5, -4, -17], 1 - ease(t, 0, at0 - 0.3)) : [0, 0, 0]));
      this.put(c, taker, q, { pose: "air", nose: fixed, wish: { weapon: null }, roll: (t) => Math.sin(t * 0.9 + i) * 0.02 });
      if (!joined) continue;
      const reach: Path = (t) => add(p(t), mix(add(top, sub(end, top), o.boom ? 0.72 : 1), end, ease(t, at0 - 1.2, at0)));
      c.lines.push({ from: (t) => add(p(t), top), to: reach, t0: 0, t1: c.length, r: o.boom ? 0.2 : 0.05, color: o.boom ? 0xc9cdcc : 0x2a2d30, kind: "solid" });
      if (o.boom) for (const w of [-1, 1]) c.lines.push({ from: (t) => add(p(t), add(top, sub(end, top), 0.55)), to: (t) => add(add(p(t), add(top, sub(end, top), 0.6)), [w * 1.6, 0.9, -0.4]), t0: 0, t1: c.length, r: 0.09, color: 0xc9cdcc, kind: "solid" });
    }
    const D = (big.len + (own ? small.len : small.len * 0.8)) * 0.95;
    c.cam = (t) => { const f = ease(t, 0, 10), at = add(p(t), [0, -4, -big.len * (0.28 + 0.24 * f)]); return { eye: around(at, 122 - 46 * f, 13 - 8 * f, D * (1 - 0.36 * f)), look: at, fov: 32 }; };
    c.sounds.push({ t: 0.1, kind: "jet", at: p(0), size: 14 });
    return c;
  }
  /** Something in the air is shot at. All hits and misses are given; what is hit burns and falls, or breaks up. */
  meet(name: string, threats: readonly Who[], by: Who | null, shots: readonly Shot[], o: { text: string; place?: "sky" | "space" | "sea" | "field" | undefined; style?: "missile" | "gun" | "laser" | undefined; weapon?: string | null | undefined; flares?: boolean; ends?: string }): Cut {
    const space = o.place === "space", list = shots.slice(-6), gap = list.length > 3 ? 0.8 : 1.1, T = list.map((_, i) => 3 + i * gap), c = newCut(name, (T[T.length - 1] ?? 3) + 3.8, o.place ?? "sky", { sand: onSand(threats[0]!.country), size: 160, text: o.text });
    const air = threats.map((w) => flies(w.id) && kindOf(w.id)?.kind !== "missile"), looks = threats.map((w) => this.look(w, air[0] ? "air" : "missile", { weapon: o.weapon ?? null, ...(space ? { cold: true } : {}) }).look), L0 = Math.max(looks[0]!.len, looks[0]!.span * 0.8), way = wayOf(threats[0]!.id);
    /** Aircraft and large drones burn and fall; missiles and small drones break up at once. */
    const whole = threats.map((w, i) => { const e = kindOf(w.id); return air[i]! && !(e?.kind === "drone" && e.role === "one-way-attack"); }), falls0 = whole[0]!;
    const v = space ? 0 : air[0] ? speedOf(threats[0]!.id) : way === "drone" ? 55 : 240, dive = !air[0] && (way === "ballistic" || way === "hypersonic" || way === "rocket") && !space ? -0.55 : 0, y = o.place === "sea" ? (air[0] ? 300 : 14) : o.place === "field" ? 160 : space ? 0 : ALT, d: P3 = unit([0, dive, 1]);
    const D = Math.max(space ? 26 : 15, L0 * (threats.length > 1 ? 3.6 : 2.7)); // how far away the camera flies
    const base: Path = (t) => add([0, y, 0], d, v * t), side = clamp(L0 * 2.2, 12, 60);
    const downs = threats.map((_, i) => { const k = list.findIndex((s) => s.on === i && s.hit); return k < 0 ? Infinity : T[k]!; });
    const offs = threats.map((_, i): P3 => (i ? [(i % 2 ? 1 : -1) * side * Math.ceil(i / 2), side * 0.14 * i, -side * 0.9 * Math.ceil(i / 2)] : [0, 0, 0]));
    const paths = threats.map((_, i): Path => {
      const off = offs[i]!, dodge = o.flares && !i ? side * 0.5 : 0, down = downs[i]!;
      const fly: Path = (t) => add(add(base(t), off), [dodge * (Math.sin(clamp(t - 1, 0, 9) * 0.9)), dodge * 0.3 * Math.sin(clamp(t - 1, 0, 9) * 0.6), 0]);
      return (t) => { if (t <= down) return fly(t); const u = t - down, p = fly(down), slowing = (1 - Math.exp(-0.45 * u)) / 0.45; return add(add(p, d, v * slowing), [u * 3, -4.9 * u * u * (v ? 1 : 0), 0]); };
    });
    threats.forEach((w, i) => {
      const down = downs[i]!, p = paths[i]!, falls = whole[i]!, roll = (t: number) => (t > down ? (t - down) * 1.7 : o.flares && !i ? -Math.cos(clamp(t - 1, 0, 9) * 0.9) * 0.5 * ease(t, 0.6, 1.4) : space ? t * 0.4 : 0);
      this.put(c, w, p, { pose: air[i] ? "air" : "missile", wish: { weapon: o.weapon ?? null, ...(space ? { cold: true } : {}) }, to: falls ? c.length : Math.min(down + 0.03, c.length), roll, burnt: down, ...(space ? { nose: () => [0, -0.35, 1] as P3 } : { nose: (t: number) => (t > down ? unit(add(d, [0, -0.35 * (t - down), 0])) : unit(add(d, mul(sub(p(t + 0.02), p(t - 0.02)), 0.02))) ) }) });
      if (!space) { if (air[i]) this.contrail(c, w.id, p, looks[i]!, -3, Math.min(down, c.length)); else if (dive || way === "arm") this.smoke(c, p, -2, Math.min(down, c.length), looks[i]!.len, { opacity: 0.3, life: 4 }); }
      if (falls && down < c.length) for (let t = down; t < c.length; t += 0.05) { const q = p(t); c.puffs.push({ kind: "fire", t, life: 0.55, at: q, size: [L0 * 0.24, L0 * 0.1], opacity: 0.95 }, { kind: "smoke", t: t + 0.05, life: 5, at: q, v: [0, 1.5, 0], size: [L0 * 0.2, L0 * 0.75], shade: 0.03, opacity: 0.65 }); }
    });
    if (o.flares) for (let k = 0; k < 14; k++) { const t0 = 1.1 + k * 0.22, q = paths[0]!(t0); if (t0 > downs[0]!) break; for (const s of [-1, 1]) for (let j = 0; j < 9; j++) { const u = j * 0.16, at: P3 = [q[0] + s * (3 + 22 * u), q[1] - 2 - 6 * u - 4.9 * u * u, q[2] + v * 0.8 * (1 - Math.exp(-1.2 * u)) / 1.2]; c.puffs.push({ kind: "flash", t: t0 + u, life: 0.26, at, size: [5, 3], opacity: 0.8 }, { kind: "smoke", t: t0 + u, life: 2, at, size: [0.7, 2.6], shade: 0.95, opacity: 0.4 }); } }
    list.forEach((s, j) => {
      const tj = T[j]!, target = paths[s.on]!, off: P3 = s.hit ? [0, 0, 0] : [(j % 2 ? -1 : 1) * (L0 * 0.6 + 7), L0 * 0.3 + 4, 10], m = add(target(tj), off), from = unit([0.42 + 0.16 * (j % 3), space ? -0.5 : o.place === "sea" && !air[0] ? 0.05 : -0.42, 1]), size = air[s.on] ? clamp(L0 * 0.4, 3, 9) : clamp(L0 * 0.8, 3.4, 8);
      if (by && (o.style ?? "missile") === "missile") {
        const vi = space ? 150 : 300, q: Path = (t) => { const u = tj - t; return add(add(m, from, vi * u), [-u * u * 14, 0, 0]); }, L = this.look(by, flies(by.id) ? "air" : "missile", space ? { cold: true } : {}).look.len, end = s.hit ? tj : tj + 0.22;
        this.put(c, by, q, { pose: flies(by.id) ? "air" : "missile", wish: space ? { cold: true } : {}, from: Math.max(0, tj - 4), to: end });
        if (!space) this.smoke(c, q, Math.max(-1, tj - 4), end, L, { life: 6, opacity: 0.8, size: clamp(L * 0.16, 0.5, 1.4) });
        if (!s.hit && !space) this.flak(c, end, q(end), 4.2);
      } else if (o.style === "gun") { for (let i = 0; i < 90; i++) { const t0 = tj - 1.7 + i * 0.02, m1 = target(t0 + 0.45), miss = i < 78 || !s.hit ? 5 * (1 - i / 90) + 1 : 0, aim = add(m1, [(this.r() - 0.5) * miss * 2, (this.r() - 0.5) * miss * 2, 0]); c.puffs.push({ kind: "spark", t: t0, life: 0.55, at: add(aim, from, 430), v: mul(from, -950), size: [1.5, 1.3] }); } c.sounds.push({ t: tj - 1.6, kind: "gun", at: m, size: 6 });
      } else if (o.style === "laser") { c.lines.push({ from: () => add(m, from, 900), to: target, t0: tj - 1.8, t1: tj, r: 0.1, color: 0xff5a3c, kind: "glow" }); for (let i = 0; i < 26; i++) c.puffs.push({ kind: "spark", t: tj - 1.6 + i * 0.06, life: 0.5, at: target(tj - 1.6 + i * 0.06), v: [(this.r() - 0.5) * 20, this.r() * 12, v * 0.6], size: [0.8, 0.3], g: 9.8 }); c.sounds.push({ t: tj - 1.8, kind: "laser", at: m, size: 6 }); }
      if (s.hit) {
        if (space) { const a = m; c.puffs.push({ kind: "flash", t: tj, life: 0.7, at: a, size: [70, 40] }, { kind: "glow", t: tj, life: 1.6, at: a, size: [90, 60], shade: 0.8 }); for (let i = 0; i < 90; i++) { const k = 12 + 50 * this.r(), q = this.r() * 6.283, h = this.r() * 2 - 1, w = Math.sqrt(1 - h * h); c.puffs.push({ kind: i % 3 ? "spark" : "fire", t: tj, life: 1 + 2.6 * this.r(), at: a, v: [Math.cos(q) * w * k, h * k, Math.sin(q) * w * k], size: [1.6, 0.4], drag: 0.1 }); } } else airBlast(c.puffs, this.r, tj, target(tj), size, mul(d, v), !whole[s.on], Math.min(1, D / (size * 12)));
        c.flashes.push({ t: tj, at: target(tj), power: size }); c.sounds.push({ t: tj, kind: "airblast", at: target(tj), size: size * 1.6 });
      }
    });
    if (!space && (!o.place || air[0])) this.clouds(c, base, v);
    // The camera flies behind it and looks ahead, where the shots come from; after the last hit it slows down.
    const last = Math.max(...downs.filter((x) => x < Infinity), 0), all = downs.every((x) => x < Infinity);
    // Those that are hit, one after the other: after each hit the camera turns to the next.
    const order = downs.map((s, i) => ({ s, i })).filter((x) => x.s < Infinity).sort((a, b) => a.s - b.s), turnTo = (pick: (i: number) => P3, t: number): P3 => order.slice(1).reduce((p, x, j) => mix(p, pick(x.i), ease(t, order[j]!.s + 0.2, order[j]!.s + 0.75)), pick(order[0]?.i ?? 0));
    const ride: Path = (t) => { const p = base(Math.min(t, all ? last : t)); const k = falls0 ? 0.45 : 13; return all && t > last ? add(p, d, (v * (1 - Math.exp(-k * (t - last)))) / k) : p; };
    c.cam = (t) => { const f = t / c.length, at = add(ride(t), turnTo((i) => offs[i]!, t)), one = turnTo((i) => paths[i]!(t), t), low = all ? ease(t, last + (falls0 ? 0.3 : -0.2), last + (falls0 ? 3.5 : 0.6)) : 0, look = add(mix(at, one, falls0 || t < last ? 0.6 : 0), d, D * 0.25 * (1 - low)); return { eye: around(at, (space ? 100 : 214) - 44 * f, 13 - 4 * f, D * (1 + (falls0 ? 0.5 : 1.3) * ease(t, last || 99, (last || 99) + 1.6))), look: falls0 ? mix(look, one, low * 0.85) : look, fov: 36 }; };
    if (!space) c.sounds.push({ t: 0.1, kind: air[0] ? (slow(threats[0]!.id) ? "drone" : "jet") : way === "drone" ? "drone" : "missile", at: base(0), size: 10 });
    return c;
  }
  /** Radio waves that blind radars. */
  jam(name: string, who: Who, o: { text: string }): Cut {
    const c = this.fly(name, who, { text: o.text, length: 8, from: 150 }), v = speedOf(who.id), L = this.look(who, "air", { weapon: null }).look, p = c.actors[0]!.at;
    c.waves.push({ kind: "shell", at: (t) => add(p(t), [0, 0, L.len * 0.1]), dir: () => [0, -0.12, 1], t0: 0.6, t1: c.length, reach: L.len * 9, color: 0xffb454, half: 34, every: 0.55 });
    for (let t = 0.8; t < c.length; t += 0.9) c.sounds.push({ t, kind: "laser", at: [0, ALT, v * t], size: 3 });
    return c;
  }

  // ---------------------------------------------------------------- on the ground and at sea
  /** Missiles leave a launcher, a ship or the water. */
  launch(name: string, who: Who, weapon: string, n: number, o: { text: string; sea?: boolean; under?: boolean; /** Against something that comes from far above. */ high?: boolean }): Cut {
    const ship = !!o.sea, sand = onSand(who.country), W: Who = { id: weapon, country: who.country }, wl = this.look(W, "missile").look, L = this.look(who, ship ? "sea" : "ready").look, way = wayOf(weapon), sam = kindOf(weapon)?.kind === "air-defence";
    const tubes = o.under ? [] : L.mouths.filter((m) => m.kind === "missile"), many = way === "rocket" ? 6 : 4, shown = clamp(n, 1, many), gap = way === "rocket" ? 0.45 : sam ? 1.0 : 1.5, cold = /^(s-300|s-400|hq-9|bavar)/.test(weapon), acc = sam ? 110 : way === "rocket" ? 150 : way === "cruise" || way === "skimmer" ? 42 : way === "drone" ? 14 : 20;
    const c = newCut(name, 1.6 + (shown - 1) * gap + (acc < 25 ? 5.6 : 3.8), ship ? "sea" : "field", { sand, size: ship ? Math.max(90, L.len * 0.7) : Math.max(28, L.len * 2.4), text: o.text }), sail: Path = (t) => [0, -L.floor, ship ? 7 * t : 0];
    const pick = (i: number): { at: P3; dir: P3 } => { const m = tubes.length ? tubes[Math.floor((i * tubes.length) / shown) % tubes.length]! : null; return m ? { at: [m.at.x, m.at.y, m.at.z], dir: [m.dir.x, m.dir.y, m.dir.z] } : o.under ? { at: [i * 4, -wl.len, L.len * 0.1 + i * 3], dir: UP } : { at: [0, Math.max(1.4, L.len * 0.08), 0], dir: unit([0, 0.35, 1]) }; };
    if (!ship) c.bushes = { out: Math.max(160, L.len * 14), clear: L.len * 1.1, ahead: 0 };
    const lastGo = 1.6 + (shown - 1) * gap, spent = !ship && !o.under && tubes.length > 0 && shown >= tubes.length;
    if (!o.under) { this.put(c, who, sail, { pose: ship ? "sea" : "ready", nose: () => [0, 0, 1], wake: ship, ...(spent ? { to: lastGo } : {}) }); if (spent) this.put(c, who, sail, { pose: "ready", nose: () => [0, 0, 1], wish: { empty: true }, from: lastGo }); }
    const flight: Path[] = [];
    for (let i = 0; i < shown; i++) {
      const { at, dir } = pick(i), go = 1.6 + i * gap, origin = add(sail(go), at), e = sam ? (o.high ? 1.2 : 0.85) : way === "cruise" || way === "skimmer" ? 0.14 : way === "drone" ? 0.2 : 1.32, aim: P3 = unit([-0.42 - i * 0.05, Math.sin(e), Math.cos(e)]), B = sam ? 170 : way === "cruise" || way === "skimmer" ? 45 : way === "drone" ? 30 : 420;
      const run = (u: number) => (cold ? (u < 0.95 ? 27 * u - 4.9 * u * u : 21.2 + 17 * (u - 0.95) + 0.5 * acc * (u - 0.95) ** 2) : 0.5 * acc * u * u + 5 * u), q: Path = (t) => { const s = run(Math.max(0, t - go)), b = s < 2 * B ? (s * s) / (4 * B) : s - B; return add(add(add(origin, dir, s - wl.len / 2), aim, b), dir, -b); };
      const nose: Path = (t) => { const s = run(Math.max(0, t - go)), f = Math.min(1, s / (2 * B)); return unit(mix(dir, aim, f)); }, lit = cold ? go + 0.95 : o.under ? go + 0.35 : go;
      if (lit > go) this.put(c, W, q, { pose: "missile", wish: { cold: true }, from: go, to: lit, nose });
      this.put(c, W, q, { pose: "missile", from: lit, nose });
      if (o.under) { groundBlast(c.puffs, this.r, go + 0.3, [origin[0], 0, origin[2]], 4.5, true); c.sounds.push({ t: go + 0.3, kind: "splash", at: [origin[0], 0, origin[2]], size: 10 }); }
      if (cold) { c.puffs.push(...Array.from({ length: 20 }, (_, k): Puff => ({ kind: "smoke", t: go + k * 0.02, life: 2.6, at: origin, v: [(this.r() - 0.5) * 9, 3 + 8 * this.r(), (this.r() - 0.5) * 9], size: [1, 5], shade: 0.8, drag: 1.4, opacity: 0.5 }))); c.sounds.push({ t: go, kind: "launch", at: origin, size: 5 }); }
      this.blastOff(c, lit, cold ? q(lit) : origin, dir, wl.len, ship ? 0 : 1, cold ? q(lit)[1] - wl.len * 0.5 : ship ? at[1] : 0);
      this.smoke(c, q, lit, c.length, wl.len, { size: clamp(wl.len * 0.13, 0.4, 1.9), life: 12, opacity: way === "drone" ? 0.25 : 0.8 });
      flight.push(q);
    }
    const high = this.top(L), m0 = pick(0), focus: P3 = ship ? (o.under ? [0, 6, 0] : mix([0, 8, 0], [m0.at[0], m0.at[1] + 5, m0.at[2]], 0.55)) : [0, high * 0.52, 0], D = ship ? Math.max(60, Math.min(L.len, 170) * 0.62) : Math.max(L.len * 1.6, high * 2.3, wl.len * 2.4, 6);
    c.cam = (t) => { const base = add(sail(t), focus), k = ease(t, 1.7, 3.1), lead = flight[t < 1.6 + gap * 0.8 ? 0 : clamp(Math.floor((t - 1.6) / gap), 0, shown - 1)]!, far = lead(t), eye = around(add(sail(Math.min(t, 9)), focus), ship ? 58 : 128 - t * 2, ship ? 9 : 4.5, D * (1 + 0.25 * k)); eye[1] = Math.max(eye[1], ship ? 5 : 1.3); return { eye, look: mix(base, far, 0.3 * ease(t, 1.7, 2.4) + 0.62 * ease(t, 2.1, 4)), fov: 38 - 8 * ease(t, 3, 6) }; };
    if (ship) c.sounds.push({ t: 0.1, kind: "splash", at: focus, size: 4 });
    return c;
  }
  /** The weapon on its way: low over land or sea, or through space. */
  transit(name: string, weapon: Who, n: number, o: { text: string; over: "land" | "sea" | "space" | "deep"; length?: number }): Cut {
    const way = wayOf(weapon.id), kind = o.over === "land" ? "field" : o.over, c = newCut(name, o.length ?? 4.6, kind, { sand: onSand(weapon.country), size: o.over === "space" ? 110 : o.over === "deep" ? 40 : 160, text: o.text }), space = o.over === "space", deep = o.over === "deep";
    const v = space ? 0 : deep ? 22 : way === "drone" ? 52 : 230, y = space ? 0 : deep ? 60 : way === "skimmer" ? 9 : way === "drone" ? 120 : 45, p: Path = (t) => [0, y + (space ? 0 : Math.sin(t * 1.1) * 0.6), v * t], pose: Pose = deep ? "under" : flies(weapon.id) ? "air" : "missile", wish = space ? { cold: true } : {}, L = this.look(weapon, pose, wish).look;
    for (let i = 0; i < clamp(n, 1, 5); i++) { const k = Math.ceil(i / 2), s = i % 2 ? -1 : 1, off: P3 = [s * k * (space ? 26 : L.len * 2.6 + 6), k * (space ? 5 : 1.4), -k * L.len * 2.2]; this.put(c, weapon, (t) => add(p(t + i * 0.2), add(off, [0, 0, -v * i * 0.2])), { pose, wish, nose: () => (space ? unit([0, 0.25 - 0.1 * i, 1]) : [0, 0, 1]), ...(space ? { roll: (t: number) => t * 0.35 + i } : {}) }); if (deep) for (let t = 0; t < c.length; t += 0.06) c.puffs.push({ kind: "smoke", t, life: 1.6, at: add(p(t + i * 0.2), add(off, [0, 0, -L.len * 0.5 - v * i * 0.2])), v: [0, 1, 0], size: [0.2, 0.9], shade: 1, opacity: 0.3 }); }
    if (o.over === "land") c.bushes = { out: 260, clear: 0, ahead: v * c.length };
    const D = Math.max(L.len, L.span) * (n > 1 ? 3 : 2);
    c.cam = (t) => { const f = t / c.length; return { eye: around(p(t), (space ? 40 : 150) - (space ? -40 : 70) * f, space ? 20 : deep ? 14 : 9, D), look: p(t), fov: 34 }; };
    if (!space) c.sounds.push({ t: 0.05, kind: deep ? "splash" : way === "drone" ? "drone" : "missile", at: p(0), size: 8 });
    return c;
  }
  /** Weapons arrive. What stands there, how many hit and how many miss are given; what is hit burns, a sunk ship goes down. */
  impact(name: string, weapon: string, target: readonly Who[], o: { text: string; hits: number; misses: number; sea?: boolean; sand: boolean; burns?: boolean; sinks?: boolean; pose?: Pose; deep?: boolean; tiny?: boolean }): Cut {
    const way = wayOf(weapon), stands = (w: Who): Pose | undefined => o.pose ?? (flies(w.id) ? "ground" : undefined), looks = target.map((w) => this.look(w, stands(w)).look), size = Math.max(...looks.map((l) => Math.min(l.len, 200))), s = clamp(o.tiny ? 1.6 : blastOf(weapon) * (o.deep ? 1.1 : o.sea ? 0.75 : 0.5), 1.4, 15), hits = Math.min(5, o.hits), misses = Math.min(3, o.misses), total = Math.max(1, hits + misses);
    const c = newCut(name, 2.4 + (total - 1) * 0.6 + (o.sinks ? 10 : 6.5), o.deep ? "deep" : o.sea ? "sea" : looks[0]!.scene === "apron" ? "apron" : "field", { sand: o.sand, size: o.sea || o.deep ? Math.max(90, size * 0.75) : Math.max(30, size * 1.6), text: o.text }), y0 = o.deep ? 60 : 0;
    // Which shots miss: spread through the row, so that a hit comes last.
    const order = Array.from({ length: total }, (_, i) => hits > 0 && (i >= misses || misses === 0)), T = order.map((_, i) => 2.4 + i * 0.6), firstHit = hits > 0 ? T[order.indexOf(true)]! : Infinity;
    target.slice(0, 6).forEach((w, i) => {
      const l = looks[i]!, row = target.length > 1, gap = Math.max(l.span * 1.25, l.len * 0.8) + 3, x = row ? ((i % 3) - Math.min(1, (target.length - 1) / 2)) * gap : 0, z = Math.floor(i / 3) * -(l.len + 6), gone = i < Math.max(1, hits) ? T[Math.min(total - 1, misses + i)]! : Infinity, burn = hits > 0 && !o.sea && !o.deep && o.burns !== false && i < Math.max(1, hits) ? gone : undefined;
      const sail: Path = (t) => { const k = o.sinks ? ease(t, firstHit + 2, c.length + 1.5) : 0; return [x, y0 - l.floor - k * k * (l.len * 0.09 + 8), z + (o.sea ? 5 * t : 0)]; };
      this.put(c, w, sail, { ...(stands(w) ? { pose: stands(w)! } : {}), nose: (t) => { const k = o.sinks ? ease(t, firstHit + 2, c.length + 1.5) : 0; return unit([0, k * 0.16, 1]); }, ...(o.sinks ? { roll: (t: number) => ease(t, firstHit + 1.4, c.length) * 0.42 } : {}), wake: !!o.sea, ...(burn !== undefined ? { burnt: burn } : {}) });
    });
    const dive = way === "ballistic" ? 1.2 : way === "hypersonic" ? 1.0 : way === "bomb" ? 0.95 : way === "rocket" ? 0.8 : way === "arm" ? 0.6 : way === "drone" ? 0.42 : way === "cruise" ? 0.3 : 0.015, v = way === "drone" ? 60 : way === "torpedo" ? 24 : 260, W: Who = { id: weapon, country: target[0]!.country }, inPose: Pose = flies(weapon) ? "air" : "missile";
    order.forEach((hit, i) => {
      const t = T[i]!, l0 = looks[0]!, on = hit ? target.length > 1 ? c.actors[Math.min(i - misses, c.actors.length - 1)]!.at(t) : ([(this.r() - 0.5) * l0.span * 0.4, 0, (this.r() - 0.5) * Math.min(l0.len, 60) * 0.5] as P3) : null, a = this.r() * 6.283, far = size * 0.6 + s * 3 + 14 * this.r(), deck = o.deep ? y0 : hit ? (o.sea ? (way === "torpedo" ? 0 : clamp(l0.len * 0.05, 3, 14)) : 1) : 0;
      const at: P3 = on ? [on[0], deck, on[2] + (o.sea && target.length === 1 ? 5 * t : 0)] : [Math.cos(a) * far * 0.8, deck, Math.sin(a) * far + (o.sea ? 5 * t : 0)], from = unit([0.95, Math.tan(dive), o.sea ? 0.25 : -0.3 + 0.12 * i]), p: Path = (u) => add(at, from, v * (t - u));
      if (way === "torpedo") { for (let u = Math.max(0, t - 5); u < t; u += 0.05) c.puffs.push({ kind: "smoke", t: u, life: 3, at: [p(u)[0], o.deep ? y0 : 0.2, p(u)[2]], size: [0.6, 2.4], shade: 1, opacity: 0.35 }); if (o.deep) this.put(c, W, p, { pose: "under", from: Math.max(0, t - 5), to: t }); }
      else if (!weapon.startsWith("@")) { this.put(c, W, p, { pose: inPose, from: Math.max(0, t - 3), to: t }); if (way === "ballistic" || way === "rocket" || way === "arm" || way === "hypersonic") this.smoke(c, p, Math.max(-1, t - 3), t, 5, { size: 0.5, opacity: 0.35, life: 3 }); }
      const wet = o.sea && (!hit || way === "torpedo");
      if (o.deep) { c.puffs.push({ kind: "flash", t, life: 0.4, at, size: [s * 6, s * 4] }); for (let k = 0; k < 60; k++) { const q = this.r() * 6.283, h = this.r() * 2 - 1, w = Math.sqrt(1 - h * h), u = s * (0.8 + 1.8 * this.r()); c.puffs.push({ kind: "smoke", t: t + this.r() * 0.2, life: 3 + 3 * this.r(), at, v: [Math.cos(q) * w * u, h * u + 2.5, Math.sin(q) * w * u], size: [s * 0.4, s * 1.5], shade: 1, drag: 1.4, opacity: 0.4 }); } }
      else if (wet) groundBlast(c.puffs, this.r, t, [at[0], 0, at[2]], s * (hit ? 1.5 : 0.9), true); else this.boom(c, t, at, s);
      if (hit && !o.deep && o.burns !== false) fire(c.puffs, this.r, t + 0.3, c.length + 4, o.sea ? at : [at[0], 0.6, at[2]], o.sea ? s * 0.5 : Math.max(s * 0.42, Math.min(size, 40) * 0.13), 0.14);
      c.flashes.push({ t, at, power: s }); c.sounds.push({ t, kind: wet && !hit ? "splash" : "blast", at, size: s * 2 });
    });
    if (!o.sea && !o.deep) c.bushes = { out: Math.max(150, size * 7), clear: size * 0.9, ahead: 0 };
    const D = Math.max(size * (o.deep ? 0.8 : o.sea ? 0.95 : 1.55), s * 5.4, target.length > 1 ? size * 2.6 : 0), h0 = o.sea ? 6 : size * 0.1, from = target[0]!.id === "@runway" ? 160 : 32;
    c.cam = (t) => { const f = t / c.length, at: P3 = [0, y0 + h0 + s * 0.6 * ease(t, firstHit, firstHit + 2), o.sea ? 5 * t : 0], eye = around(at, from - 20 * f, o.sea ? 8 : 12, D * (1.05 + 0.18 * ease(t, 2.4, 6))); if (!o.deep) eye[1] = Math.max(1.5, eye[1]); return { eye, look: at, fov: 34 }; };
    return c;
  }
  /** Guns fire: a tank, a howitzer, the gun of a ship. */
  guns(name: string, who: Who, n: number, o: { text: string }): Cut {
    const ship = isShip(who.id), L = this.look(who, ship ? "sea" : "ready").look, gun = L.mouths.find((m) => m.kind === "gun") ?? L.mouths.find((m) => m.kind === "close") ?? null, shots = clamp(n, 1, 4), c = newCut(name, 1.4 + shots * 1.5 + 1.2, ship ? "sea" : "field", { sand: onSand(who.country), size: ship ? Math.max(90, L.len * 0.6) : Math.max(26, L.len * 2.2), text: o.text });
    const at: P3 = gun ? [gun.at.x, gun.at.y, gun.at.z] : [0, L.len * 0.2, L.len * 0.4], dir: P3 = gun ? [gun.dir.x, gun.dir.y, gun.dir.z] : [0, 0.1, 1], T = Array.from({ length: shots }, (_, i) => 1.4 + i * 1.5), kick = (t: number) => (ship ? 0 : T.reduce((a, x) => a + (t > x ? 0.14 * Math.exp(-(t - x) * 5) * Math.min(1, (t - x) * 30) : 0), 0)), hull: Path = (t) => [0, -L.floor, ship ? 6 * t : -kick(t)];
    this.put(c, who, hull, { pose: ship ? "sea" : "ready", nose: () => [0, 0, 1], wake: ship }); if (!ship) c.bushes = { out: Math.max(140, L.len * 14), clear: L.len * 1.2, ahead: 0 };
    for (const t of T) { const m = add(hull(t), at), s = clamp(L.len * (ship ? 0.014 : 0.16), 0.9, 1.9); this.put(c, { id: "@shell", country: who.country }, (u) => add(m, dir, 620 * (u - t)), { from: t, to: t + 0.6, nose: () => dir }); c.flashes.push({ t, at: m, power: s * 0.8 });
      c.puffs.push({ kind: "flash", t, life: 0.16, at: add(m, dir, s), size: [s * 3.4, s * 2.4] }); for (let i = 0; i < 9; i++) c.puffs.push({ kind: "fire", t, life: 0.14 + 0.1 * this.r(), at: m, v: mul(dir, s * 16 * (0.4 + this.r())), size: [s * 0.8, s * 1.8] }); for (let i = 0; i < 26; i++) c.puffs.push({ kind: "smoke", t: t + this.r() * 0.08, life: 1.8 + 2 * this.r(), at: m, v: add(mul(dir, s * 11 * this.r()), [(this.r() - 0.5) * 5, this.r() * 2, (this.r() - 0.5) * 5]), size: [s * 0.5, s * 2.6], shade: 0.75, drag: 2.2, opacity: 0.45 });
      if (!ship) for (let i = 0; i < 18; i++) { const a = this.r() * 6.283; c.puffs.push({ kind: "smoke", t, life: 2 + 2 * this.r(), at: [m[0], 0.4, m[2] + 1], v: [Math.cos(a) * 9, 0.6, Math.sin(a) * 9], size: [0.6, 3.2], dust: 1, drag: 2, opacity: 0.4 }); } c.sounds.push({ t, kind: "blast", at: m, size: 7 }); }
    const tall = this.top(L), D = ship ? 46 : Math.max(L.len * 1.5, tall * 2.4); c.cam = (t) => { const b = add(hull(0), ship ? add(at, [0, 0, 6 * t]) : [0, tall * 0.45, L.len * 0.12]), eye = around(b, 62 - t * 2.4, ship ? 9 : 7, D); eye[1] = Math.max(1.1, eye[1]); return { eye, look: b, fov: 36 }; };
    return c;
  }
  /** Close-in guns or missiles of a ship or a launcher against something that is almost there. */
  stand(name: string, who: Who, o: { text: string; sweep?: boolean; length?: number }): Cut {
    const ship = isShip(who.id), L = this.look(who, ship ? "sea" : "ready").look, c = newCut(name, o.length ?? 6.5, ship ? "sea" : "field", { sand: onSand(who.country), size: ship ? Math.max(90, L.len * 0.7) : Math.max(28, L.len * 2.4), text: o.text }), p: Path = (t) => [0, -L.floor, ship ? 7 * t : 0], high = ship ? L.len * 0.16 : Math.max(2.5, this.top(L));
    this.put(c, who, p, { pose: ship ? "sea" : "ready", nose: () => [0, 0, 1], wake: ship }); if (!ship) c.bushes = { out: Math.max(160, L.len * 14), clear: L.len * 1.1, ahead: 0 };
    if (o.sweep) c.waves.push({ kind: "sweep", at: (t) => add(p(t), UP, high), dir: () => UP, t0: 0, t1: c.length, reach: L.len * (ship ? 1.2 : 3), color: 0x6fd3ff, half: 9, every: 4 });
    const D = ship ? L.len * 1.05 : Math.max(L.len * 1.75, high * 2.5); c.cam = (t) => { const at = add(p(t), UP, high * 0.5), eye = around(at, 48 - t * 3, 9, D); eye[1] = Math.max(1.3, eye[1]); return { eye, look: at, fov: 34 }; };
    return c;
  }
  /** What a radar in the air or a watch flight sees: a beam that turns, or the ground under its camera. */
  watch(name: string, who: Who, o: { text: string; how: "sweep" | "cone"; over?: "land" | "sea" | undefined; friend?: Who | null }): Cut {
    const c = this.fly(name, who, { text: o.text, over: o.over, length: 8, from: 60, up: o.how === "cone" ? 6 : 16, near: o.how === "cone" ? 1.5 : 1.25 }), L = this.look(who, "air", { weapon: null }).look, p = c.actors[0]!.at;
    if (o.how === "sweep") c.waves.push({ kind: "sweep", at: (t) => add(p(t), UP, L.len * 0.1), dir: () => UP, t0: 0, t1: c.length, reach: L.len * 2.6, color: 0x6fd3ff, half: 10, every: 3.4 });
    else c.waves.push({ kind: "cone", at: (t) => add(p(t), [0, -L.len * 0.04, L.len * 0.3]), dir: (t) => unit([0.32 * Math.sin(t * 0.8), -1, 0.35]), t0: 0, t1: c.length, reach: o.over ? 200 : 320, color: 0x9fe6c0, half: 9, every: 1 });
    if (o.friend) { const fl = this.look(o.friend, "air", { weapon: null }).look, off: P3 = [-L.span * 0.62 - fl.span, -3, L.len * 0.3], q: Path = (t) => add(p(t), off); this.put(c, o.friend, q, { pose: "air", nose: () => [0, 0, 1] }); this.contrail(c, o.friend.id, q, fl); c.lines.push({ from: p, to: q, t0: 1, t1: c.length, r: 0.12, color: 0x6fd3ff, kind: "dash" }); }
    return c;
  }
  /** The picture itself, as the camera or the radar on board sees it: straight down, grey, with a cross. */
  picture(name: string, things: readonly Who[], o: { text: string; sensor: string; sea?: boolean; sand: boolean; moving?: boolean }): Cut {
    const stands = (w: Who): Pose | undefined => (flies(w.id) ? "ground" : undefined), looks = things.map((w) => this.look(w, stands(w)).look), size = Math.max(14, ...looks.map((l) => Math.max(l.len, l.span))), c = newCut(name, 7, o.sea ? "sea" : looks[0]?.scene === "apron" ? "apron" : "field", { sand: o.sand, size: Math.max(60, size * 1.6), text: o.text }); c.sensor = o.sensor;
    things.slice(0, 6).forEach((w, i) => { const l = looks[i]!, gap = Math.max(l.span, l.len * 0.5) * 1.5 + 3, x = things.length > 1 ? ((i % 3) - Math.min(1, (things.length - 1) / 2)) * gap : 0, z = -Math.floor(i / 3) * (l.len * 1.4 + 6), v = o.sea ? 7 : 0; this.put(c, w, (t) => [x, -l.floor, z + v * t], { ...(stands(w) ? { pose: stands(w)! } : {}), nose: () => [0, 0, 1], wake: !!o.sea }); });
    if (!o.sea) { c.bushes = { out: size * 6 + 90, clear: size * 0.8, ahead: 0 }; if (o.moving) for (let i = 0; i < 3; i++) this.put(c, { id: "@truck", country: things[0]!.country }, (t) => [size * 1.1, 0, -36 + i * 17 + 8 * t], { nose: () => [0, 0, 1] }); }
    const D = size * 7 + 60; c.cam = (t) => { const at: P3 = [Math.sin(t * 0.4) * size * 0.06, 0, (o.sea ? 7 * t : 0) + Math.cos(t * 0.5) * size * 0.05]; return { eye: around(at, 200 + t * 4, 66, D), look: at, fov: 15 - 4 * ease(t, 2.4, 4) }; };
    return c;
  }
  /** A satellite over the Earth, with the strip it looks at. */
  orbit(name: string, who: Who, o: { text: string; launch?: boolean }): Cut {
    const L = this.look(who, "space").look, c = newCut(name, 8, "space", { size: Math.max(L.len, L.span) * 0.5 + 1, text: o.text }), R = c.place.size, spin: Path = () => [0, 0, 0];
    this.put(c, who, spin, { pose: "space", nose: () => [0, -1, 0.35] });
    if (o.launch) { const from: P3 = [R * 6, -R * 7.4, -R * 16], to: P3 = [R * 9, R * 1.6, -R * 20], p: Path = (t) => { const f = clamp((t - 2.2) / 6); return add(mix(from, to, f * f), [0, 0, 0]); }; for (let t = 2.2; t < c.length; t += 0.05) c.puffs.push({ kind: "flash", t, life: 0.3, at: p(t), size: [R * 0.9, R * 0.5] }); c.trails.push({ at: p, from: 2.2, to: c.length, size: [R * 0.05, R * 0.4], life: 6, shade: 1, opacity: 0.8 }); c.lines.push({ from: spin, to: p, t0: 3.4, t1: c.length, r: R * 0.02, color: 0xff7a5c, kind: "dash" }); }
    else c.waves.push({ kind: "cone", at: spin, dir: (t) => unit([0.22 * Math.sin(t * 0.7), -1, -0.1]), t0: 0.6, t1: c.length, reach: R * 5, color: 0x9fe6c0, half: 8, every: 1 });
    c.cam = (t) => { const at: P3 = o.launch ? mix([0, 0, 0], [R * 2.4, -R * 1.2, -R * 5], ease(t, 1.6, 3.6)) : [0, -R * 0.35, 0]; return { eye: around([0, 0, 0], (o.launch ? -28 : 40) + t * 3, 24, R * (o.launch ? 6.4 : 5)), look: at, fov: 34 }; };
    return c;
  }

  // ---------------------------------------------------------------- on the move
  takeoff(name: string, who: Who, weapon: string | null, o: { text: string }): Cut {
    const c = newCut(name, 9, "apron", { sand: onSand(who.country), size: 130, text: o.text }), G = this.look(who, "ground", { weapon }).look, slow_ = slow(who.id), a = slow_ ? 7 : 11, up = 4.6, z = (t: number) => 0.5 * a * t * t - 60, h = (t: number) => (t < up ? 0 : 1.7 * (t - up) ** 2), p: Path = (t) => [0, -G.floor + h(t), z(t)], nose: Path = (t) => unit([0, 0.2 * ease(t, up - 0.7, up + 0.8), 1]), swap = up + 1.6;
    this.put(c, who, p, { pose: "ground", wish: { weapon }, nose, to: swap }); this.put(c, who, p, { pose: "air", wish: { weapon }, nose, from: swap });
    for (let t = 0; t < up; t += 0.05) c.puffs.push({ kind: "smoke", t, life: 1.6, at: [0, 0.8, z(t) - G.len * 0.6], v: [0, 0.8, -12], size: [0.8, 4], shade: 0.8, opacity: 0.1 });
    const D = Math.max(G.len, G.span) * 1.7; c.cam = (t) => { const at = p(t), k = ease(t, 0, 7), eye = around(at, 38 + 70 * k, 5, D * (1 + 0.7 * ease(t, 5, 9))); eye[1] = Math.max(1.6, Math.min(eye[1], 9 + D * 0.12)); return { eye, look: add(at, UP, G.len * 0.03), fov: 34 }; };
    c.sounds.push({ t: 0.1, kind: slow_ ? "prop" : "jet", at: p(1), size: 20 });
    return c;
  }
  /** Vehicles on the road. */
  drive(name: string, who: Who, n: number, o: { text: string }): Cut {
    const L = this.look(who, "road").look, foot = who.id.endsWith("-team") || L.scene === "sky" || who.id === "m777", c = newCut(name, 7.5, "field", { sand: onSand(who.country), size: Math.max(60, L.len * 5), text: o.text }), id: Who = foot ? { id: "@truck", country: who.country } : who, l = foot ? this.look(id).look : L, v = 13, p: Path = (t) => [0, -l.floor, v * t];
    for (let i = 0; i < clamp(n, 1, 4); i++) { const back = i * (l.len + 14), q: Path = (t) => add(p(t), [Math.sin(i * 2.1) * 1.2, 0, -back]); this.put(c, id, q, { pose: "road", nose: () => [0, 0, 1] }); for (let t = -2; t < c.length; t += 0.07) c.puffs.push({ kind: "smoke", t, life: 2.4 + 2 * this.r(), at: add(q(t), [(this.r() - 0.5) * 2.4, 0.5 + l.floor, -l.len * 0.35]), v: [(this.r() - 0.5) * 2, 0.7, -1], size: [0.8, 4.4], dust: onSand(who.country) ? 0.95 : 0.7, drag: 0.8, opacity: onSand(who.country) ? 0.3 : 0.12 }); }
    c.bushes = { out: 240, clear: 5, ahead: v * c.length };
    const D = l.len * (n > 1 ? 2.3 : 1.7); c.cam = (t) => { const f = t / c.length, at = add(p(t), [0, 1.2, n > 1 ? -l.len * 0.8 : 0]), eye = around(at, 46 - 34 * f, 8, D); eye[1] = Math.max(1.2, eye[1]); return { eye, look: at, fov: 34 }; };
    c.sounds.push({ t: 0.1, kind: "prop", at: p(0), size: 5 });
    return c;
  }
  sail(name: string, who: Who, o: { text: string; under?: boolean; mates?: readonly Who[]; heli?: boolean }): Cut {
    const under = !!o.under, L = this.look(who, under ? "under" : "sea").look, c = newCut(name, 9, under ? "deep" : "sea", { size: Math.max(90, L.len * 0.6), text: o.text }), y = under ? 80 : -L.floor, v = under ? 5 : 9, p: Path = (t) => [0, y, v * t];
    this.put(c, who, p, { pose: under ? "under" : "sea", nose: () => [0, 0, 1], wake: !under }); (o.mates ?? []).slice(0, 3).forEach((m, i) => { const l = this.look(m, "sea").look, s = i % 2 ? 1 : -1; this.put(c, m, (t) => add([0, -l.floor, v * t], [s * (L.len * 0.7 + 60 + i * 30), 0, -40 - i * 90]), { pose: "sea", nose: () => [0, 0, 1], wake: true }); });
    if (o.heli) { const q: Path = (t) => [-L.span * 0.5 - 14 - t * 2, 26 + t * 3, v * t - L.len * 0.34 + t * 2]; this.put(c, { id: "@helicopter", country: who.country }, q, { nose: () => unit([-0.25, -0.05, 1]) }); }
    const D = L.len * 1.02; c.cam = (t) => { const at = add(p(t), UP, under ? 0 : L.len * 0.05), eye = around(at, 52 - 5 * t, under ? 8 : 9, D); return { eye, look: at, fov: 34 }; };
    c.sounds.push({ t: 0.1, kind: "splash", at: p(0), size: 4 });
    return c;
  }
  /** Loads or people come out of a transport. */
  unload(name: string, who: Who, o: { text: string }): Cut {
    const c = newCut(name, 8, "apron", { sand: onSand(who.country), size: 110, text: o.text }), L = this.look(who, "ground", { weapon: null }).look, p: Path = () => [0, -L.floor, 0]; this.put(c, who, p, { pose: "ground", nose: () => [0, 0, 1] });
    for (let i = 0; i < 4; i++) { const z = (t: number) => -L.len * 0.42 - Math.max(0, t - i * 1.7) * 6; this.put(c, { id: "@truck", country: who.country }, (t) => [(i % 2 ? 1 : -1) * Math.min(6, Math.max(0, -z(t) - L.len * 0.6) * 0.3), 0, z(t)], { nose: () => [0, 0, -1], from: i * 1.7 }); }
    this.put(c, { id: "@dump", country: who.country }, () => [L.span * 0.42, 0, -L.len * 0.55], { nose: () => [0, 0, 1] });
    const D = Math.max(L.len, L.span) * 1.15; c.cam = (t) => { const at: P3 = [0, L.len * 0.05, -L.len * 0.3]; return { eye: around(at, 142 + t * 2, 11, D), look: at, fov: 34 }; };
    return c;
  }
}
