/**
 * Network-centric warfare. Jay asked for it on 24 Dec 2026.
 *
 * Countries that join the same network (`network.joins` in each country file) share a live picture over
 * data links: what their radar planes, early-warning radars, satellites and drones see reaches every
 * battery, ship and aircraft of the network at once, and they fire on each other's tracks. A country
 * outside any network fights with what its own sensors see.
 *
 * What that changes in the game:
 * - Low-flying cruise missiles and drones: a ground radar sees them only about 40 km away, hidden by the
 *   curve of the Earth. With a radar plane of its network watching, air defence fires at them as far as
 *   it reaches, and fighters can get there in time (src/sim/defence.ts).
 * - Ballistic missiles: long-range air defence sees them early with an early-warning radar of its network.
 * - Strikes on launchers and batteries that move: when a sensor of the network sees the group at its new
 *   place before the weapons arrive, weapons with a two-way data link (Tomahawk) and aircraft with Link 16
 *   are sent the new place in flight (src/sim/strike.ts).
 * - A relay aircraft in sight of the place (the U-2, src/sim/highflight.ts) reaches farther: weapons and
 *   aircraft are sent a group's new place from farther off, and countries of its network keep sharing
 *   there when their command post is cut.
 * - Jamming over the target cuts the links: no shared picture there.
 * - Command posts: a network runs through a command post (`network.post`: the coalition's air operations
 *   centre at Al Udeid, Iran's national air defence operations centre). Badly hit, it cuts the network
 *   until it is repaired. Partners stop sharing and each country keeps only its own picture ("own"), or
 *   every battery fights alone with its own radar, takes on fewer threats at once, and fighters get no
 *   ground control ("alone").
 *
 * Distances and times that are game choices live in NETWORK_RULES.
 */
import { EQUIPMENT_BY_ID, forceOf, forcesOf } from "../data";
import { distanceM } from "./detmath";
import type { DUnit, LatLon, Side } from "./deployment";
import type { Mission, World } from "./missions";
import { airborne, basePosition, type Contact } from "./recon";
import { missionAt } from "./missions";
import { REPAIR_RULES, baseState, believedState, type BaseState } from "./repair";
import { HIGH_RULES, relayOver } from "./highflight";

export const NETWORK_RULES = {
  /**
   * How far off a missile or drone flying low is seen, km. A ground radar is stopped by the curve of the
   * Earth: about 40 km for something 50 m up. A radar plane looks down from above: the E-3 sees low flyers
   * beyond 375 km.
   */
  lowSeenKm: { ground: 40, radarPlane: 400 },
  /** Farthest a weapon or aircraft is sent from its aim point to a group's new place, km. A game value. */
  redirectKm: 40,
  /** The new place must be known this many minutes before the weapons arrive, to pass it on and turn. A game value. */
  updateMin: 5,
  /** Parts of a command post that carry the network (a command base's parts, and the command part of other bases). */
  postParts: ["Command buildings", "Communications", "Bunker", "Command and operations", "Command"],
  /** The network is cut while more than this many hits' work is left on those parts: two hits cut it. A game value. */
  cutAboveHits: 1,
  /** Share of the threats at once a battery takes on when it fights alone: batteries no longer share out the targets. A game value. */
  aloneChannels: 0.5,
} as const;

const KM = 1000;

/** The network a country joins, or null when it fights with its own sensors only. */
export function networkName(w: Pick<World, "region" | "files">, country: string): string | null {
  return forceOf(w, country)?.network.joins ?? null;
}

/** Whether two countries share a live picture when nothing is cut: the same country, or both in the same network. */
export function sameNetwork(w: Pick<World, "region" | "files">, a: string, b: string): boolean {
  if (a === b) return true;
  const n = networkName(w, a);
  return n !== null && n === networkName(w, b);
}

