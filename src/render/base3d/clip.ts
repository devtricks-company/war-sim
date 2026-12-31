import { EQUIPMENT_BY_ID } from "../../data";
import { RADIO_LINES, type RadioCall } from "../../audio/radio-lines";
import { distanceM, missionAt, type LatLon, type Mission } from "../../sim";
import { designOf } from "../icons";
import { seeded } from "./fx";

/**
 * A clip: the last seconds of an attack on one base and the defence of it, as a timetable in real seconds.
 * It is made from what the war itself decided and wrote down, missile by missile: which ones were shot down,
 * by what and with how many interceptors, how many got through, how many hit, and which part of the base.
 * The only things made up are the exact second and the exact spot. This file draws nothing.
 */
export type Look = "ballistic" | "hypersonic" | "cruise" | "skimmer" | "drone" | "bomb" | "arm" | "rocket" | "torpedo";
export type Fate = "hit" | "miss" | "down";
export interface ClipThreat {
  equipment: string; look: Look;
  /** Where it comes from, degrees from north. */
  bearing: number;
  /** When it arrives, or would have. */
  t: number;
  fate: Fate;
  /** Part of the base it hits. */
  part: string | null;
  /** How big its blast is, metres. */
  blast: number;
  /** When an interceptor destroys it. */
  downAt: number;
}
export interface ClipShot {
  equipment: string; layer: string; threat: number; hit: boolean;
  launch: number; meet: number;
  /** Where it was fired from, metres east and north of the base; null: a battery at the base itself. */
  from: readonly [number, number] | null;
  how: "missile" | "gun" | "laser" | "fighter";
}
export interface ClipLine { t: number; text: string; call?: RadioCall; take?: number }
export interface Clip {
  id: string;
  title: string;
  /** Seconds it lasts. */
  length: number;
  /** Our own strike on the enemy (true) or an attack on us. */
  own: boolean;
  threats: ClipThreat[];
  shots: ClipShot[];
  /** Aircraft that drop their bombs from high above. */
  flyers: { equipment: string; count: number; bearing: number; t: number }[];
  lines: ClipLine[];
  /** What really happened, in one line. */
  result: string;
  /** Said when not every weapon is drawn. */
  note: string | null;
}

export const CLIP = {
  maxThreats: 48, maxShots: 72,
  /** Attacks on the same base this close together are shown as one. */
  togetherS: 600,
  leadS: 13, leadUndefendedS: 9, afterS: 10,
  /** Metres per second at the end, and how steep it comes down (degrees). */
  move: { ballistic: [1500, 58], hypersonic: [1700, 32], cruise: [240, 0], skimmer: [270, 0], drone: [55, 0], bomb: [270, 52], arm: [650, 34], rocket: [430, 24], torpedo: [26, 0] } as Record<Look, readonly [number, number]>,
  /** How long before it arrives each layer meets a threat: fast ones, and slow ones. */
  before: { fast: { fighter: 11, exo: 12, upper: 10, medium: 7.5, short: 4.2, point: 2 }, slow: { fighter: 13, exo: 14, upper: 12, medium: 9.5, short: 6.5, point: 3.2 } } as Record<"fast" | "slow", Record<string, number>>,
  interceptorMs: 1800, farthestM: 26_000,
} as const;

const GUNS = /phalanx|ciws|c-ram|cram|centurion|goalkeeper|gepard|skyshield|zsu|ak-630|kashtan|type-730|type-1130|korkut/i, LASERS = /laser|iron-beam|helios/i;
const FAST = new Set<Look>(["ballistic", "hypersonic", "bomb", "arm", "rocket"]);

