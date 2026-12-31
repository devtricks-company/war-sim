/**
 * How the computer uses its submarines, and its warships against other warships (step 14).
 *
 * A country whose playbook has `submarines` lets them attack from the start when its posture is attack, and
 * otherwise only some hours after its side was first struck. Until then they listen. A submarine that has
 * nothing near its station goes to where enemy warships were last seen, and more leave port one after the
 * other, up to a limit. It gives the same orders as a player (submarines.ts), and knows no more than its side.
 *
 * Its groups of warships at sea hold their fire in the same way until the war has begun for them. After that
 * a group without a carrier goes after enemy warships that are near, when it has at least as many ships. Its
 * coastal missiles follow the same rule.
 */
import type { Playbook } from "../data";
import { distanceM } from "./detmath";
import { raidOfGroup } from "./boats";
import { carriesAircraft, isSubGroup, shipsAt, type DUnit, type LatLon, type Side, type SideOf } from "./deployment";
import type { World } from "./missions";
import { mindOf, remember } from "./opponent";
import { struckBetween } from "./opponent-waves";
import { basePosition, type Contact } from "./recon";
import { seaRoute } from "./searoute";
import { SUB_RULES, orderSub, subKmh, subPrey, subState, submarinesOf, torpedoLoad } from "./submarines";
import { groupReachKm, orderShips } from "./surface";
import { coastMissile, orderCoast } from "./coast";
import { seaAround, seaState, shipsIn } from "./undersea";
import { beforeWar } from "./prewar";

export const SUB_ORDERS_RULES = {
  /** It goes for ships seen this lately, hours: they rarely sail far in that time. */
  freshH: 12,
  /** Not farther than it can sail in this time, hours. */
  reachH: 48,
  /** Submarines sent to the same ships at most. */
  each: 2,
  /** With no ships known, it waits off an enemy port at this distance, km. */
  offPortKm: 80,
  /** Its station lies this near to where the ships were seen, km, so that it does not come closer than it must before it hears them. */
  stationKm: 50,
} as const;

export const SHIPS_ORDERS_RULES = {
  /** Warships of a country without submarines in its playbook fire this long after its side was first struck, hours. */
  answerH: 1,
  /** A group goes after enemy ships this near, km, seen this lately, hours. */
  chaseKm: 350,
  freshH: 2,
  /** Not nearer to a known enemy base on land than this, km: missiles from the coast reach far. */
  coastKm: 40,
} as const;

/** Whether the war has begun for a country: it attacks by itself, or its side was struck some hours ago. */
export const begun = (w: World, side: Side, p: Playbook, t: number): boolean =>
  !beforeWar(w) && (p.posture === "attack" || struckBetween(w, side, -1, t - (p.submarines?.answerH ?? SHIPS_ORDERS_RULES.answerH) * H));

/** Orders to the warships a country has at sea: hold fire or not, and go after enemy ships that are near. */
export function shipsOrders(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  let w: World = { ...w0, timeS: t };
  const mine = Object.values(w.deployment.bases).filter((b) => b.atSea && b.country === iso && !isSubGroup(w.deployment, b.id) && !raidOfGroup(w, b.id) && shipsAt(w.deployment, b.id).length > 0).sort((a, b) => a.id.localeCompare(b.id));
  if (!mine.length) return w0;
  const may = begun(w, side, p, t);
  for (const b of mine) {
    if (!!seaState(w).holdFire[b.id] !== may) continue;
    const r = orderShips(w, { base: b.id, act: may ? "fire" : "hold" }, sideOf);
    if (r.ok) w = r.value;
  }
  if (!may) return { ...w, timeS: w0.timeS };
  const ports = Object.values(w.deployment.bases).filter((b) => { const c = w.deployment.countries[b.country]; const of = c && sideOf(c.mapId); return !b.atSea && !b.built && !!of && of !== side; });
  for (const b of mine) {
    const ships = shipsAt(w.deployment, b.id);
    // A carrier stays where its aircraft need it, and ships on their way somewhere go on.
    if (b.move || seaState(w).chases[b.id] || ships.some((u) => carriesAircraft(u)) || groupReachKm(w, b.id) <= 0) continue;
    const c = Object.values(w.intel[side].contacts)
      .filter((x) => subPrey(w, x) && x.level !== "suspected" && t - x.seenS <= SHIPS_ORDERS_RULES.freshH * H && shipsIn(x) <= ships.length && distanceM(b, x) <= SHIPS_ORDERS_RULES.chaseKm * KM && !ports.some((y) => distanceM(x, y) < SHIPS_ORDERS_RULES.coastKm * KM))
      .sort((x, y) => distanceM(b, x) - distanceM(b, y) || x.id.localeCompare(y.id))[0];
    if (!c) continue;
    const r = orderShips(w, { base: b.id, act: "chase", target: c.id }, sideOf);
    if (r.ok) w = r.value;
  }
  return { ...w, timeS: w0.timeS };
}

