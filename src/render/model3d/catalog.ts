import * as THREE from "three";
import { EQUIPMENT_BY_ID, loadsFor } from "../../data";
import { makeAircraft, type Airframe } from "./aircraft";
import { AIRFRAMES, store } from "./airframes";
import { ARMOUR } from "./armour";
import { BIG } from "./bigplanes";
import { airCoat, landCoat, onSand, shipCoat, subCoat } from "./coats";
import { DRONES } from "./drones";
import { Kit, rowAt, smooth, type Built, type Mouth } from "./kit";
import { LAUNCHERS } from "./launchers";
import type { Scheme } from "./paint";
import { SHIPS, type ShipLook } from "./ships";
import { SATELLITES } from "./space";
import { hang, makeShot, shotOf } from "./weapons";

/**
 * Which detailed model belongs to which equipment, how it can be shown (in the air, on the ground, its launcher or
 * its missile), what it carries and how it is painted. Everything the 3D view of one item needs, in one place.
 */
/** Which drawing each aircraft and drone uses. */
const FRAME: Readonly<Record<string, string>> = {
  "f-35a": "f35", "f-35b": "f35b", "f-35c": "f35c", "f-22a": "f22", "su-57": "su57", "f-15e": "f15e", "f-15c": "f15", "f-15j": "f15", "mig-31bm": "mig31", "mig-31k": "mig31", "f-16": "f16", "f-16v": "f16", "f-16cj": "f16", "f-2a": "f16", "fa-50": "fa50", "fa-50ph": "fa50", "jf-17": "jf17", "fa-18ef": "f18e", "ea-18g": "f18e", "fa-18cd": "f18c", "f-ck-1": "fck1",
  "b-2a": "b2", "b-52h": "b52", "tu-95ms": "tu95", "b-1b": "b1", "tu-22m3": "tu22m", "tu-160": "tu160", "h-6k": "h6", rafale: "rafale", typhoon: "typhoon", gripen: "gripen", "j-10c": "j10", "tornado-ids": "tornado", "tornado-ecr": "tornado", "jh-7a": "jh7", "mirage-2000": "mirage2000", "mirage-2000-5": "mirage2000", "mirage-2000-9": "mirage2000", tejas: "tejas", "mirage-iii": "mirage3", "f-7pg": "f7", "f-14a": "f14", "mig-29": "mig29", "mig-29upg": "mig29", "mig-29k": "mig29", "su-24mk": "su24", jaguar: "jaguar", "f-4e": "f4", "su-25": "su25",
  "su-35s": "flanker", "su-27": "flanker", "j-11b": "flanker", "su-30sm": "flankerCanard", "su-30mki": "flankerCanard", "j-15": "flankerCanard", "j-16": "flanker2", "j-16d": "flanker2", "su-30mkk": "flanker2", "su-30mk2": "flanker2", "su-34": "su34", "j-20a": "j20",
  "kc-135r": "kc135", "rc-135": "rc135", "kc-46a": "kc46", "kc-767j": "kc46", "e-767": "e767", "c-17a": "c17", "y-20a": "y20", "yy-20a": "y20tanker", "il-78": "il78", "il-76": "il76", "c-130": "c130", "an-26": "an26", "y-8": "an12", "c-5m": "c5", "a330-mrtt": "a330", "e-3": "e3", "a-50": "a50", "a-50ei": "a50", "kj-500": "kj500", "e-2d": "e2", "e-2k": "e2", "saab-340-aew": "saab340", erieye: "saab2000", netra: "erj145", globaleye: "globaleye", "e-7a": "e7", "g550-eitam": "g550", "y-9jz": "y9jz", "u-2s": "u2", "p-8a": "p8", "il-20m": "il18", "p-1": "p1", "p-3c": "p3", "kq-200": "kq200",
  "mq-9a": "mq9", "hermes-900": "hermes900", "wing-loong-2": "wingloong", "shahed-129": "shahed129", "samad-3": "samad", orion: "orion", skystriker: "skystriker", akinci: "akinci", raybird: "raybird", "orlan-10": "orlan", "rq-4b": "rq4", "mq-4c": "rq4", "wz-7": "wz7", "heron-tp": "herontp", heron: "heron", "mohajer-6": "mohajer", "bayraktar-tb2": "tb2", tb2: "tb2", "bzk-005": "bzk005", "tb-001": "tb001", "fp-1": "fp1", "fp-2": "fp1", liutyi: "liutyi", "shahed-136": "shahed136", "geran-2": "shahed136", harop: "harop", "yiha-iii": "yiha", "shahed-238": "shahed238", "geran-5": "geran5",
};
export const frameOf = (id: string): Airframe | undefined => { const f = FRAME[id]; return f === undefined ? undefined : AIRFRAMES[f] ?? BIG[f] ?? DRONES[f]; };
/** Bombs and missiles of these aircraft are inside, where radar does not see them. */
const INSIDE: ReadonlySet<string> = new Set(["f-35a", "f-35b", "f-35c", "f-22a", "su-57", "b-2a", "b-1b", "tu-160", "j-20a", "tu-22m3"]);
/** Launchers, guns and radars that fold up for the road. */
const FIXED: ReadonlySet<string> = new Set(["voronezh-dm", "leshan-radar", "china-lpar", "aegis-ashore"]);
const FOLDS: ReadonlySet<string> = new Set(["k9", "krab", "pzh-2000", "m109", "msta-s", "akatsiya", "caesar", "sh-15", "bohdana"]);
const HOVERS: ReadonlySet<string> = new Set(["interceptor-drones", "fpv-team"]);