export function lookOf(id: string, atSea = false): Look {
  const e = EQUIPMENT_BY_ID.get(id);
  if (e?.kind === "torpedo") return "torpedo";
  if (e?.kind === "drone") return "drone";
  const key = designOf(id).key;
  if (key === "bomb") return "bomb";
  if (key === "arm" || (e?.kind === "missile" && e.target === "radar")) return "arm";
  const threat = e?.kind === "missile" ? e.threat : "cruise";
  if (threat === "ballistic" || threat === "hypersonic" || threat === "drone" || threat === "rocket") return threat;
  return atSea ? "skimmer" : "cruise";
}
/** Metres across of the blast of a weapon. */
export function blastOf(id: string): number {
  const e = EQUIPMENT_BY_ID.get(id), kg = e && "warheadKg" in e && e.warheadKg ? e.warheadKg.value : 200;
  return Math.min(34, Math.max(7, 2.9 * Math.cbrt(kg)));
}
/** Where a weapon is `left` seconds before it arrives: metres east, up and north of the point it aims at. */
export function threatOffset(look: Look, bearing: number, left: number): [number, number, number] {
  const [v, dive] = CLIP.move[look], b = (bearing * Math.PI) / 180, d = (dive * Math.PI) / 180, s = v * left;
  if (dive) return [Math.sin(b) * Math.cos(d) * s, Math.sin(d) * s, Math.cos(b) * Math.cos(d) * s];
  // Low flyers come in level and tip over only at the very end.
  const high = look === "torpedo" ? -3 : look === "skimmer" ? 7 : look === "drone" ? 210 : 55, tip = look === "drone" ? 430 : look === "cruise" ? 420 : 60;
  const up = look === "torpedo" ? high : high * Math.min(1, (s / tip)) ** 1.15;
  return [Math.sin(b) * s, up, Math.cos(b) * s];
}
const bearingOf = (from: LatLon, to: LatLon) => { const k = Math.cos((to.lat * Math.PI) / 180); let dl = from.lon - to.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; return ((Math.atan2(dl * k, from.lat - to.lat) * 180) / Math.PI + 360) % 360; };
export const eastNorth = (from: LatLon, at: LatLon): [number, number] => { const k = Math.cos((at.lat * Math.PI) / 180); let dl = from.lon - at.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; return [dl * k * 111_320, (from.lat - at.lat) * 111_320]; };
const arrival = (m: Mission) => m.arriveS[m.targetIndex]!;
const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** One salvo as the war decided it. `mission` is the one in the results, `child` the stand-off weapons that flew on from it. */
export interface Salvo { mission: Mission; child?: Mission | undefined }

export interface ClipInput {
  salvos: readonly Salvo[];
  /** Middle of what is struck. */
  at: LatLon;
  atSea: boolean;
  own: boolean;
  title: string;
}

