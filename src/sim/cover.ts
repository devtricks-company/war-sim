/**
 * Standing orders both sides can give: hide launchers, and save interceptors. And dummy launchers. Step 10.
 *
 * - A launcher unit told to hide stays in tunnels and under nets between launches: it is harder to
 *   find, but it needs an hour to come out before it can fire. After firing it goes back under cover
 *   in new places.
 * - Saving interceptors: long-range systems leave drones and rockets to fighters and short-range systems
 *   when those can take them, and the last interceptors are kept for missiles aimed at the bases the
 *   country protects first.
 * - Dummy launchers look like the real thing to a sensor. Sometimes a closer look sees through them; a
 *   strike on them destroys nothing that matters.
 *
 * The same rules hold for the player and the computer. All numbers are game values.
 */
import { EQUIPMENT_BY_ID, forceOf, type CheckedForces } from "../data";
import type { Outcome, SideOf } from "./deployment";
import type { World } from "./missions";
import { roll } from "./random";

export const COVER_RULES = {
  /** Hours to bring launchers out from under cover and get them ready to fire. */
  readyH: 1,
  /** Minutes after a launch before they are under cover again, in new places. */
  backMin: 30,
  /** Chance that one flight or photo can make out a group under cover at all, in one hiding place (in the open, a long look always finds it in the end). */
  find: 0.45,
  /** Chance that a drone, spy plane or sharp satellite sees that a launcher group is a dummy, each time a new flight or photo finds it. */
  seeThrough: 0.35,
  /** Dummy groups are numbered from here within their unit. */
  decoyFrom: 90,
  /** When saving: this share of the starting stock is kept for missiles aimed at the bases protected first. */
  keepShare: 0.25,
  /** When saving: layers that leave drones and rockets to others, and the layers that take them. */
  holdLayers: ["exo", "upper", "medium"] as readonly string[],
  cheapLayers: ["fighter", "short", "point"] as readonly string[],
} as const;

const H = 3600;

/** A launcher unit's standing order to hide: on or off, since when, and how often it has moved because of the order. */
export interface Cover { on: boolean; sinceS: number; moves: number }

/**
 * Where a hiding unit stands at a time: under cover or out to fire, how often all of it has moved because
 * of an order, and its launches so far (the launchers that fired went to new places afterwards).
 */
export interface CoverNow { covered: boolean; moves: number; launches: { id: string; share: number }[] }

/** How often one launcher group of a unit has moved because it hides: with orders, and after launches it took part in. */
export function movesOf(seed: number, c: CoverNow | undefined, unitId: string, g: number): number {
  if (!c) return 0;
  return c.moves + c.launches.filter((l) => roll(seed, "moved", unitId, g, l.id) < l.share).length;
}

/** Every launcher unit with a standing order to hide (now or before), and whether it is under cover at time t. */
export function coverAt(w: World, t: number): ReadonlyMap<string, CoverNow> {
  const out = new Map<string, CoverNow>();
  const cover = w.cover;
  if (!cover) return out;
  // Asked about a moment before the order to hide was given, that order's move has not happened yet.
  for (const [id, c] of Object.entries(cover)) out.set(id, { covered: c.on, moves: c.on && c.sinceS > t ? c.moves - 1 : c.moves, launches: [] });
  if (!out.size) return out;
  for (const m of Object.values(w.missions)) {
    const c = m.kind === "missile" && !m.parent ? out.get(m.unit) : undefined;
    if (!c) continue;
    const at = m.leaveS[0]!;
    if (m.cancelled && at >= m.cancelled.s) continue;
    const order = cover[m.unit]!;
    if (at + COVER_RULES.backMin * 60 <= t) {
      if (order.on || at < order.sinceS) c.launches.push({ id: m.id, share: m.unitShare ?? 1 });
    } else if (at - COVER_RULES.readyH * H <= t) c.covered = false;
  }
  return out;
}

/** The earliest a unit can fire: now, or after it has come out from under cover. */
export function earliestFireS(w: World, unitId: string): number {
  const c = w.cover?.[unitId];
  if (!c) return w.timeS;
  if (!c.on) return Math.max(w.timeS, c.sinceS + COVER_RULES.readyH * H);
  return coverAt(w, w.timeS).get(unitId)?.covered ? w.timeS + COVER_RULES.readyH * H : w.timeS;
}

export interface HideOrder { units: string[]; hide: boolean }