/** Until when a command post with this repair state keeps its network cut, or null when it works. */
function cutFrom(st: BaseState, at: number): number | null {
  const speed = st.first ? REPAIR_RULES.firstFactor : 1;
  // Hits' work left at time t: each command part drains at its own rate until it is done (they are repaired side by side).
  const parts = st.parts.flatMap((p) => {
    const rule = REPAIR_RULES.parts[p.name];
    return rule && (NETWORK_RULES.postParts as readonly string[]).includes(p.name) && p.doneS > at ? [{ done: p.doneS, rate: speed / (rule.hours * 3600) }] : [];
  });
  const left = (t: number) => parts.reduce((n, p) => n + Math.max(0, p.done - t) * p.rate, 0);
  const limit = NETWORK_RULES.cutAboveHits;
  if (left(at) <= limit + 1e-9) return null;
  // Walk back from the last part to be done to the stretch where the work left falls to the limit.
  const times = [...new Set(parts.map((p) => p.done))].sort((a, b) => b - a);
  for (let i = 0; i < times.length; i++) {
    const hi = times[i]!, lo = times[i + 1] ?? at;
    if (left(lo) <= limit) continue;
    const rate = parts.filter((p) => p.done >= hi).reduce((n, p) => n + p.rate, 0);
    return Math.round(hi - (limit - left(hi)) / rate);
  }
  return null;
}

/**
 * Until when the network run from this command post is cut, or null when it works: while more than
 * NETWORK_RULES.cutAboveHits hits' repair work is left on its command parts. The truth.
 */
export function cutUntil(w: World, baseId: string, at: number): number | null {
  return w.repairs?.[baseId] ? cutFrom(baseState(w, baseId, at), at) : null;
}

/** What a side thinks: worked out from its own crews' reports, at the usual repair speed (it does not know what the other side repairs first). */
export function believedCut(w: World, side: Side, baseId: string, at: number): number | null {
  return cutFrom(believedState(w, side, baseId, at), at);
}

/** How a country is linked right now: the picture it shares (`key`, countries with the same key share), or alone. */
export interface Link {
  key: string | null;
  /** Every battery fights with its own radar only: its network's command post is cut and it has no other. */
  alone: boolean;
  /** The network that is cut, and the command post that was hit, when it is. */
  cut: { network: string; post: string; untilS: number } | null;
}

export function linkOf(w: World, country: string, at: number): Link {
  const net = forceOf(w, country)?.network;
  if (!net?.joins) return { key: country, alone: false, cut: null };
  const until = net.post ? cutUntil(w, net.post.base, at) : null;
  if (until === null || !net.post) return { key: net.joins, alone: false, cut: null };
  const cut = { network: net.joins, post: w.deployment.bases[net.post.base]?.name ?? net.post.base, untilS: until };
  return net.post.ifCut === "alone" ? { key: null, alone: true, cut } : { key: country, alone: false, cut };
}

/** Whether a sensor of country b reaches the forces of country a now: the same picture, and neither fighting alone. */
export function linked(w: World, at: number, a: string, b: string): boolean {
  const la = linkOf(w, a, at);
  if (la.alone) return false;
  if (a === b) return true;
  const lb = linkOf(w, b, at);
  return !lb.alone && la.key === lb.key;
}

const posAt = (m: Mission, t: number): LatLon => missionAt(m, t).position;

/** Like `linked`, for forces fighting over one place: also when a relay aircraft of their network that sees it passes the data on. */
export function linkedOver(w: World, at: number, a: string, b: string, p: LatLon): boolean {
  if (linked(w, at, a, b)) return true;
  return sameNetwork(w, a, b) && !linkOf(w, a, at).alone && !linkOf(w, b, at).alone && !!relayOver(w, a, p, at, posAt);
}

/** The networks a command post runs, and whose countries they link. */
export function postOf(w: Pick<World, "region" | "files">, baseId: string): { network: string; ifCut: "own" | "alone"; countries: string[] } | null {
  let out: { network: string; ifCut: "own" | "alone"; countries: string[] } | null = null;
  for (const c of forcesOf(w)) {
    if (c.network.post?.base !== baseId || !c.network.joins) continue;
    out ??= { network: c.network.joins, ifCut: c.network.post.ifCut, countries: [] };
    out.countries.push(c.id);
  }
  return out;
}

/** Whether a country's combat aircraft carry a data link that brings them new targets on the way. */
export function aircraftLinked(w: Pick<World, "region" | "files">, country: string): boolean {
  return forceOf(w, country)?.network.aircraftLink ?? false;
}

/** A missile or drone that flies low, under the radar: cruise missiles (not anti-radar missiles) and one-way drones. */
export function fliesLow(weaponId: string): boolean {
  const e = EQUIPMENT_BY_ID.get(weaponId);
  // Decoys fly high, like the aircraft they pretend to be.
  return e?.kind === "drone" || (e?.kind === "missile" && e.threat === "cruise" && e.target !== "radar" && !e.decoy);
}