/** Makes the timetable. Null when there is nothing to see: nothing arrived and nothing was fired. */
export function makeClip({ salvos, at, atSea, own, title }: ClipInput): Clip | null {
  const list = [...salvos].filter((s) => s.mission.aim && s.mission.result !== null).sort((a, b) => arrival(a.mission) - arrival(b.mission) || a.mission.id.localeCompare(b.mission.id));
  if (!list.length) return null;
  const r = seeded(hash(list.map((s) => s.mission.id).join("|")));
  interface Raw { equipment: string; look: Look; bearing: number; order: number; fate: Fate; part: string | null; shots: { equipment: string; layer: string; fired: number; hit: boolean; from: readonly [number, number] | null }[] }
  const raw: Raw[] = [], flyers: { equipment: string; count: number; bearing: number; order: number }[] = [];
  let total = 0, failed = 0;
  list.forEach(({ mission: m, child }, k) => {
    const x = child?.intercepts ?? m.intercepts, aim = m.aim!, weapon = child?.equipment ?? (m.kind === "missile" ? m.equipment : aim.weapon), look = lookOf(weapon, atSea);
    const n = Math.max(1, x?.weapons ?? child?.count ?? (m.kind === "missile" ? m.count : aim.weapons)), track = child ?? m, end = arrival(track);
    const from = missionAt(track, end - Math.min(90, (end - track.leaveS[0]!) * 0.5)).position, bearing = distanceM(from, aim.pos) > 50 ? bearingOf(from, aim.pos) : r() * 360;
    if (m.kind === "flight" && !child && look !== "torpedo") flyers.push({ equipment: m.equipment, count: Math.min(4, m.count), bearing, order: k });
    total += n; failed += x?.failed.length ?? 0;
    const mine: Raw[] = [];
    for (let i = 0; i < n; i++) if (!x?.failed.includes(i)) mine.push({ equipment: weapon, look, bearing: bearing + (r() - 0.5) * (look === "ballistic" ? 5 : 14), order: k + i / n, fate: "miss", part: null, shots: [] });
    const index = Array.from({ length: n }, (_, i) => i).filter((i) => !x?.failed.includes(i));
    for (const g of x?.groups ?? []) {
      const e = eastNorth(g.from, at), away = Math.hypot(...e);
      // Where the enemy's batteries stand is not ours to know: their interceptors come from somewhere out of sight.
      const place: readonly [number, number] | null = own ? (() => { const a = (hash(g.key) % 360) * (Math.PI / 180); return [Math.sin(a) * 5200, Math.cos(a) * 5200] as const; })() : away < 3500 ? null : [e[0] * Math.min(1, CLIP.farthestM / away), e[1] * Math.min(1, CLIP.farthestM / away)];
      for (const s of g.shots) { const t = mine[index.indexOf(s.threat)]; if (t) { t.shots.push({ equipment: g.equipment, layer: g.layer, fired: s.fired, hit: s.hit, from: place }); if (s.hit) t.fate = "down"; } }
    }
    // What got through: as many hit as the report says, on the parts it names.
    const through = mine.filter((t) => t.fate !== "down"), parts = (m.report?.parts ?? []).flatMap((p) => Array.from({ length: Math.max(1, Math.round(p.hits)) }, () => p.name)), hits = m.report ? Math.min(through.length, Math.max(parts.length, m.report.hits)) : 0;
    [...through].map((t) => [r(), t] as const).sort((a, b) => a[0] - b[0]).slice(0, hits).forEach(([, t], i) => { t.fate = "hit"; t.part = parts.length ? parts[i % parts.length]! : null; });
    raw.push(...mine);
  });
  // Too many to tell apart: draw a share of each salvo's hits, misses and interceptions, and at least one of each.
  let shown = raw;
  if (raw.length > CLIP.maxThreats) {
    const keep = CLIP.maxThreats / raw.length, seen = new Map<string, number>();
    shown = raw.filter((t) => { const key = `${t.fate}|${t.equipment}`, n = seen.get(key) ?? 0; seen.set(key, n + 1); return Math.floor((n + 1) * keep) > Math.floor(n * keep) || n === 0; });
  }
  shown.sort((a, b) => a.order - b.order);
  // Time enough to see the first interceptors leave, also those that meet a missile far out.
  const farOut = Math.max(0, ...shown.flatMap((t) => t.shots.map((s) => CLIP.before[FAST.has(t.look) ? "fast" : "slow"][s.layer] ?? 5))), lead = farOut ? Math.max(CLIP.leadS, farOut + 6.5) : CLIP.leadUndefendedS;
  const spreadS = shown.length > 1 ? Math.min(17, 1.7 * Math.sqrt(shown.length) + (list.length - 1) * 1.2) : 0;
  const threats: ClipThreat[] = [], shots: ClipShot[] = [];
  shown.forEach((t, i) => {
    const when = lead + (shown.length > 1 ? (i / (shown.length - 1)) * spreadS : 0) + (r() - 0.5) * 0.5;
    const speedy = FAST.has(t.look) ? "fast" : "slow", threat = threats.length;
    let last = -99, downAt = Infinity;
    for (const s of t.shots) {
      let meet = when - (CLIP.before[speedy][s.layer] ?? 5) + (r() - 0.5) * 0.8;
      meet = Math.min(when - 0.7, Math.max(meet, last + 0.7));
      last = meet;
      const p = threatOffset(t.look, t.bearing, when - meet), o = s.from ?? [0, 0], far = Math.hypot(p[0] - o[0], p[1], p[2] - o[1]);
      const how: ClipShot["how"] = s.layer === "fighter" ? "fighter" : GUNS.test(s.equipment) ? "gun" : LASERS.test(s.equipment) ? "laser" : "missile";
      const flight = how === "gun" ? 0.8 : how === "laser" ? 1.6 : Math.min(6, Math.max(1.3, (how === "fighter" ? Math.min(far, 9000) : far) / CLIP.interceptorMs + 0.9));
      if (s.hit) downAt = meet;
      if (shots.length < CLIP.maxShots) for (let k = 0; k < Math.min(4, s.fired) && shots.length < CLIP.maxShots; k++) shots.push({ equipment: s.equipment, layer: s.layer, threat, hit: s.hit && k === Math.min(4, s.fired) - 1, launch: Math.max(0.4, meet - flight - (Math.min(4, s.fired) - 1 - k) * 0.35), meet, from: s.from, how });
    }
    threats.push({ equipment: t.equipment, look: t.look, bearing: ((t.bearing % 360) + 360) % 360, t: when, fate: t.fate, part: t.part, blast: blastOf(t.equipment), downAt });
  });
  const last = Math.max(lead, ...threats.map((t) => (t.fate === "down" ? t.downAt : t.t)));
  const result = list.length === 1 ? list[0]!.mission.result ?? "" : `${total} weapons came in. ${raw.filter((t) => t.fate === "down").length} shot down, ${raw.filter((t) => t.fate === "hit").length} hit, ${raw.filter((t) => t.fate === "miss").length} missed${failed ? `, ${failed} failed on the way` : ""}.`;
  const clip: Clip = {
    id: list.map((s) => s.mission.id).join("+"), title, length: Math.max(last + CLIP.afterS, ...threats.map((t) => t.t + 0.1)), own, threats, shots,
    flyers: flyers.map((f) => ({ equipment: f.equipment, count: f.count, bearing: f.bearing, t: Math.max(3, lead - 7 + f.order * 1.5) })),
    lines: [], result, note: threats.length < raw.length ? `${threats.length} of ${raw.length} weapons are drawn.` : null,
  };
  clip.lines = radioFor(clip, atSea, r);
  return clip;
}