/** The ways one item can be shown; the first one is shown when it is opened. */
export type Pose = "air" | "ground" | "ready" | "road" | "missile" | "sea" | "under" | "space";
export const POSE_LABEL: Readonly<Record<Pose, string>> = { air: "In the air", ground: "On the ground", ready: "Ready to fire", road: "On the road", missile: "Missile", sea: "At the surface", under: "Under water", space: "In orbit" };
export function posesOf(id: string): readonly Pose[] {
  const e = EQUIPMENT_BY_ID.get(id);
  if (HOVERS.has(id)) return ["ground", "air"];
  if (FRAME[id]) return ["air", "ground"];
  if (SATELLITES[id]) return ["space"];
  if (SHIPS[id]) return e?.kind === "ship" && e.role === "submarine" ? ["sea", "under"] : ["sea"];
  if (LAUNCHERS[id]) return FIXED.has(id) ? ["ground"] : e?.kind === "radar" || !shotOf(id) ? ["ready", "road"] : ["ready", "road", "missile"];
  if (ARMOUR[id]) return FOLDS.has(id) ? ["ready", "road"] : [id === "m777" ? "ready" : "ground"];
  return e?.kind === "torpedo" ? ["under"] : ["missile"];
}
/** What can hang under this aircraft: every weapon with the number of a normal load. */
export const armsOf = (id: string): readonly { weapon: string; count: number }[] => (frameOf(id)?.pylons ? loadsFor(id).map((l) => ({ weapon: l.weapon, count: l.perAircraft.value })) : []);
export const armsInside = (id: string): boolean => INSIDE.has(id);

export interface Look {
  built: Built; len: number; span: number;
  scene: "sky" | "apron" | "field" | "sea" | "deep" | "space"; sand: boolean;
  /** Height of the ground or the water below the middle of the model. */ floor: number;
  /** False when length and width say nothing: soldiers, a building. */ sized: boolean;
  coat: Scheme; /** Size of the plates in the skin, and how clear the lines between them are. */ panel: number; lines: number;
  /** Where the country's mark is painted: middle, half size. */ marks: readonly { at: THREE.Vector3; size: number; on: "top" | "side" }[];
  /** Where its weapons leave it. */ mouths: readonly Mouth[];
  parked: NonNullable<ShipLook["parked"]>; /** The parked aircraft in one piece, once it was drawn. */ deck?: THREE.BufferGeometry; person: readonly [x: number, y: number, z: number];
}
export interface Wish { pose: Pose; /** Weapon to hang under the wings. */ weapon?: string | null; country: string; /** A missile whose motor does not burn (yet), a launcher whose missile has left. */ cold?: boolean; empty?: boolean }

