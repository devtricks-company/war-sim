import { EQUIPMENT, EQUIPMENT_BY_ID, isControlled, isPodMissile, loadsFor, PHOTOS, type Equipment, type Photo, type WarSetup } from "../data";
import { bringable, depotAt, isSiteStore, isTransport, magazinesAt, batteryLoad, perAircraft, sendProblem, unitsAt, weaponKg, type Arrival, type SideOf, type World } from "../sim";
import { SAME_PLACE_M, keyFact } from "./baseView";
import { inverse } from "../shared";

/**
 * What can be brought to a base, for the window "Bring equipment": one entry for each type of aircraft, battery, launcher,
 * ship or missile, with the bases it can come from, and the search over them. Only reads the world.
 */

export const BRING_GROUPS = ["combat", "support", "drones", "air-defence", "launchers", "army", "ships", "missiles"] as const;
export type BringGroup = (typeof BRING_GROUPS)[number];
export const GROUP_NAME: Record<BringGroup, string> = {
  combat: "Fighters and bombers", support: "Support aircraft", drones: "Drones", "air-defence": "Air defence", launchers: "Launchers", army: "Army", ships: "Ships", missiles: "Missiles and bombs",
};

/** One unit at another base, soonest first, with how many of it are suggested. */
export interface UnitSource { kind: "unit"; key: string; base: string; country: string; free: number; suggest: number; arrival: Arrival }
/** Missiles or bombs in the store of another base. */
export interface StoreSource { kind: "store"; key: string; base: string; country: string; free: number; suggest: number }
export type Source = UnitSource | StoreSource;

export interface BringItem {
  /** "f-35a" for units, "store:thaad" for missiles and bombs. */
  key: string;
  equipment: string;
  name: string;
  group: BringGroup;
  fact: string;
  photo: Photo | null;
  /** How many can come, from all bases together. */
  free: number;
  sources: Source[];
  /** Already at this base, and on the way to it. */
  here: number;
  coming: number;
  /** When the first can be there; null for missiles, where the way is worked out once they are picked. */
  soonestS: number | null;
  /** Nothing of it can come now: why. */
  blocked: string | null;
  /** All the words it can be found by. */
  words: string;
}

/** Other words players use for the same thing. */
const ALSO: Record<string, string> = {
  fighter: "fighter jet plane air superiority", strike: "fighter jet plane strike attack bomb", bomber: "bomber plane", tanker: "tanker refuel refuelling fuel plane",
  awacs: "awacs radar plane early warning", sigint: "listening spy plane signals", maritime: "sea patrol submarine hunter plane", "electronic-attack": "jammer jamming electronic warfare plane",
  isr: "spy recon reconnaissance surveillance", "isr-strike": "armed drone uav recon spy", transport: "cargo transport airlift plane", "one-way-attack": "attack drone kamikaze suicide uav",
  "early-warning": "radar early warning", "fire-control": "radar", tank: "tank armour", vehicle: "armoured vehicle ifv apc", artillery: "artillery howitzer gun", infantry: "infantry soldiers troops anti-tank",
  submarine: "submarine sub", carrier: "aircraft carrier", amphibious: "amphibious landing ship",
};
const STEALTH = new Set(["f-35a", "f-35b", "f-35c", "f-22a", "f-22", "b-2a", "b-2", "j-20a", "su-57"]);

function alsoOf(e: Equipment): string {
  const role = "role" in e ? ALSO[e.role] ?? "" : "";
  const kind = e.kind === "air-defence" ? `air defence sam anti-air missile battery ${e.layer === "upper" || e.layer === "exo" ? "ballistic missile defence" : ""}`
    : e.kind === "launcher" ? "rocket launcher artillery mlrs" : e.kind === "drone" ? "drone uav" : e.kind === "missile" ? "missile bomb" : e.kind;
  return `${role} ${kind}${STEALTH.has(e.id) ? " stealth" : ""}`;
}

function groupOf(e: Equipment): BringGroup {
  switch (e.kind) {
    case "aircraft": return e.role === "fighter" || e.role === "strike" || e.role === "bomber" ? "combat" : "support";
    case "drone": return e.role === "one-way-attack" ? "launchers" : "drones";
    case "air-defence":
    case "radar": return "air-defence";
    case "ship": return "ships";
    case "ground": return "army";
    default: return "launchers";
  }
}

/** A squadron, one battery, one battery of launchers, one ship: the number suggested first. */
function firstCount(e: Equipment, most: number): number {
  const usual = e.kind === "aircraft" ? (e.role === "fighter" || e.role === "strike" ? 24 : e.role === "bomber" ? 6 : 4) : e.kind === "drone" && e.role !== "one-way-attack" ? 4
    : e.kind === "air-defence" || e.kind === "radar" || e.kind === "ship" ? 1 : e.kind === "ground" ? most : 9;
  return Math.max(1, Math.min(most, usual));
}