/** Radio calls that fit what happens. They never talk over each other; one that would come too late is left out. */
function radioFor(c: Clip, atSea: boolean, r: () => number): ClipLine[] {
  const want: { t: number; call: RadioCall; late: number }[] = [], add = (t: number, call: RadioCall, late = 1.6) => want.push({ t, call, late });
  const look = c.threats[0]?.look, hits = c.threats.filter((t) => t.fate === "hit"), through = c.threats.filter((t) => t.fate !== "down"), kills = c.threats.filter((t) => t.fate === "down").map((t) => t.downAt).sort((a, b) => a - b);
  const firstHit = Math.min(...hits.map((t) => t.t)), lastHit = Math.max(...hits.map((t) => t.t)), end = c.length - CLIP.afterS;
  if (!c.own) {
    add(0.5, look === "torpedo" ? "torpedo" : c.flyers.length ? "aircraft" : look === "ballistic" || look === "hypersonic" ? "ballistic" : look === "drone" ? "drone" : look === "rocket" ? "boats" : "cruise");
    if (c.shots.length) add(Math.max(4.4, Math.min(...c.shots.map((s) => s.launch))), "engage", 3);
    if (kills.length) add(kills[0]! + 0.7, "splash", 4);
    if (kills.length > 5) add(kills[Math.floor(kills.length / 2)]! + 1.2, "splash", 3);
    if (hits.length && c.shots.length) add(firstHit - 3.3, "leaker", 1.3);
    if (hits.length) add(lastHit + 1.6, atSea ? "shiphit" : "impact", 3);
    add(end + (hits.length ? 5.8 : 2), !through.length && kills.length ? "allstopped" : "clear", 4);
  } else {
    if (hits.length) add(lastHit + 1.8, "hit", 3);
    else if (through.length) add(Math.max(...through.map((t) => t.t)) + 1.8, "miss", 3);
    else if (kills.length) add(end + 1.8, "stopped", 3);
  }
  const out: ClipLine[] = [];
  let free = 0;
  for (const w of want.sort((a, b) => a.t - b.t)) {
    const takes = RADIO_LINES[w.call], take = Math.floor(r() * takes.length), l = takes[take]!, t = Math.max(w.t, free);
    if (t > w.t + w.late) continue;
    out.push({ t, text: l[2], call: w.call, take });
    free = t + l[1] + 0.35;
  }
  return out;
}

/** What to play for a mission in the results: it, and what else hit the same place within ten minutes. */
export function togetherWith(m: Mission, all: readonly Mission[]): Salvo[] {
  const same = all.filter((x) => x.result !== null && x.aim && !x.parent && !x.cargo && x.side === m.side && x.aim.targetId === m.aim?.targetId && Math.abs(arrival(x) - arrival(m)) <= CLIP.togetherS && !x.cancelled);
  return (same.includes(m) ? same : [m, ...same]).map((x) => ({ mission: x, child: all.find((c) => c.parent === x.id) }));
}