export function lookOf(id: string, w: Wish): Look {
  const e = EQUIPMENT_BY_ID.get(id), base = { sized: true, sand: onSand(w.country), lines: 0.42, marks: [], mouths: [] as readonly Mouth[], parked: [], person: [0, 0, 0] as const };
  const frame = frameOf(id);
  if (frame) {
    const flying = w.pose !== "ground", m = makeAircraft(frame, { flying }), k = m.kit;
    extras(id, k);
    // The Growler's inner places are taken by its jamming pods.
    if (w.weapon && !INSIDE.has(id)) arm(k, id === "ea-18g" ? { ...frame, pylons: frame.pylons!.slice(1) } : frame, w.weapon, armsOf(id).find((a) => a.weapon === w.weapon)?.count ?? 2);
    const built = k.build();
    return { ...base, built, len: frame.len, span: frame.span, scene: flying ? "sky" : "apron", floor: frame.gear ? -m.stands : lowest(built), // without wheels it lies on its belly
      coat: airCoat(id, FRAME[id]!, w.country), panel: Math.max(0.4, Math.min(1.9, frame.len / 14)), lines: frame.len < 9 || /^(f35|f22|b2|j20|su57)/.test(FRAME[id]!) ? 0.18 : 0.42, marks: markPlaces(frame), person: [frame.span * 0.5 + 1.2, frame.len * 0.32, frame.gear ? -m.stands : lowest(built)] };
  }
  const sat = SATELLITES[id];
  if (sat) { const m = sat(); return { ...base, built: m.kit.build(), len: m.len, span: m.span, scene: "space", floor: 0, coat: { main: 0xffffff }, panel: 1, lines: 0 }; }
  const ship = SHIPS[id];
  if (ship) {
    const under = w.pose === "under", m = ship({ flying: under }), sub = m.water !== undefined;
    return { ...base, mouths: m.kit.mouths, built: m.kit.build(), len: m.len, span: m.span, scene: under ? "deep" : "sea", floor: sub && !under ? m.water! : 0, coat: sub ? subCoat(id) : shipCoat(id, w.country), panel: sub ? 1.1 : 3.2, lines: sub ? 0.22 : 0.16, parked: m.parked ?? [], person: m.person ?? [0, 0, 0] };
  }
  const shot = shotOf(id), machine = LAUNCHERS[id] ?? ARMOUR[id];
  if (machine && w.pose !== "missile") {
    const flying = w.pose === "air", m = machine({ flying, raised: w.pose === "ready", empty: !!w.empty }), big = FIXED.has(id);
    return { ...base, sized: !big && !HOVERS.has(id) && !id.endsWith("-team"), mouths: m.kit.mouths, built: m.kit.build(), len: m.len, span: m.span, scene: flying ? "sky" : "field", floor: 0, coat: landCoat(w.country), panel: 2, lines: 0, person: big ? [0, -6, 0] : [m.span / 2 + 1, m.len * 0.3, 0] };
  }
  if (!shot) throw new Error(`no model for ${id}`);
  const deep = e?.kind === "torpedo";
  return { ...base, built: makeShot(shot, { flying: !deep && !w.cold }).build(), len: shot.len, span: Math.max(shot.r * 2, (shot.wing?.[2] ?? 0) * 2), scene: deep ? "deep" : "sky", floor: 0, coat: { main: 0xffffff }, panel: 1, lines: 0 };
}

const lowest = (b: Built): number => { let y = 0; for (const g of b.values()) { g.computeBoundingBox(); y = Math.min(y, g.boundingBox!.min.y); } return y; };