/** What the batteries or launchers here still have room for, but at most half of what the other base holds; bombs: one aircraft full. */
function firstLoad(w: World, baseId: string, country: string, weapon: string, have: number): number {
  if (!isSiteStore(weapon)) {
    const per = Math.max(0, ...Object.values(w.deployment.units).flatMap((u) => (u.country === country && isTransport(u) ? [perAircraft(u, weapon)] : [])));
    return Math.max(1, Math.min(have, per || have));
  }
  const at = magazinesAt(w, baseId).filter((r) => r.weapon === weapon);
  const pod = isPodMissile(weapon) ? batteryLoad(weapon) : 1;
  const crews = at.reduce((n, r) => n + r.batteries + r.inbound, 0);
  const room = at.reduce((n, r) => n + batteryLoad(weapon) * (r.batteries + r.inbound) - (r.left ?? 0), 0);
  const enough = room > 0 ? room : isPodMissile(weapon) ? 4 * pod * Math.max(1, crews) : have;
  return Math.max(1, Math.min(have, Math.ceil(Math.min(Math.floor(have / 2), enough) / pod) * pod));
}

/** Everything of the countries you command that could be brought to this base, one entry for each type, and what cannot come with the reason. */
export function bringItems(w: World, setup: WarSetup, baseId: string, sideOf: SideOf): BringItem[] {
  const d = w.deployment, to = d.bases[baseId];
  if (!to) return [];
  const mine = (iso: string) => isControlled(setup, d.countries[iso]?.mapId ?? "");
  const items = new Map<string, BringItem & { places: Set<string> }>();
  const { here, inbound } = unitsAt(d, baseId);
  const item = (key: string, e: Equipment, group: BringGroup, name: string) => {
    let x = items.get(key);
    if (!x) items.set(key, x = { key, equipment: e.id, name, group, fact: keyFact(e), photo: PHOTOS[e.id] ?? null, free: 0, sources: [], here: 0, coming: 0, soonestS: null, blocked: null, words: "", places: new Set([name, e.id, alsoOf(e), GROUP_NAME[group]]) });
    return x;
  };
  const place = (x: { places: Set<string> }, base: string, country: string, unit = "") => { x.places.add(`${(d.bases[base]?.name ?? "").replace(/ \(.*\)$/, "")} ${d.countries[country]?.name ?? ""} ${unit}`); };

  const { can, cannot } = bringable(w, baseId, sideOf, (u) => isControlled(setup, u.mapId));
  for (const a of can) {
    const e = EQUIPMENT_BY_ID.get(a.unit.equipment);
    if (!e) continue;
    const x = item(e.id, e, groupOf(e), e.name);
    x.free += a.free;
    x.soonestS = Math.min(x.soonestS ?? Infinity, a.arriveS);
    x.sources.push({ kind: "unit", key: a.unit.id, base: a.from, country: a.unit.country, free: a.free, suggest: firstCount(e, a.count), arrival: a });
    place(x, a.from, a.unit.country, a.unit.name);
  }
  for (const { unit: u, why } of cannot) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (!e) continue;
    const x = item(e.id, e, groupOf(e), e.name);
    if (!x.sources.length) x.blocked ??= why;
    place(x, u.base, u.country, u.name);
  }
  for (const [base, by] of Object.entries(w.depots)) {
    const from = d.bases[base];
    if (base === baseId || !from) continue;
    for (const [country, ws] of Object.entries(by)) {
      if (!mine(country)) continue;
      for (const [weapon, have] of Object.entries(ws)) {
        const e = EQUIPMENT_BY_ID.get(weapon), site = isSiteStore(weapon);
        if (!e || have < 1 || (!site && !weaponKg(weapon))) continue;
        const x = item(`store:${weapon}`, e, "missiles", e.kind === "air-defence" ? `${e.name} missiles` : e.name);
        const why = site ? sendProblem(w, { country, from: base, to: baseId, weapon, amount: 1 }, sideOf)
          : to.atSea || to.kind !== "air" ? "Bombs and missiles for aircraft come with cargo aircraft, which land only at an air base."
          : from.atSea || from.kind !== "air" ? `They lie at ${from.name}, where cargo aircraft cannot land.` : null;
        place(x, base, country);
        if (why) { if (!x.sources.length) x.blocked ??= why; continue; }
        x.free += have;
        x.sources.push({ kind: "store", key: `${country}|${base}`, base, country, free: have, suggest: firstLoad(w, baseId, country, weapon, have) });
      }
    }
  }

  for (const x of items.values()) {
    if (x.sources.length) x.blocked = null;
    if (x.group === "missiles") {
      x.here = Object.keys(w.depots[baseId] ?? {}).reduce((n, c) => n + depotAt(w, baseId, c, x.equipment), 0);
      // Nearest first; the way there is worked out for those that are shown.
      const far = (s: Source) => { const b = d.bases[s.base]!; return Math.hypot(b.lat - to.lat, (((b.lon - to.lon + 540) % 360) - 180) * 0.8); };
      x.sources.sort((a, b) => far(a) - far(b) || b.free - a.free);
    } else {
      const same = (u: { equipment: string }) => u.equipment === x.equipment;
      x.here = here.filter(same).reduce((n, u) => n + u.count, 0);
      x.coming = inbound.filter(same).reduce((n, u) => n + u.count, 0);
    }
    x.words = plain([...x.places].join(" "));
  }
  return [...items.values()].map(({ places: _, ...x }) => x).sort((a, b) =>
    BRING_GROUPS.indexOf(a.group) - BRING_GROUPS.indexOf(b.group) || (a.soonestS ?? 0) - (b.soonestS ?? 0) || b.free - a.free || a.name.localeCompare(b.name));
}

