/**
 * How long each country stays in the war. Step 11.
 *
 * Every country except the ones that lead a coalition has a level of support for the war, from 0 to
 * 100. It starts at the value in the country file. Enemy hits on bases on its soil lower it, also on
 * allied bases it hosts: that is the price of hosting them. So does escalation: a side that strikes
 * oil or nuclear sites frightens its own partners. When a country has been left alone for a while its
 * support slowly recovers. At zero it leaves the coalition for the rest of the war:
 *
 * - its forces stop fighting, its aircraft fly home, and nobody attacks it any more;
 * - allied aircraft and launchers on its soil can still defend themselves, but no mission starts from
 *   there: they have to move to another base first.
 *
 * Bases of a country that left still count in the goals: the damage was done. How a country feels is
 * public, so both sides hear of it. All numbers here are game values.
 */
import { forceOf } from "../data";
import { callHome } from "./cancel";
import type { DBase, DUnit, Side, SideOf } from "./deployment";
import { orderHaulBack } from "./magazines";
import type { World } from "./missions";
import { addNote } from "./recon";
import { clockText } from "./prewar";

export const POLITICS_RULES = {
  /** Support lost for each hit by a 450 kg warhead on a base on its soil (small warheads count less). */
  perHit: 2.5,
  /** Support every partner of the attacker loses when it hits an oil or nuclear site. */
  escalation: 6,
  escalationKinds: ["oil", "nuclear"] as readonly string[],
  /** After this many hours without a hit, support recovers by this much an hour, up to where it started. */
  calmH: 12,
  recoverPerH: 0.5,
  /** From this much support a country is firm; below the second number it wavers. */
  firm: 60,
  wavering: 30,
} as const;

const H = 3600;

/** A country's support for the war now, and when it was last hit. */
export interface Support { value: number; hitS: number | null }

/** A country that left: when, and the side it was on. */
export interface Left { s: number; side: Side }

export type Mood = "firm" | "worried" | "wavering" | "left";

const isoOf = (w: World, mapId: string) => Object.keys(w.deployment.countries).find((k) => w.deployment.countries[k]!.mapId === mapId);

/** Whether a country can leave its coalition at all. */
export const canLeave = (w: Pick<World, "region" | "files">, iso: string): boolean => forceOf(w, iso)?.politics.stays === false;

export function supportOf(w: World, iso: string): number {
  return w.left?.[iso] ? 0 : w.support?.[iso]?.value ?? forceOf(w, iso)?.politics.support ?? 100;
}

export function moodOf(w: World, iso: string): Mood {
  if (w.left?.[iso]) return "left";
  if (!canLeave(w, iso)) return "firm";
  return moodAt(supportOf(w, iso));
}
const moodAt = (v: number): Mood => (v >= POLITICS_RULES.firm ? "firm" : v >= POLITICS_RULES.wavering ? "worried" : "wavering");

/** The sides as they are now: a country that left is neutral. The engine works with these; the goals keep the sides from the start. */
export function sidesNow(w: World, sideOf: SideOf): SideOf {
  const gone = Object.keys(w.left ?? {});
  if (!gone.length) return sideOf;
  const ids = new Set(gone.map((iso) => w.deployment.countries[iso]?.mapId));
  return (id) => (ids.has(id) ? undefined : sideOf(id));
}

/** Why no mission can start from a base any more: its host country left this unit's coalition. Null when it can. */
export function hostProblem(w: World, u: DUnit, b: DBase, side: Side): string | null {
  if (!w.left) return null;
  const host = isoOf(w, b.hostMapId);
  const gone = host ? w.left[host] : undefined;
  if (!host || !gone || gone.side !== side || host === u.country) return null;
  return `${w.deployment.countries[host]!.name} left the coalition and allows no missions from its soil. Move ${u.name} to another base first.`;
}

/** Changes a country's support and tells both sides when its mood changes or it leaves. */
function change(w: World, iso: string, by: number, t: number, hit: boolean, why: string, sideOf: SideOf): World {
  const c = w.deployment.countries[iso];
  const side = c ? sideOf(c.mapId) : undefined;
  if (!c || !side || !canLeave(w, iso) || w.left?.[iso]) return w;
  const before = supportOf(w, iso);
  const start = forceOf(w, iso)!.politics.support;
  const value = Math.max(0, Math.min(start, Math.round((before + by) * 100) / 100));
  const old = w.support?.[iso];
  let world: World = { ...w, support: { ...w.support, [iso]: { value, hitS: hit ? t : old?.hitS ?? null } } };
  if (value <= 0) return leave(world, iso, side, t, why, sideOf);
  const was = moodAt(before), now = moodAt(value);
  if (was !== now) {
    const text = by > 0 ? `${c.name} is calmer: it ${now === "firm" ? "stands firm" : "is worried, but no longer wavers"}.`
      : now === "wavering" ? `${c.name} is close to leaving the war ${why}. It leaves if it is hit much more.`
      : `${c.name} is worried ${why}.`;
    for (const s of ["A", "B"] as const) world = addNote(world, s, t, text);
  }
  return world;
}