/** What only this version of a type carries: jamming pods, fuel tanks. */
function extras(id: string, k: Kit): void {
  if (id === "ea-18g") { for (const x of [2.9, 0]) { store(k, x, 10.6, x ? -0.28 : -1.35, 4.7, 0.33, { hang: x ? 0.3 : 0.2, color: 0xd6d9da }); for (const s of x ? [1, -1] : [1]) k.bar("metal", [x * s, 8.2, x ? -0.28 : -1.35], [x * s, 8.0, x ? -0.28 : -1.35], 0.05); } store(k, 6.6, 11.4, 0.16, 3.2, 0.13, { color: 0xc4c8c9 }); }
  if (id === "mq-9a") store(k, 1.9, 4.9, -0.2, 3.0, 0.24, { hang: 0.3, color: 0xe2e4e4 });
  if (id === "j-16d") store(k, 7.35, 13.4, 0.1, 4, 0.2, { color: 0xc4c8c9 });
}
/** Hangs a normal load on the pylons: in pairs, in racks where one place carries several. */
function arm(k: Kit, f: Airframe, weapon: string, count: number): void {
  const s = shotOf(weapon), pairs = (f.pylons ?? []).filter((p) => p[0] > 0.01), mid = (f.pylons ?? []).find((p) => p[0] <= 0.01), body = smooth(f.body, 6);
  if (!s) return;
  const half = s.r * (s.box?.[1] ?? 1), under = (x: number, y: number, z: number, drop: number) => {
    k.box("paint", [0.11, Math.min(2.2, s.len * 0.4), drop + 0.06], [x, y, z - drop], { edge: 0.02, color: 0xdedede });
    hang(k, weapon, x, y, z - drop - half);
  };
  if (count === 1 || !pairs.length) { const y = mid?.[1] ?? pairs[0]?.[1] ?? f.len * 0.55, r = rowAt(body, y); under(0, y, mid?.[2] ?? r[5] - r[3] + 0.05, 0.12); return; }
  const each = Math.ceil(count / 2 / pairs.length), used = Math.min(pairs.length, Math.ceil(count / 2));
  pairs.slice(0, used).forEach(([x, y, z]) => {
    const n = Math.min(6, count / 2 <= pairs.length ? 1 : each), row = n > 3 ? 2 : 1, wide = n / row;
    for (const side of [1, -1]) for (let i = 0; i < n; i++) {
      const c = i % wide, along = row > 1 ? (Math.floor(i / wide) - 0.5) * (s.len + 0.2) : 0;
      // One, two side by side, or a triangle of three.
      const [dx, dz] = wide === 1 ? [0, 0] : wide === 2 ? [(c - 0.5) * (s.r * 2.5 + 0.08), 0.02] : ([[-1.35, 0.5], [1.35, 0.5], [0, -1.3]] as const)[c]!.map((v) => v * s.r) as [number, number];
      if (n === 1) under(x * side, y, z, 0.24); else { if (!c) k.box("paint", [0.3, Math.min(3, s.len * 0.7), 0.24], [x * side, y + along, z - 0.36], { edge: 0.04, color: 0xdedede }); hang(k, weapon, x * side + dx * side, y + along, z - 0.36 - half * 1.2 + dz); }
    }
  });
}
/** On both wings, and on the tail or the side of the body. */
function markPlaces(f: Airframe): Look["marks"] {
  const out: { at: THREE.Vector3; size: number; on: "top" | "side" }[] = [], wing = f.wings?.[0], a = wing?.[0], b = wing?.[wing.length - 1];
  if (a && b && f.span > 5) { const t = 0.62, front = a[2] + (b[2] - a[2]) * t, back = a[3] + (b[3] - a[3]) * t, x = a[0] + (b[0] - a[0]) * t, size = Math.min(1.5, (back - front) * 0.24); for (const s of [1, -1]) out.push({ at: new THREE.Vector3(x * s, a[1] + (b[1] - a[1]) * t, f.len / 2 - (front + (back - front) * 0.42)), size, on: "top" }); }
  const fin = f.fins?.[0], p = fin?.[0], q = fin?.[fin.length - 1];
  if (p && q && f.span > 5) { const t = 0.58, front = p[2] + (q[2] - p[2]) * t, back = p[3] + (q[3] - p[3]) * t, x = p[0] + (q[0] - p[0]) * t, size = Math.min(1.1, (back - front) * 0.26); for (const s of p[0] ? [1, -1] : [1]) out.push({ at: new THREE.Vector3(x * s, p[1] + (q[1] - p[1]) * t, f.len / 2 - (front + (back - front) * 0.4)), size, on: "side" }); }
  return out;
}
