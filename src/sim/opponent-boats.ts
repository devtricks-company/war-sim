/**
 * The computer's attacks on ships with fast boats, and with other ships that carry anti-ship missiles.
 *
 * A country whose playbook has `boats` attacks some time after its side was first struck, and then waits
 * before the next attack. It goes for enemy ships its side has seen lately, the most wanted within reach,
 * with several flotillas that fire together: the missile boats first, then swarms to draw the fire. A
 * larger warship is slow and fires from far away, so it goes on its own when it is ready. It gives the
 * same orders as a player (boats.ts).
 */
import { EQUIPMENT_BY_ID, type Playbook } from "../data";
import { distanceM } from "./detmath";
import { isFlotilla, type DUnit, type Side, type SideOf } from "./deployment";
import { orderRaid, planRaid, raidArms, raidProblem, raidTargets } from "./boats";
import type { World } from "./missions";
import { mindOf, remember, wantedBases } from "./opponent";
import { struckBetween } from "./opponent-waves";

export const RAID_RULES = {
  /** It goes only for ships seen this recently, hours: boats need two or three hours to get there. */
  freshH: 2,
  /** Not more swarms of rocket boats than missile flotillas, plus this many. */
  extraSwarms: 1,
  /** A larger warship goes out for ships up to this far away, km. */
  shipReachKm: 900,
} as const;

const H = 3600;

/** Whether a flotilla is a swarm with rockets, not missile boats. */
const rockets = (u: DUnit): boolean => { const e = EQUIPMENT_BY_ID.get(raidArms(u)!.weapon); return e?.kind === "missile" && e.threat === "rocket"; };

export function raidTick(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const book = p.boats;
  if (!book || p.posture === "defend") return w0;
  const last = mindOf(w0, iso).raidS;
  if (last !== undefined && t - last < book.gapH * H) return w0;
  if (p.posture === "answer" && !struckBetween(w0, side, -1, t - book.answerH * H)) return w0;
  const w = { ...w0, timeS: t };
  const known = new Set(raidTargets(w, side).filter((c) => t - c.seenS <= RAID_RULES.freshH * H).map((c) => c.id));
  if (!known.size) return w0;
  const units = Object.values(w.deployment.units).filter((u) => u.country === iso && raidArms(u) && raidProblem(w, u) === null)
    .sort((a, b) => b.count * raidArms(b)!.fireKm - a.count * raidArms(a)!.fireKm || a.id.localeCompare(b.id));
  if (!units.length) return w0;
  const wanted = wantedBases(w, iso, side, p, sideOf, t).filter((x) => known.has(`base:${x.base.id}`));
  for (const x of wanted) {
    const target = `base:${x.base.id}`;
    const at = w.intel[side].contacts[target]!;
    const reaches = units.filter((u) => {
      // Farther than it can go even in a straight line: no need to look for the way by sea.
      if (distanceM(w.deployment.bases[u.base]!, at) / 1000 > Math.min(raidArms(u)!.reachKm, isFlotilla(u) ? Infinity : RAID_RULES.shipReachKm)) return false;
      const r = planRaid(w, side, { units: [u.id], target }, sideOf);
      return r.ok && (isFlotilla(u) || r.value.legs[0]!.km <= RAID_RULES.shipReachKm);
    });
    const boats = reaches.filter(isFlotilla);
    const missiles = boats.filter((u) => !rockets(u)).slice(0, book.flotillas);
    const swarms = boats.filter(rockets).slice(0, Math.min(book.flotillas - missiles.length, missiles.length + RAID_RULES.extraSwarms));
    const parties = [[...missiles, ...swarms], ...reaches.filter((u) => !isFlotilla(u)).map((u) => [u])].filter((g) => g.length);
    if (!parties.length) continue;
    let world: World = w;
    let sent = false;
    for (const g of parties) {
      const r = orderRaid(world, side, { units: g.map((u) => u.id), target }, sideOf);
      if (r.ok) { world = r.value; sent = true; }
    }
    if (sent) return { ...remember(world, iso, { raidS: t }), timeS: w0.timeS };
  }
  return w0;
}

