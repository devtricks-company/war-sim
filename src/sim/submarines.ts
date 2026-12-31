/**
 * Submarines (step 14).
 *
 * A submarine sails alone and slowly, because that keeps it quiet. At its station it listens: sonar hears
 * ships from far away, long before they can hear it. Its side sees them on the map as "Ships heard by
 * sonar", and knows what they are once it is near.
 *
 * With orders to attack it goes after enemy warships near its station by itself: it creeps closer, fires
 * two torpedoes at one ship, and gets away before it does anything else. No air defence stops a torpedo,
 * and one hit is usually the end of a ship. With orders to hold it only listens. Submarines with Tomahawks
 * or Kalibr missiles fire them with the strike planner, like other ships.
 *
 * A diesel submarine has to put up a pipe (snorkel) about once a day to charge its batteries. Then, and
 * after it has fired, it is easier to find. How it is hunted is in asw.ts.
 *
 * The same rules hold for both sides. What each type can do comes from the catalogue; the rest is a game
 * rule in SUB_RULES.
 */
import { EQUIPMENT_BY_ID, shipAsw } from "../data";
import { BOATS_SEEN, BOATS_UNKNOWN, isBoatGroup, sailTo } from "./boats";
import { distanceM } from "./detmath";
import {
  RULES as DEPLOY_RULES, accessProblem, carriesAircraft, formGroup, isSubmarine, shipsAt, submarineOf,
  type DBase, type DUnit, type Deployment, type LatLon, type Outcome, type Side, type SideOf,
} from "./deployment";
import type { DamageReport, Mission, World } from "./missions";
import { Book, RECON_RULES, addNote, basePosition, blur, enemyShips, see, type Contact, type Target } from "./recon";
import { closedFor } from "./repair";
import { roll } from "./random";
import { seaRoute } from "./searoute";
import { SEA_RULES, overSea, seenShipsName } from "./seapatrol";
import { STRIKE_RULES } from "./strike";
import { cellsLeft } from "./supply";
import { SOUND_RULES, addTorpedoes, seaAround, seaState, soundFactor, torpedoOf, torpedoesArriving, underFire, withSea, type SubState } from "./undersea";
import { beforeWar, clockText } from "./prewar";