/** Lower case, without accents, British spelling: "Air Defense" finds "air defence", "F35" finds "F-35A". */
export function plain(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/defense/g, "defence").replace(/armor/g, "armour").replace(/(?<=[a-z0-9])[-'./]+(?=[a-z0-9])/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
const close = (s: string) => s.replace(/ /g, "");

/** How well an entry fits what was typed: 0 is best, null not at all. The name counts more than the bases and countries it stands at. */
function fit(x: Pick<BringItem, "name" | "words">, q: string): number | null {
  const name = plain(x.name), tight = close(q);
  if (close(name).startsWith(tight)) return 0;
  const words = name.split(" ");
  if (words.some((w) => w.startsWith(tight))) return 1;
  if (tight.length > 2 && close(name).includes(tight)) return 2;
  const all = x.words.split(" ");
  // A plural finds the singular: "tankers", "drones", "batteries".
  const has = (list: readonly string[], t: string) => list.some((w) => w.startsWith(t) || (t.length > 3 && (w.includes(t) || w === t.replace(/ies$/, "y") || w === t.replace(/e?s$/, "") || w === t.replace(/s$/, ""))));
  const parts = q.split(" ");
  if (parts.every((t) => has(words, t))) return 3;
  return parts.every((t) => has(all, t)) ? 4 : null;
}

/** Letters to change, add, leave out or swap to get from one word to the start of another. */
function typos(a: string, b: string): number {
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let n = Math.min(one[j]! + 1, row[j - 1]! + 1, one[j - 1]! + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, two[j - 2]! + 1);
      row.push(n);
    }
    two = one; one = row;
  }
  return Math.min(...one.slice(Math.max(0, a.length - 2)));
}

/** The entries that fit the text, best first. With none, those that fit but for a typing mistake ("patroit"). */
export function searchItems<T extends Pick<BringItem, "name" | "words">>(items: readonly T[], text: string): { list: T[]; guessed: boolean } {
  const q = plain(text);
  if (!q) return { list: [...items], guessed: false };
  const rank = (f: (x: T) => number | null) => items.flatMap((x, i) => { const n = f(x); return n === null ? [] : [{ x, n, i }]; }).sort((a, b) => a.n - b.n || a.i - b.i).map((r) => r.x);
  const list = rank((x) => fit(x, q));
  if (list.length) return { list, guessed: false };
  const near = rank((x) => {
    const words = plain(x.name).split(" ");
    let sum = 0;
    for (const t of q.split(" ")) {
      const n = t.length < 4 ? (words.some((w) => w.startsWith(t)) ? 0 : 9) : Math.min(...words.map((w) => (w.length < 4 ? 9 : typos(t, w))));
      if (n > (t.length > 6 ? 2 : 1)) return null;
      sum += n;
    }
    return sum;
  });
  return { list: near, guessed: near.length > 0 };
}

/** Equipment in the catalogue that fits the text but that none of your countries has: so the window can say so. */
export function notYours(items: readonly BringItem[], text: string): string | null {
  const have = new Set(items.map((x) => x.equipment)), q = plain(text);
  if (q.length < 2) return null;
  return EQUIPMENT.find((e) => !have.has(e.id) && e.kind !== "satellite" && e.kind !== "warning-satellite" && close(plain(e.name)).includes(close(q)))?.name ?? null;
}

/** The bombs and missiles an aircraft type can carry, with how many this country keeps at the base: aircraft load only what their own base holds. */
export function weaponsAtBase(w: World, baseId: string, equipment: string, country: string): { weapon: string; name: string; here: number }[] {
  const b = w.deployment.bases[baseId];
  if (!b || b.atSea || b.kind !== "air") return [];
  return loadsFor(equipment).flatMap((l) => {
    const e = EQUIPMENT_BY_ID.get(l.weapon);
    return e ? [{ weapon: l.weapon, name: e.name, here: depotAt(w, baseId, country, l.weapon) }] : [];
  });
}

/** Two countries can share one airfield, each with a base of its own in the game: what comes from there only changes sides of the runway. */
export const sameAirfield = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): boolean => inverse(a, b).distanceM < SAME_PLACE_M;

/** "24 aircraft", "1 battery", "9 launchers". */
export function countText(group: BringGroup, n: number): string {
  const [one, many] = { combat: ["aircraft", "aircraft"], support: ["aircraft", "aircraft"], drones: ["drone", "drones"], "air-defence": ["battery", "batteries"], launchers: ["launcher", "launchers"], army: ["vehicle or team", "vehicles or teams"], ships: ["ship", "ships"], missiles: ["", ""] }[group] as [string, string];
  return `${n.toLocaleString("en-GB")}${one ? ` ${n === 1 ? one : many}` : ""}`;
}