/** A radar plane that watches a place for a country's network. */
export interface Watcher { name: string; country: string; seenKm: number }

/**
 * The radar plane of the country's network that watches this place, if any: one in the air within its
 * sensor range, or one based within its own reach (in a war they keep an orbit up). `open` says whether
 * aircraft can take off from a base now.
 */
export function radarPlaneOver(w: World, country: string, p: LatLon, at: number, open: (u: DUnit) => boolean): Watcher | null {
  let best: Watcher | null = null;
  const keep = (x: Watcher) => { if (!best || x.seenKm > best.seenKm) best = x; };
  for (const m of Object.values(w.missions)) {
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    if (e?.kind !== "aircraft" || e.role !== "awacs" || !e.sensorRangeKm || !airborne(m, at) || !linkedOver(w, at, country, m.country, p)) continue;
    if (distanceM(missionAt(m, at).position, p) > e.sensorRangeKm.value * KM) continue;
    keep({ name: e.name, country: m.country, seenKm: Math.min(e.sensorRangeKm.value, NETWORK_RULES.lowSeenKm.radarPlane) });
  }
  for (const u of Object.values(w.deployment.units)) {
    if (u.count < 1 || u.move) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (e?.kind !== "aircraft" || e.role !== "awacs" || !e.sensorRangeKm || !b || !linkedOver(w, at, country, u.country, p) || !open(u)) continue;
    if (distanceM(basePosition(b, at), p) > e.combatRadiusKm.value * KM) continue;
    keep({ name: e.name, country: u.country, seenKm: Math.min(e.sensorRangeKm.value, NETWORK_RULES.lowSeenKm.radarPlane) });
  }
  return best;
}

/** The early-warning radar of the country's network that is still working and linked to it now, if any. */
export function warningRadar(w: World, country: string, at = w.timeS): string | null {
  for (const u of Object.values(w.deployment.units)) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (u.count > 0 && e?.kind === "radar" && linked(w, at, country, u.country)) return e.name;
  }
  return null;
}

/** A new place for a moving target, sent to weapons in flight. */
export interface Redirect { pos: LatLon; km: number; by: string; seenS: number; how: string }

/**
 * Whether a strike on a hidden group, or on ships at sea, is sent the new place in flight: the shooter has a data link
 * (a weapon with a two-way link, or an aircraft with Link 16), a sensor of its network saw the group
 * somewhere else after the strike was ordered, early enough, and not too far from the old aim point.
 */
export function redirectFor(w: World, m: Mission, c: Contact | undefined, at: number): Redirect | null {
  if (!m.aim || !c || c.goneS !== null || c.destroyedS !== null) return null;
  // Hidden groups that are known for sure, and ships at sea that are being tracked.
  const ships = c.kind === "base" && !!w.deployment.bases[c.id.replace(/^base:/, "")]?.atSea;
  if (!ships && (c.kind !== "group" || c.level !== "identified")) return null;
  const weapon = EQUIPMENT_BY_ID.get(m.aim.weapon);
  const link = m.kind === "missile" ? (weapon?.kind === "missile" ? weapon.inFlightUpdate : undefined) : undefined;
  const relay = relayOver(w, m.country, m.aim.pos, at, posAt);
  const how = link ? `over the ${weapon!.name}'s satellite data link` : m.kind !== "flight" || !aircraftLinked(w, m.country) ? null
    : relay ? `to the ${EQUIPMENT_BY_ID.get(m.equipment)?.name ?? "aircraft"} over ${relay.linkTo(m.equipment)}, relayed by the ${relay.name} (${relay.mission.id})` : "to the aircraft over Link 16";
  if (!how || !c.byCountry || !(linked(w, at, m.country, c.byCountry) || (relay && sameNetwork(w, m.country, c.byCountry)))) return null;
  // Early enough to be sent. Ships that are tracked are seen again every few minutes: where they were a little earlier will do, the weapon's seeker finds them.
  const early = at - NETWORK_RULES.updateMin * 60;
  if (c.seenS <= m.orderedS || (c.seenS > early && !(ships && c.firstS <= early))) return null;
  const km = distanceM(c, m.aim.pos) / KM;
  if (km < 1 || km > (relay ? HIGH_RULES.relayRedirectKm : NETWORK_RULES.redirectKm)) return null;
  return { pos: { lat: c.lat, lon: c.lon }, km, by: c.by, seenS: c.seenS, how };
}