/** Tells launcher units to hide between launches (they move at once), or to stay out, ready to fire. Units that cannot are left as they are. */
export function orderHide(w: World, o: HideOrder, sideOf: SideOf): Outcome<World> {
  const cover: Record<string, Cover> = { ...w.cover };
  let done = 0, reason = "";
  for (const id of o.units) {
    const u = w.deployment.units[id];
    const b = u ? w.deployment.bases[u.base] : undefined;
    if (!u || !b) { reason = "Unknown unit."; continue; }
    if (u.cls !== "launcher" || b.atSea) { reason = `${u.name} has no launchers to hide.`; continue; }
    if (!sideOf(u.mapId)) { reason = `${w.deployment.countries[u.country]?.name ?? u.country} is not in the war.`; continue; }
    const c = cover[id];
    if (!!c?.on === o.hide) { reason = `${u.name} already ${o.hide ? "hides" : "stays out, ready to fire"}.`; continue; }
    if (c && w.timeS < c.sinceS + COVER_RULES.readyH * H) { reason = `${u.name} is still carrying out its last order. That takes ${COVER_RULES.readyH} hour.`; continue; }
    cover[id] = { on: o.hide, sinceS: w.timeS, moves: (c?.moves ?? 0) + (o.hide ? 1 : 0) };
    done++;
  }
  if (!done) return { ok: false, reason: reason || "No launchers to hide." };
  const n = `${done} launcher unit${done === 1 ? "" : "s"}`;
  const why = o.hide
    ? `${n} moved to new places and ${done === 1 ? "hides" : "hide"} between launches: half as easy to find, but ${done === 1 ? "it needs" : "they need"} ${COVER_RULES.readyH} hour to come out before firing.`
    : `${n} coming out: ready to fire at once from ${COVER_RULES.readyH} hour from now, and easier to find.`;
  return { ok: true, why, value: { ...w, cover } };
}

export type FireMode = "all" | "save";

export interface FireModeOrder { country: string; mode: FireMode }

export const fireModeOf = (w: World, country: string): FireMode => w.fireMode?.[country] ?? "all";

/** Tells a country's air defence to fire at everything, or to save interceptors. */
export function orderFireMode(w: World, o: FireModeOrder): Outcome<World> {
  const c = w.deployment.countries[o.country];
  if (!c) return { ok: false, reason: "Unknown country." };
  const why = o.mode === "save"
    ? `${c.name}'s air defence saves interceptors: long-range systems leave drones and rockets to fighters and short-range systems, and the last ${Math.round(COVER_RULES.keepShare * 100)}% are kept for its most important bases.`
    : `${c.name}'s air defence fires at everything in reach.`;
  return { ok: true, why, value: { ...w, fireMode: { ...w.fireMode, [o.country]: o.mode } } };
}

/** Worked out once for each country file: a made war has its own files. */
const START = new WeakMap<CheckedForces, ReadonlyMap<string, number>>();
/** What a country had of a missile or interceptor at the start of the war (its country file). */
export function startStock(w: Pick<World, "region" | "files">, country: string, equipment: string): number {
  const f = forceOf(w, country);
  if (!f) return 0;
  let stocks = START.get(f);
  if (!stocks) START.set(f, stocks = new Map([...f.stocks].reverse().map((s) => [s.equipment, Math.round(s.count.value)])));
  return stocks.get(equipment) ?? 0;
}

const DECOYS = new WeakMap<CheckedForces, readonly { unit: string; g: number }[]>();
/** The dummy groups a country sets out: spread over its missile launcher units, the largest first. */
export function decoysOf(w: Pick<World, "region" | "files">, country: string): readonly { unit: string; g: number }[] {
  const f = forceOf(w, country);
  if (!f) return [];
  const hit = DECOYS.get(f);
  if (hit) return hit;
  const units = f.units
    .filter((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "launcher" || (e?.kind === "missile" && e.launch === "ground" && e.target !== "ship"); })
    .sort((a, b) => b.count.value - a.count.value || a.id.localeCompare(b.id));
  const out: { unit: string; g: number }[] = [];
  for (let i = 0; units.length && i < f.playbook.decoys; i++) {
    out.push({ unit: `${country}:${units[i % units.length]!.id}`, g: COVER_RULES.decoyFrom + i });
  }
  DECOYS.set(f, out);
  return out;
}