/** A country leaves the war: its flights and trucks turn for home, and both sides hear of it. */
function leave(w: World, iso: string, side: Side, t: number, why: string, sideOf: SideOf): World {
  const c = w.deployment.countries[iso]!;
  let world: World = { ...w, left: { ...w.left, [iso]: { s: t, side } } };
  const head = `${c.name} left the war at ${clockText(t, w)}.`;
  for (const m of Object.values(world.missions)) {
    const to = m.cargo ? world.deployment.bases[m.cargo.to] : undefined;
    if (m.country === iso || to?.country === iso) world = callHome(world, m.id, head); // also gifts on their way to it
  }
  for (const h of world.hauls ?? []) {
    if (h.back || (h.country !== iso && world.deployment.bases[h.to]?.country !== iso)) continue;
    const r = orderHaulBack(world, h.id);
    if (r.ok) world = r.value;
  }
  const allies = Object.values(world.deployment.units).filter((u) => u.country !== iso && u.count > 0 && !u.move && u.cls !== "air-defence" && world.deployment.bases[u.base]?.hostMapId === c.mapId && sideOf(u.mapId) === side);
  const names = [...new Set(allies.map((u) => world.deployment.bases[u.base]!.name.replace(/ \(.*\)$/, "")))];
  const text = `${c.name} leaves the war ${why}. Its forces stop fighting, and nobody may attack it.${names.length ? ` Allied forces at ${names.join(" and ")} can start no missions there: they have to move.` : ""}`;
  for (const s of ["A", "B"] as const) world = addNote(world, s, t, text);
  return world;
}

/** After hits on a base: the host's support falls, and the attacker's partners' too if it was an oil or nuclear site. */
export function afterHits(w: World, baseId: string, hits: number, size: number, attacker: Side, at: number, sideOf: SideOf): World {
  const b = w.deployment.bases[baseId];
  if (!b || hits < 1) return w;
  let world = w;
  const host = b.atSea ? undefined : isoOf(w, b.hostMapId);
  const hostSide = host ? sideOf(w.deployment.countries[host]!.mapId) : undefined;
  if (host && hostSide && hostSide !== attacker) {
    world = change(world, host, -hits * size * POLITICS_RULES.perHit, at, true, "after the hits on its soil", sideOf);
  }
  if (POLITICS_RULES.escalationKinds.includes(b.kind)) {
    for (const iso of Object.keys(w.deployment.countries).sort()) {
      if (sideOf(w.deployment.countries[iso]!.mapId) === attacker) world = change(world, iso, -POLITICS_RULES.escalation, at, false, `after its coalition struck ${b.name}`, sideOf);
    }
  }
  return world;
}

/** Every hour, countries that have been left alone recover some support. */
export function politicsTick(w: World, t: number, sideOf: SideOf): World {
  if (t % H !== 0 || !w.support) return w;
  let world = w;
  for (const [iso, s] of Object.entries(w.support)) {
    if (w.left?.[iso] || s.value >= forceOf(w, iso)!.politics.support) continue;
    if (s.hitS !== null && t - s.hitS < POLITICS_RULES.calmH * H) continue;
    world = change(world, iso, POLITICS_RULES.recoverPerH, t, false, "", sideOf);
  }
  return world;
}

/** The country that left the war, if a target ("base:..." id) is one of its bases: it may not be attacked. */
export function ownerThatLeft(w: World, targetId: string): string | null {
  const iso = targetId.startsWith("base:") ? w.deployment.bases[targetId.slice(5)]?.country : undefined;
  return iso && w.left?.[iso] ? w.deployment.countries[iso]!.name : null;
}

/** Countries of a side that left the war, first to leave first. */
export function leftOf(w: World, side: Side): string[] {
  return Object.entries(w.left ?? {}).filter(([, l]) => l.side === side).sort((a, b) => a[1].s - b[1].s || a[0].localeCompare(b[0])).map(([iso]) => iso);
}
