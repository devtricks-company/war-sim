/**
 * How often aircraft can fly. Step 11.
 *
 * After landing an aircraft is ready again after a turnaround of two hours. But crews get tired and
 * aircraft need work: once a unit has flown about one sortie for every aircraft it has within 24
 * hours, each flight that lands needs a long rest. So a unit can surge for a day and is slower after
 * that, and a large unit flown a few aircraft at a time hardly notices. Damaged fuel stores and
 * workshops make the turnaround longer (repair.ts). Drones are flown by crews who take turns, so they
 * only need the turnaround.
 *
 * A flight's timetable says when its aircraft should be free again; when it lands, the tick here
 * replaces that with what it really is.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { MISSION_RULES, type Mission, type World } from "./missions";
import { REPAIR_RULES, baseState } from "./repair";
import { HIGH_RULES, highFlightOf, landingOf } from "./highflight";
import { addNote } from "./recon";

export const SORTIE_RULES = {
  /** Sorties per aircraft in 24 hours before the unit's crews need a long rest after each flight. */
  perDay: 1,
  /** Hours of that rest, instead of the turnaround. */
  restH: 8,
} as const;

const H = 3600;

/** Aircraft sorties a unit flew in the 24 hours up to a time (by take-off). */
export function sortiesIn24h(w: World, unitId: string, t = w.timeS): number {
  let n = 0;
  for (const m of Object.values(w.missions)) {
    if (m.unit !== unitId || m.kind === "missile") continue;
    const off = m.leaveS[0]!, down = m.arriveS[m.arriveS.length - 1]!;
    if (off <= t && off > t - 24 * H && down > off) n += m.count;
  }
  return n;
}

/** Whether a unit has flown so much in the last 24 hours that its crews rest after each flight. */
export function isTired(w: World, unitId: string, t = w.timeS): boolean {
  const u = w.deployment.units[unitId];
  if (!u || EQUIPMENT_BY_ID.get(u.equipment)?.kind !== "aircraft" || u.count < 1) return false;
  return sortiesIn24h(w, unitId, t) >= u.count * SORTIE_RULES.perDay;
}

/** Hours on the ground after landing now, and why it is longer than usual (null when it is not). */
export function groundTime(w: World, unitId: string, t = w.timeS): { hours: number; why: string | null } {
  const u = w.deployment.units[unitId];
  const slow = !!u && baseState(w, u.base, t).slowTurn;
  const turn = MISSION_RULES.turnaroundH * (slow ? REPAIR_RULES.slowTurnFactor : 1) + (u && highFlightOf(u.equipment) ? HIGH_RULES.extraTurnH : 0);
  const rest = isTired(w, unitId, t) ? SORTIE_RULES.restH : 0;
  if (rest > turn) return { hours: rest, why: `its crews have flown about once per aircraft in 24 h and need ${SORTIE_RULES.restH} h of rest` };
  return { hours: turn, why: slow ? "the base's fuel store or workshops are damaged" : null };
}

/** Flights that land during this tick: how long their aircraft stay on the ground. */
export function landingTick(w: World, t: number, tickS: number): World {
  let missions: Record<string, Mission> | null = null;
  let world = w;
  for (const m of Object.values(w.missions)) {
    if (m.kind === "missile" || m.oneWay || m.arriveS.length < 2) continue;
    const down = m.arriveS[m.arriveS.length - 1]!;
    if (down > t || down <= t - tickS || down <= m.leaveS[0]! || (m.lost && m.lost.s <= down)) continue;
    let g = groundTime(w, m.unit, down);
    // High-flying aircraft are hard to land: now and then one needs repairs afterwards.
    const landing = landingOf(w, m);
    if (landing?.hard && g.hours < HIGH_RULES.hardLandingH) {
      g = { hours: HIGH_RULES.hardLandingH, why: "it hit the runway hard with a wing tip and is being repaired" };
      world = addNote(world, m.side, t, `${m.name}: hard landing. A wing tip hit the runway; repairs take ${HIGH_RULES.hardLandingH} h. ${landing.why}`);
    }
    const freeS = Math.round(down + g.hours * H);
    if (freeS === m.freeS && !g.why && !landing) continue;
    missions ??= { ...w.missions };
    missions[m.id] = { ...m, freeS, ...(g.why ? { resting: g.why } : {}), ...(landing ? { landing } : {}) };
  }
  return missions ? { ...world, missions } : world;
}