export const SUB_RULES = {
  /** In deep water sonar hears ships this far away, km, with this chance per five minutes; and tells what they are this near. */
  hearKm: 70,
  hearFind: 0.5,
  nameKm: 30,
  /** How closely it places ships that it only hears, and those that are near, km. */
  farErrorKm: 6,
  nearErrorKm: 1,
  /** It goes after ships this near to its station, km, that somebody has seen or heard this lately, minutes. */
  chaseKm: 100,
  freshMin: 90,
  /** It steers for the new place once the ships are this far from where it is heading, km. */
  followKm: 4,
  /** It fires from this near, km, or from this share of its torpedo's range when that is less; so many torpedoes at one ship. */
  fireKm: 15,
  fireShare: 0.8,
  salvo: 2,
  /** Chance that a torpedo hits a ship that listens for submarines and can fool torpedoes, and other ships. */
  hit: 0.55,
  hitEasy: 0.75,
  /** One torpedo counts as this many missile hits: it breaks a ship's back under water. */
  hitCounts: 2,
  /** A carrier or landing ship in the group is picked this many times as often as an escort. */
  bigShip: 2,
  /** After it has fired or was attacked it gets this far away, km, and stays away this long, hours. */
  evadeKm: 25,
  evadeH: 5,
  /** For so long after it has fired it is easier to hear, minutes. */
  loudMin: 120,
  /** Hours between two times that it needs air, and for how long, by what drives it. */
  snorkel: { diesel: { everyH: 24, forH: 1.5 }, aip: { everyH: 96, forH: 1.5 }, nuclear: null },
  /** Hours in port to take on a full load of torpedoes. */
  reloadH: 24,
  /** Lines kept of what each submarine did. */
  logLength: 14,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const baseIdOf = (contactId: string) => contactId.replace(/^base:/, "");
const km = (m: number) => Math.round(m / KM).toLocaleString("en-GB");

/** What the crew calls ships it only hears. */
export const SHIPS_HEARD = "Ships heard by sonar";

// ------------------------------------------------------------------ the record

const submarines = new WeakMap<Deployment["units"], readonly DUnit[]>();

/** Every submarine that is not sunk, in a fixed order. */
export function submarinesOf(d: Deployment): readonly DUnit[] {
  let list = submarines.get(d.units);
  if (!list) submarines.set(d.units, list = Object.values(d.units).filter((u) => u.count > 0 && isSubmarine(u)).sort((a, b) => a.id.localeCompare(b.id)));
  return list;
}

/** Torpedoes on board when full. */
export const torpedoLoad = (u: DUnit): number => Math.round(submarineOf(u)?.torpedoes.value ?? 0);

/** What a submarine is doing. One that has had no orders yet waits where it is and attacks what comes near. */
export function subState(w: World, u: DUnit): SubState {
  const st = seaState(w).subs[u.id];
  if (st) return st;
  const b = w.deployment.bases[u.base];
  return { mode: "attack", phase: "post", post: b ? { lat: b.lat, lon: b.lon } : { lat: 0, lon: 0 }, torpedoes: torpedoLoad(u), log: [] };
}

/** Changes a submarine's record; `null` takes a field away. */
type Change = { [K in keyof SubState]?: SubState[K] | null };
export function setSub(w: World, u: DUnit, x: Change, text?: string, s = w.timeS): World {
  const st = subState(w, u);
  const next = Object.fromEntries(Object.entries({ ...st, ...x }).filter(([, v]) => v !== null)) as unknown as SubState;
  return withSea(w, { subs: { ...seaState(w).subs, [u.id]: { ...next, log: text ? [...st.log, { s, text }].slice(-SUB_RULES.logLength) : st.log } } });
}

/** Whether a submarine has its snorkel up at time t, to run its diesels. */
export function snorkels(w: World, u: DUnit, t: number): boolean {
  const s = submarineOf(u), every = s ? SUB_RULES.snorkel[s.power] : null;
  if (!every) return false;
  const period = every.everyH * H;
  return (t + roll(w.seed, "snorkel", u.id) * period) % period < every.forH * H;
}

/** The speed of a submarine on its way, km/h. */
export const subKmh = (u: DUnit): number => (submarineOf(u)?.quietKn.value ?? 8) * 1.852;

/** How near it goes before it fires, km. */
export function subFireKm(u: DUnit): number {
  const t = torpedoOf(submarineOf(u)?.torpedo);
  return t ? Math.min(SUB_RULES.fireKm, t.rangeKm.value * SUB_RULES.fireShare) : 0;
}

// ------------------------------------------------------------------ orders

export type SubOrder =
  | { unit: string; act: "sail"; to: LatLon }
  | { unit: string; act: "stop" | "home" | "attack" | "hold" };

/** The nearest port by sea where a submarine takes on torpedoes: one of its own country, or else of an ally. */
export function portFor(w: World, u: DUnit, sideOf: SideOf): { base: DBase; km: number } | null {
  const here = w.deployment.bases[u.base];
  if (!here) return null;
  const from = basePosition(here, w.timeS);
  const ports = Object.values(w.deployment.bases).filter((b) => b.kind === "naval" && !b.atSea && b.readyAtS <= w.timeS && !accessProblem(w.deployment, u.country, b, sideOf) && closedFor(w, b.id, "ship", w.timeS) === null);
  const own = ports.filter((b) => b.country === u.country);
  let best: { base: DBase; km: number } | null = null;
  // The nearest few in a straight line: the way by sea to the others is longer still.
  for (const b of (own.length ? own : ports).sort((x, y) => distanceM(from, x) - distanceM(from, y) || x.id.localeCompare(y.id)).slice(0, 4)) {
    const sea = seaRoute(from, b);
    if (sea && (!best || sea.lengthM / KM < best.km)) best = { base: b, km: sea.lengthM / KM };
  }
  return best;
}

/** Orders to one submarine: sail to a station, stop, go home, attack or only listen. */
export function orderSub(w: World, o: SubOrder, sideOf: SideOf): Outcome<World> {
  const u = w.deployment.units[o.unit];
  if (!u || !isSubmarine(u)) return { ok: false, reason: "That is not a submarine." };
  if (u.count < 1) return { ok: false, reason: `${u.name} is sunk.` };
  if (!sideOf(u.mapId)) return { ok: false, reason: `${w.deployment.countries[u.country]?.name ?? u.country} is not in the war. Put it in a coalition first.` };
  if (u.move) return { ok: false, reason: `${u.name} is on its way to ${w.deployment.bases[u.move.to]?.name}. Wait until it arrives.` };
  const b = w.deployment.bases[u.base];
  if (!b) return { ok: false, reason: "Its base no longer exists." };
  if (b.readyAtS > w.timeS) return { ok: false, reason: `${u.name} is in port or in repair and cannot sail yet. It is ready at ${clockText(b.readyAtS, w)}.` };
  switch (o.act) {
    case "attack":
    case "hold": {
      const why = o.act === "attack" ? `${u.name} attacks enemy warships that come within ${SUB_RULES.chaseKm} km of its station.` : `${u.name} only listens and does not attack.`;
      return { ok: true, why, value: setSub(w, u, { mode: o.act, ...(o.act === "hold" ? { target: null } : {}) }, o.act === "attack" ? "Ordered to attack what comes near." : "Ordered to listen only.") };
    }
    case "stop": {
      if (!b.atSea) return { ok: false, reason: `${u.name} is in port.` };
      const here = basePosition(b, w.timeS);
      const world = { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: { ...b, ...here, move: null } } } };
      return { ok: true, why: `${u.name} stops here. This is its station now.`, value: setSub(world, u, { phase: "post", post: here, target: null, evadeS: null, port: null }, "Ordered to stay here.") };
    }
    case "home": {
      if (!b.atSea) return { ok: false, reason: `${u.name} is in port already.` };
      const p = portFor(w, u, sideOf);
      if (!p) return { ok: false, reason: `${u.name} has no port to go to: none is open that it can reach by sea.` };
      const r = goHome(w, u, p.base, w.timeS, "Ordered home.");
      return r ? { ok: true, value: r, why: `${u.name} goes home to ${p.base.name}: ${Math.round(p.km)} km at ${Math.round(subKmh(u) / 1.852)} knots.` } : { ok: false, reason: `${u.name} finds no way to ${p.base.name}.` };
    }
    case "sail": return sail(w, u, b, o.to);
  }
}