/** Its coastal batteries hold their fire in the same way until the war has begun for the country (coast.ts). */
export function coastOrders(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const mine = Object.values(w0.deployment.units).filter((u) => u.country === iso && u.count > 0 && coastMissile(u)).sort((a, b) => a.id.localeCompare(b.id));
  if (!mine.length) return w0;
  let w: World = { ...w0, timeS: t };
  const may = begun(w, side, p, t);
  for (const u of mine) {
    if (!!seaState(w).coastHold[u.id] !== may) continue;
    const r = orderCoast(w, { unit: u.id, act: may ? "fire" : "hold" }, sideOf);
    if (r.ok) w = r.value;
  }
  return { ...w, timeS: w0.timeS };
}

const H = 3600;
const KM = 1000;

export function subsOrders(w0: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const book = p.submarines;
  if (!book) return w0;
  const mine = submarinesOf(w0.deployment).filter((u) => u.country === iso && !u.move);
  if (!mine.length) return w0;
  let w: World = { ...w0, timeS: t };
  const may = begun(w0, side, p, t);
  const outNow = mine.filter((u) => w.deployment.bases[u.base]?.atSea);
  for (const u of outNow) {
    const mode = may ? "attack" : "hold";
    if (subState(w, u).mode === mode) continue;
    const r = orderSub(w, { unit: u.id, act: mode }, sideOf);
    if (r.ok) w = r.value;
  }
  if (!may) return { ...w, timeS: w0.timeS };

  // Ships its side has seen lately: carriers and landing ships it knows of first, then those seen last.
  const big = (c: Contact) => Number((c.contents ?? []).some((x) => carriesAircraft(x)));
  const prey = Object.values(w.intel[side].contacts).filter((c) => subPrey(w, c) && t - c.seenS <= SUB_ORDERS_RULES.freshH * H)
    .sort((a, b) => big(b) - big(a) || b.seenS - a.seenS || a.id.localeCompare(b.id));
  /** Submarines whose station already covers these ships. */
  const covering = (c: Contact) => submarinesOf(w.deployment).filter((u) => sideOf(u.mapId) === side && w.deployment.bases[u.base]?.atSea && subState(w, u).phase !== "home" && distanceM(subState(w, u).post, c) <= SUB_RULES.chaseKm * KM).length;
  const post = (u: DUnit, to: LatLon): boolean => {
    const r = orderSub(w, { unit: u.id, act: "sail", to }, sideOf);
    if (r.ok) w = r.value;
    return r.ok;
  };
  /** Stations off the enemy's ports, one for each port, the nearest to a submarine first. */
  const offPorts = (from: LatLon) => Object.values(w.deployment.bases)
    .filter((b) => { const c = w.deployment.countries[b.country]; return b.kind === "naval" && !b.atSea && !b.built && !!c && !!sideOf(c.mapId) && sideOf(c.mapId) !== side; })
    .map((b) => ({ b, km: distanceM(from, b) / KM })).filter((x) => x.km <= subKmh(mine[0]!) * SUB_ORDERS_RULES.reachH).sort((x, y) => x.km - y.km || x.b.id.localeCompare(y.b.id)).slice(0, 6)
    .flatMap(({ b }) => {
      const spot = seaAround(b, SUB_ORDERS_RULES.offPortKm).sort((x, y) => distanceM(from, x) - distanceM(from, y))[0];
      return spot && !submarinesOf(w.deployment).some((x) => sideOf(x.mapId) === side && w.deployment.bases[x.base]?.atSea && distanceM(subState(w, x).post, spot) < SUB_ORDERS_RULES.offPortKm * KM) ? [spot] : [];
    });
  const send = (u: DUnit): boolean => {
    const from = basePosition(w.deployment.bases[u.base]!, t);
    for (const c of prey) {
      if (covering(c) >= SUB_ORDERS_RULES.each || distanceM(from, c) / KM > subKmh(u) * SUB_ORDERS_RULES.reachH) continue;
      const sea = seaRoute(from, c);
      if (!sea || sea.lengthM / KM > subKmh(u) * SUB_ORDERS_RULES.reachH) continue;
      // A station somewhat short of the ships, on the way there.
      const to = [...sea.points].reverse().find((q) => distanceM(q, c) >= SUB_ORDERS_RULES.stationKm * KM && distanceM(q, c) <= SUB_RULES.chaseKm * KM * 0.9) ?? { lat: c.lat, lon: c.lon };
      if (post(u, to)) return true;
    }
    // Nothing known to go after: wait off a port, unless it is at sea already.
    return !w.deployment.bases[u.base]?.atSea && offPorts(from).some((to) => seaRoute(from, to) !== null && post(u, to));
  };
  for (const u of outNow) {
    const st = subState(w, u);
    if (st.phase !== "post" || st.torpedoes < 1 || prey.some((c) => distanceM(st.post, c) <= SUB_RULES.chaseKm * KM)) continue;
    send(u);
  }
  const last = mindOf(w, iso).subS;
  if (outNow.length < book.most && (last === undefined || t - last >= book.gapH * H)) {
    for (const u of mine.filter((x) => !w.deployment.bases[x.base]?.atSea && subState(w, x).torpedoes >= torpedoLoad(x) / 2)) {
      if (!send(u)) continue;
      w = remember(w, iso, { subS: t });
      break;
    }
  }
  return { ...w, timeS: w0.timeS };
}