function sail(w: World, u: DUnit, b: DBase, to: LatLon): Outcome<World> {
  if (!overSea(to)) return { ok: false, reason: "That point is on land. Choose a point at sea." };
  let d = w.deployment, id = b.id, note = "";
  const from = basePosition(b, w.timeS);
  const sea = seaRoute(from, to);
  if (!sea) return { ok: false, reason: `${u.name} cannot reach that point by sea. Choose a point it can sail to.` };
  if (!b.atSea) {
    if (closedFor(w, b.id, "ship", w.timeS) !== null) return { ok: false, reason: `The piers at ${b.name} are damaged. Nothing can leave until they are repaired.` };
    const f = formGroup(d, [u.id], b, u.name);
    d = f.d;
    id = f.id;
    note = ` It leaves port at ${b.name} after ${DEPLOY_RULES.shipPrepH} h.`;
  }
  const prep = b.atSea ? 0 : DEPLOY_RULES.shipPrepH;
  const h = sea.lengthM / KM / subKmh(u) + prep;
  const why = `Takes ${h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24 * 10) / 10} days`}: about ${km(sea.lengthM)} km at ${Math.round(subKmh(u) / 1.852)} knots, slowly, to stay quiet.${note}`;
  // The hours to get ready are part of the trip, as for other ships.
  const sailed = sailTo(d, id, to, sea.lengthM / KM / h, w.timeS, why);
  if (!sailed) return { ok: false, reason: `${u.name} cannot reach that point by sea. Choose a point it can sail to.` };
  const world = setSub({ ...w, deployment: sailed }, sailed.units[u.id]!, { phase: "sail", post: { lat: to.lat, lon: to.lon }, target: null, evadeS: null, port: null, torpedoes: subState(w, u).torpedoes }, b.atSea ? "Sails to a new station." : `Left ${b.name} for its station.`);
  return { ok: true, value: world, why };
}

function goHome(w: World, u: DUnit, port: DBase, t: number, text: string): World | null {
  const d = sailTo(w.deployment, u.base, port, subKmh(u), t, `On the way home to ${port.name}.`);
  return d && setSub({ ...w, deployment: d }, u, { phase: "home", port: port.id, target: null, evadeS: null }, `${text} On the way to ${port.name}.`, t);
}

// ------------------------------------------------------------------ the clock

/** Every submarine at one tick: torpedoes arrive, sonar listens, and each does the next thing. */
export function subsTick(w: World, t: number, sideOf: SideOf): World {
  const subs = submarinesOf(w.deployment);
  let world = w;
  for (const m of torpedoesArriving(w, t)) if (!m.aim!.targetId.startsWith("sub:")) world = strikeShip(world, m, sideOf);
  if (!subs.length) return world;
  const ships: Partial<Record<Side, Target[]>> = {};
  for (const u0 of subs) {
    const u = world.deployment.units[u0.id]!;
    const side = sideOf(u.mapId);
    const b = world.deployment.bases[u.base];
    if (!side || !b || u.move || u.count < 1) continue;
    if (!b.atSea) { world = inPort(world, u, b, t); continue; }
    if (b.readyAtS > t) continue;
    const targets = ships[side] ??= enemyShips(world, side, sideOf, t).filter((x) => !isBoatGroup(world.deployment, x.baseId));
    world = listen(world, u, side, basePosition(b, t), targets, t);
    world = act(world, u, side, t, sideOf);
  }
  return world;
}

/** In port: takes on torpedoes, a part of them every hour, and looks to nothing else. */
function inPort(w: World, u: DUnit, b: DBase, t: number): World {
  const st = seaState(w).subs[u.id];
  if (!st || t % H !== 0 || st.torpedoes >= torpedoLoad(u) || closedFor(w, b.id, "ship", t) !== null) return w;
  const full = torpedoLoad(u), now = Math.min(full, st.torpedoes + Math.max(1, Math.ceil(full / SUB_RULES.reloadH)));
  return setSub(w, u, { torpedoes: now }, now === full ? `Has all its ${full} torpedoes again.` : undefined, t);
}

/** Sonar: hears ships far away, and tells what they are when they are near. */
function listen(w: World, u: DUnit, side: Side, pos: LatLon, ships: readonly Target[], t: number): World {
  const book = new Book(w.intel[side]);
  for (const tg of ships) {
    const sound = Math.min(soundFactor(pos), soundFactor(tg.pos));
    const d = distanceM(pos, tg.pos) / KM;
    if (d > SUB_RULES.hearKm * sound || roll(w.seed, "sonar", u.id, tg.id, t) >= SUB_RULES.hearFind) continue;
    const old = book.contacts[tg.id];
    const tracked = !!old && old.goneS === null && old.destroyedS === null && t - old.seenS <= SEA_RULES.trackMin * 60;
    const near = d <= SUB_RULES.nameKm * sound;
    const errorKm = near ? SUB_RULES.nearErrorKm : SUB_RULES.farErrorKm;
    // Something with a closer look has them in sight: nothing new.
    if (tracked && !near && old.errorKm < errorKm) continue;
    const knew = tracked && old.level === "identified";
    see(book, w, tg, {
      level: near ? "identified" : "suspected", pos: blur(w.seed, tg.pos, errorKm, "sonar", u.id, tg.id, t), errorKm, by: `${u.name} (sonar)`, byCountry: u.country, coarse: true,
      ...(tracked ? { tracked: true as const } : {}), ...(near || knew ? {} : { unnamed: SHIPS_HEARD }),
    }, t);
    if (near && !knew) book.note(t, `${u.name} heard ships ${Math.round(d)} km away and knows them by their sound: ${tg.name}.`);
    else if (!near && !tracked && (!old || t - old.seenS > 6 * H)) book.note(t, `${u.name} hears ships with its sonar, about ${Math.round(d)} km away.`);
  }
  return book.changed ? { ...w, intel: { ...w.intel, [side]: book.done() } } : w;
}

/** Whether a contact is ships that a submarine can go after: at sea, there, and no small boats. */
export function subPrey(w: World, c: Contact): boolean {
  return c.kind === "base" && c.goneS === null && c.destroyedS === null && !!w.deployment.bases[baseIdOf(c.id)]?.atSea && c.name !== BOATS_SEEN && c.name !== BOATS_UNKNOWN;
}

/** The next thing a submarine at sea does. */
function act(w: World, u: DUnit, side: Side, t: number, sideOf: SideOf): World {
  const b = w.deployment.bases[u.base]!;
  const st = subState(w, u);
  if (st.phase === "home") return b.move ? w : arrive(w, u, st, t);
  if (st.phase === "evade") {
    if (t < (st.evadeS ?? 0)) return w;
    return backToPost(w, u, st, t, "Quiet again: goes back to its station.");
  }
  if (st.torpedoes < 1) {
    if (cellsLeft(w, u) > 0) return st.phase === "stalk" ? backToPost(w, u, st, t, "No torpedoes left.") : settle(w, u, st, t);
    const p = portFor({ ...w, timeS: t }, u, sideOf);
    const r = p && goHome(w, u, p.base, t, "No torpedoes left.");
    return r ? addNote(r, side, t, `${u.name} has no torpedoes left and goes home to ${p!.base.name}.`) : settle(w, u, st, t);
  }
  const at = basePosition(b, t);
  const prey = st.mode === "attack" && !beforeWar(w) ? Object.values(w.intel[side].contacts)
    .filter((c) => subPrey(w, c) && t - c.seenS <= SUB_RULES.freshMin * 60 && distanceM(st.post, c) <= SUB_RULES.chaseKm * KM && !underFire(w, side, c.id, t, RECON_RULES.tickS))
    .map((c) => ({ c, d: distanceM(at, c) }))
    .sort((x, y) => Number(y.c.id === st.target?.id) - Number(x.c.id === st.target?.id) || x.d - y.d || x.c.id.localeCompare(y.c.id)) : [];
  const x = prey[0];
  if (!x) return st.phase === "stalk" ? backToPost(w, u, st, t, `${st.target ? `Lost ${st.target.name}` : "Nothing near"}: goes back to its station.`) : settle(w, u, st, t);
  const name = seenShipsName(w.deployment.bases[baseIdOf(x.c.id)]?.name ?? x.c.name, x.c);
  const tracked = t - x.c.seenS <= SEA_RULES.trackMin * 60 && x.c.level === "identified";
  if (tracked && x.d <= subFireKm(u) * KM) return fire(w, u, side, st, x.c, name, at, x.d, t);
  // Still far from its station: it goes there first.
  if (st.phase === "sail" && b.move && x.d > SUB_RULES.chaseKm * KM) return w;
  // Not sure enough to fire, or too far: closer.
  let world = w;
  if (st.phase !== "stalk" || st.target?.id !== x.c.id) world = setSub(world, u, { phase: "stalk", target: { id: x.c.id, name } }, `Goes after ${name}, ${km(x.d)} km away.`, t);
  if ((b.move ? distanceM(b.move.to, x.c) : x.d) <= SUB_RULES.followKm * KM) return world;
  const d = sailTo(world.deployment, b.id, { lat: x.c.lat, lon: x.c.lon }, subKmh(u), t, `Creeping closer to ${name}.`);
  return d ? { ...world, deployment: d } : backToPost(w, u, st, t, `No way by sea to ${name}.`);
}

/** Arrived at its station, or still on the way there. */
const settle = (w: World, u: DUnit, st: SubState, t: number): World =>
  st.phase === "sail" && !w.deployment.bases[u.base]!.move ? setSub(w, u, { phase: "post" }, "At its station.", t) : w;

function backToPost(w: World, u: DUnit, st: SubState, t: number, text: string): World {
  const d = sailTo(w.deployment, u.base, st.post, subKmh(u), t, "On the way back to its station.");
  if (d) return setSub({ ...w, deployment: d }, u, { phase: "sail", target: null, evadeS: null }, text, t);
  // No way back from here: this is its station from now on.
  const b = w.deployment.bases[u.base]!, at = basePosition(b, t);
  return setSub({ ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: { ...b, ...at, move: null } } } }, u, { phase: "post", post: at, target: null, evadeS: null }, text, t);
}

function fire(w: World, u: DUnit, side: Side, st: SubState, c: Contact, name: string, at: LatLon, distM: number, t: number): World {
  const s = submarineOf(u)!, torpedo = torpedoOf(s.torpedo)!;
  const n = Math.min(SUB_RULES.salvo, st.torpedoes, Math.round(s.tubes.value));
  const text = `Fired ${n} × ${torpedo.name} at ${name} from ${Math.round(distM / KM)} km.`;
  let world = addTorpedoes(w, {
    side, unit: u, torpedo: torpedo.id, count: n, from: at, at: { lat: c.lat, lon: c.lon }, distM, targetId: c.id, targetName: name,
    name: `${u.name}: ${n} × ${torpedo.name} at ${name}`,
    why: `${u.name} crept to within ${Math.round(distM / KM)} km of ${name} and fired ${n} × ${torpedo.name} at one ship. Torpedoes run under water, so air defence cannot stop them.`,
  }, t);
  world = setSub(world, u, { torpedoes: st.torpedoes - n, loudS: t + SUB_RULES.loudMin * 60 }, text, t);
  return addNote(evade(world, u, c, t, "Gets away from there."), side, t, `${u.name} fired ${n} × ${torpedo.name} at ${name} from ${Math.round(distM / KM)} km.`);
}

/** Gets away from a place, to the point at sea around it that is farthest from there. */
export function evade(w: World, u: DUnit, threat: LatLon, t: number, text: string): World {
  const b = w.deployment.bases[u.base]!;
  const at = basePosition(b, t);
  const points = seaAround(at, SUB_RULES.evadeKm).sort((x, y) => distanceM(threat, y) - distanceM(threat, x));
  let d = w.deployment;
  for (const p of points) {
    const sea = seaRoute(at, p);
    if (!sea || sea.lengthM > 1.5 * SUB_RULES.evadeKm * KM) continue;
    d = sailTo(d, b.id, p, subKmh(u), t, "Getting away.") ?? d;
    break;
  }
  return setSub({ ...w, deployment: d }, u, { phase: "evade", target: null, evadeS: t + SUB_RULES.evadeH * H }, text, t);
}

/** Back in port: it is a unit of the port again. */
function arrive(w: World, u: DUnit, st: SubState, t: number): World {
  const port = st.port ? w.deployment.bases[st.port] : undefined;
  if (!port) return setSub(w, u, { phase: "post", port: null }, undefined, t);
  const world = { ...w, deployment: { ...w.deployment, units: { ...w.deployment.units, [u.id]: { ...u, base: port.id } } } };
  return setSub(world, world.deployment.units[u.id]!, { phase: "post", post: { lat: port.lat, lon: port.lon }, port: null }, `In port at ${port.name}. Takes on torpedoes.`, t);
}

// ------------------------------------------------------------------ what a torpedo does to a ship

/** Torpedoes reach a group of ships: they are fired at one ship, and each hit counts double. */
function strikeShip(w: World, m: Mission, sideOf: SideOf): World {
  const aim = m.aim!, at = m.arriveS[1]!;
  const b = w.deployment.bases[baseIdOf(aim.targetId)];
  const enemy = other(m.side);
  const name = torpedoOf(m.equipment)!.name;
  const report: DamageReport = { target: aim.name, targetId: aim.targetId, baseId: b?.id ?? null, arrived: aim.weapons, hits: 0, parts: [], destroyed: [], damaged: [], stores: [], shareBefore: null, shareAfter: null, missed: "" };
  const done = (world: World, result: string): World => {
    const own = world.intel[m.side], c = own.contacts[aim.targetId];
    const gone = !!b && shipsAt(world.deployment, b.id).length === 0;
    const out = { ...world, missions: { ...world.missions, [m.id]: { ...world.missions[m.id]!, result, report } },
      intel: c ? { ...world.intel, [m.side]: { ...own, contacts: { ...own.contacts, [c.id]: { ...c, struck: result, ...(gone && c.destroyedS === null ? { destroyedS: at } : {}) } } } } : world.intel };
    return addNote(out, m.side, at, result);
  };
  const ships = b ? shipsAt(w.deployment, b.id) : [];
  if (!b || !ships.length || sideOf(ships[0]!.mapId) !== enemy) { report.missed = "nothing was left there"; return done(w, `${aim.weapons} × ${name} at ${aim.name}: missed, nothing was left there.`); }
  const away = distanceM(basePosition(b, at), aim.pos) / KM;
  if (away > SOUND_RULES.seekKm) { report.missed = `the ships had sailed ${Math.round(away)} km`; return done(w, `${aim.weapons} × ${name} at ${aim.name}: missed, the ships had sailed ${Math.round(away)} km on.`); }
  const weight = (u: DUnit) => (carriesAircraft(u) ? SUB_RULES.bigShip : 1);
  let pick = roll(w.seed, "torpedo-ship", m.id) * ships.reduce((n, u) => n + weight(u), 0);
  const ship = ships.find((u) => (pick -= weight(u)) < 0) ?? ships[0]!;
  const e = EQUIPMENT_BY_ID.get(ship.equipment)!;
  const p = shipAsw(ship.equipment) ? SUB_RULES.hit : SUB_RULES.hitEasy;
  for (let i = 0; i < aim.weapons; i++) if (roll(w.seed, "torpedo", m.id, i) < p) report.hits++;
  const chance = `${Math.round(p * 100)}% per torpedo${shipAsw(ship.equipment) ? ": the ship listens for them and has noise makers to fool them" : ": the ship has no sonar and does not hear them coming"}`;
  if (report.hits < 1) {
    report.missed = "the ship turned away in time";
    return addNote(done(w, `${aim.weapons} × ${name} at ${ship.name}: missed. (${chance}.)`), enemy, at, `${ship.name} heard torpedoes and turned away in time. A submarine is near.`);
  }
  report.parts = [{ name: "Ships", hits: report.hits }];
  const outAt = carriesAircraft(ship) ? STRIKE_RULES.carrierHitsOut : STRIKE_RULES.shipHitsOut;
  const hits = (w.shipHits?.[ship.id] ?? 0) + report.hits * SUB_RULES.hitCounts;
  let world: World = { ...w, shipHits: { ...w.shipHits, [ship.id]: hits } };
  const sunk = hits >= outAt - 0.005;
  if (sunk) {
    world = { ...world, deployment: { ...world.deployment, units: { ...world.deployment.units, [ship.id]: { ...ship, count: 0 } } } };
    report.destroyed = [{ unit: ship.id, country: ship.country, equipment: ship.equipment, count: 1, what: "ship" }];
  } else report.damaged = [{ unit: ship.id, country: ship.country, equipment: ship.equipment, hits, outAt }];
  const what = `${report.hits} hit${report.hits === 1 ? "" : "s"}, ${e.name} ${sunk ? "sunk" : "damaged"}`;
  return addNote(done(world, `${aim.weapons} × ${name} at ${aim.name}: ${what}. (${chance}.)`), enemy, at, `${ship.name} was hit by ${report.hits === 1 ? "a torpedo" : `${report.hits} torpedoes`} and ${sunk ? "sank" : "is damaged"}. A submarine is near.`);
}

// ------------------------------------------------------------------ for the screen

/** What a submarine is doing now, in one line. */
export function subStatus(w: World, u: DUnit): string {
  if (u.count < 1) return "Sunk.";
  const b = w.deployment.bases[u.base];
  const st = subState(w, u);
  if (u.move) return `On the way to ${w.deployment.bases[u.move.to]?.name ?? "port"}.`;
  if (!b?.atSea) return st.torpedoes < torpedoLoad(u) ? "In port, taking on torpedoes." : "In port, ready to sail.";
  switch (st.phase) {
    case "sail": return b.move ? `On the way to its station, there at ${clockText(b.move.arriveS, w)}.` : "At its station, listening.";
    case "stalk": return `Creeping closer to ${st.target?.name ?? "enemy ships"}.`;
    case "evade": return `Getting away until ${clockText(st.evadeS ?? w.timeS, w)}.`;
    case "home": return `On the way home to ${w.deployment.bases[st.port ?? ""]?.name ?? "port"}${b.move ? `, there at ${clockText(b.move.arriveS, w)}` : ""}.`;
    case "post": return st.mode === "attack" ? "At its station, waiting for enemy ships." : "At its station, only listening.";
  }
}
