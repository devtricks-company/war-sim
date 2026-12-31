/**
 * Interceptors and missiles in pods at each base, and moving them (engine 0.37.0, pods 0.40.0).
 *
 * Every air defence site keeps its own interceptors: a battery fires only what is stored where it stands.
 * They are kept in the same stores as bombs and air-launched missiles (World.depots, cargo.ts). At the start
 * each country's stock is shared out over its batteries. When one base runs low, more can be sent there:
 *
 * - by truck, when a road through land of the same side leads there;
 * - by cargo aircraft (cargo.ts) otherwise. Trucks do the last part when the site has no runway.
 *
 * A battery that moves takes its share of the store along, at most what its launchers hold. Interceptors on
 * a moving battery, and those on ships that carry a system built for land, have a store of their own.
 *
 * The missiles of the rocket launchers HIMARS and M270 (GMLRS, ATACMS, PrSM and so on) follow the same rules. One
 * launcher fires several types, each from its own pod, so a base with launchers has a store of every type its country
 * has. Launchers that move take one full load of each type along at most, on the launcher and its supply truck.
 * "Share" below means one battery, or one pod on a launcher: what a full load and a fair share are counted by.
 *
 * The same rules hold for the player and the computer. Loading and driving times are game values.
 */
import { EQUIPMENT_BY_ID, forceOf, isPodMissile, perPod, podsFor, type CheckedForces } from "../data";
import { CARGO_RULES, cargoBaseProblem, changeDepot, changeStock, depotAt, isInterceptor, isSiteStore, isTransport, perAircraft, planCargo, quickestCargo, type CargoOrder } from "./cargo";
import { startStock } from "./cover";
import { RULES, accessProblem, isSubGroup, takesLaunchers, unitsAt, type DBase, type DUnit, type Deployment, type LatLon, type Outcome, type Side, type SideOf } from "./deployment";
import { distanceM } from "./detmath";
import { busyCount, type Mission, type World } from "./missions";
import { addNote } from "./recon";
import { roadRoute, type RoadRoute } from "./roadroute";
import { clockText } from "./prewar";

export const MAGAZINE_RULES = {
  /** An airfield this far away at most serves a site without a runway, km. */
  airfieldKm: 800,
  /** Below this share of what its batteries had at the start, a base counts as running low. */
  lowShare: 0.35,
  /** Trucks are chosen unless a flight is quicker by more than this, hours: cargo aircraft are few. */
  truckSlackH: 6,
} as const;

const H = 3600;

/** The store that travels with a unit: a battery or launchers on the move, or a ship. */
export const storeOf = (unitId: string): string => `unit:${unitId}`;

/** How many shares of a store one of this type counts for: 1 for a battery of the system, the pods on a rocket launcher that fires the missile, and 0 for everything else. */
export const sharesOf = (equipment: string, weapon: string): number => (equipment === weapon ? 1 : podsFor(equipment, weapon));

/** What a battery or rocket launcher of this type fires from the store of its base. */
export function firesFrom(equipment: string): readonly string[] {
  const e = EQUIPMENT_BY_ID.get(equipment);
  return e?.kind === "launcher" ? e.loads.map((l) => l.weapon) : isInterceptor(equipment) ? [equipment] : [];
}

/** Interceptors one battery holds in its launchers, or missiles in one pod: a full load for one share. */
export function batteryLoad(weapon: string): number {
  if (isPodMissile(weapon)) return perPod(weapon);
  const e = EQUIPMENT_BY_ID.get(weapon);
  return e?.kind === "air-defence" ? Math.round(e.launchersPerBattery.value * e.interceptorsPerLauncher.value) : 0;
}

/** Units that keep a weapon in store, with their shares: the batteries of a ground system and ships that carry it, or the rocket launchers that fire a missile. */
export function holdersOf(units: readonly DUnit[], country: string, weapon: string): { store: string; count: number }[] {
  const out: { store: string; count: number }[] = [];
  for (const u of units) {
    if (u.country !== country || u.count < 1) continue;
    const shares = sharesOf(u.equipment, weapon);
    if (shares > 0) { out.push({ store: u.base, count: u.count * shares }); continue; }
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (e?.kind === "ship" && e.airDefence.includes(weapon)) out.push({ store: storeOf(u.id), count: u.count });
  }
  return out;
}

/** Shares of a store at a base now (batteries, or pods on rocket launchers): of one country, or of every country. */
export function batteriesAt(d: Deployment, baseId: string, weapon: string, country?: string): number {
  let n = 0;
  for (const u of unitsAt(d, baseId).here) if (country === undefined || u.country === country) n += u.count * sharesOf(u.equipment, weapon);
  return n;
}

export interface MagazineRow {
  country: string;
  weapon: string;
  /** Batteries standing here, and on their way here. For missiles in pods: the pods on the launchers. */
  batteries: number;
  inbound: number;
  /** Batteries or rocket launchers, counted one by one. */
  crews: number;
  crewsInbound: number;
  /** What is in the store, or null when the country file gives no number (they never run out). */
  left: number | null;
  /** What so many batteries or launchers had at the start of the war. */
  start: number;
  low: boolean;
}

const AT_START = new WeakMap<CheckedForces, Map<string, number>>();
/** What one share (a battery, or a pod on a launcher) of a country had at the start of the war: its stock shared out over all of them (and over ships with the system). */
export function startPerBattery(w: Pick<World, "region" | "files">, country: string, weapon: string): number {
  const f = forceOf(w, country);
  if (!f) return 0;
  let known = AT_START.get(f);
  if (!known) AT_START.set(f, known = new Map());
  let n = known.get(weapon);
  if (n === undefined) {
    n = 0;
    for (const u of f.units) {
      const e = EQUIPMENT_BY_ID.get(u.equipment);
      n += Math.max(1, Math.round(u.count.value)) * (e?.kind === "ship" && e.airDefence.includes(weapon) ? 1 : sharesOf(u.equipment, weapon));
    }
    known.set(weapon, n);
  }
  return n > 0 ? startStock(w, country, weapon) / n : 0;
}

/** The air defence systems and rocket launchers at a base, or on their way there, with the missiles in store. */
export function magazinesAt(w: World, baseId: string): MagazineRow[] {
  const rows = new Map<string, MagazineRow>();
  const row = (country: string, weapon: string) => {
    const k = `${country}|${weapon}`;
    let r = rows.get(k);
    if (!r) rows.set(k, r = { country, weapon, batteries: 0, inbound: 0, crews: 0, crewsInbound: 0, left: w.stocks[country]?.[weapon] === undefined ? null : depotAt(w, baseId, country, weapon), start: 0, low: false });
    return r;
  };
  const { here, inbound } = unitsAt(w.deployment, baseId);
  // A rocket launcher can fire many types: only those its country has, or that lie here for it.
  const has = (u: DUnit, weapon: string) => !isPodMissile(weapon) || (w.stocks[u.country]?.[weapon] ?? 0) > 0 || depotAt(w, baseId, u.country, weapon) > 0 || startStock(w, u.country, weapon) > 0;
  for (const u of here) if (u.count > 0) for (const x of firesFrom(u.equipment)) if (has(u, x)) { const r = row(u.country, x); r.batteries += u.count * sharesOf(u.equipment, x); r.crews += u.count; }
  for (const u of inbound) if (u.count > 0) for (const x of firesFrom(u.equipment)) if (has(u, x)) { const r = row(u.country, x); r.inbound += u.count * sharesOf(u.equipment, x); r.crewsInbound += u.count; }
  // Left behind by a battery or launchers that moved or were destroyed.
  for (const [country, by] of Object.entries(w.depots[baseId] ?? {})) for (const [weapon, n] of Object.entries(by)) if (n > 0 && isSiteStore(weapon)) row(country, weapon);
  for (const r of rows.values()) {
    const start = startPerBattery(w, r.country, r.weapon) * r.batteries;
    r.start = isPodMissile(r.weapon) ? Math.floor(start) : Math.round(start);
    r.low = r.left !== null && r.batteries > 0 && r.left <= r.start * MAGAZINE_RULES.lowShare && (r.start > 0 || isInterceptor(r.weapon));
  }
  return [...rows.values()].sort((a, b) => b.batteries - a.batteries || a.weapon.localeCompare(b.weapon) || a.country.localeCompare(b.country));
}

/** Bases of a side whose batteries or launchers are running out of missiles, the emptiest first. */
export function lowMagazines(w: World, side: Side, sideOf: SideOf): (MagazineRow & { base: string })[] {
  const out: (MagazineRow & { base: string })[] = [];
  const seen = new Set<string>();
  for (const u of Object.values(w.deployment.units)) {
    if (!firesFrom(u.equipment).length || u.move || u.count < 1 || seen.has(u.base) || sideOf(u.mapId) !== side) continue;
    seen.add(u.base);
    for (const r of magazinesAt(w, u.base)) if (r.low && sideOf(w.deployment.countries[r.country]?.mapId ?? "") === side) out.push({ ...r, base: u.base });
  }
  const share = (r: MagazineRow) => (r.left ?? 0) / Math.max(1, r.start);
  return out.sort((a, b) => share(a) - share(b) || b.batteries - a.batteries || a.base.localeCompare(b.base) || a.weapon.localeCompare(b.weapon));
}

/**
 * Whose batteries or launchers at a base would fire missiles sent there: the sender's own, else those of an ally.
 * Also those on their way there. Missiles in pods may lie ready where launchers can stand, for some that come later.
 */
export function takerAt(w: World, country: string, baseId: string, weapon: string, sideOf: SideOf): string | null {
  const side = sideOf(w.deployment.countries[country]?.mapId ?? "");
  if (!side) return null;
  const { here, inbound } = unitsAt(w.deployment, baseId);
  const isos = new Set([...here, ...inbound].filter((u) => sharesOf(u.equipment, weapon) > 0 && u.count > 0 && sideOf(u.mapId) === side).map((u) => u.country));
  if (isos.has(country)) return country;
  const b = w.deployment.bases[baseId];
  return b && isos.has(b.country) ? b.country : [...isos].sort()[0] ?? (b && isPodMissile(weapon) && takesLaunchers(b) ? country : null);
}

// ------------------------------------------------------------------ batteries and launchers that move

/** A battery or launchers that have just been ordered to move take their share of the store along (takesAlong). */
export function loadUp(w: World, unitId: string): World {
  const u = w.deployment.units[unitId];
  if (!u?.move) return w;
  let depots = w.depots;
  for (const { weapon, n } of takesAlong(w, u, u.count)) depots = changeDepot(changeDepot(depots, u.base, u.country, weapon, -n), storeOf(u.id), u.country, weapon, n);
  return depots === w.depots ? w : { ...w, depots };
}

/** What `count` of a unit take along from where they stand: their share of the store, at most one full load of each type. */
export function takesAlong(w: World, u: DUnit, count: number): { weapon: string; n: number }[] {
  const out: { weapon: string; n: number }[] = [];
  if (count < 1) return out;
  for (const weapon of firesFrom(u.equipment)) {
    const mine = count * sharesOf(u.equipment, weapon), have = depotAt(w, u.base, u.country, weapon);
    // Those that stand here, and the ones that go: they are not counted any more once their move is ordered.
    const all = batteriesAt(w.deployment, u.base, weapon, u.country) + (u.move ? mine : 0);
    const n = Math.min(Math.floor((have * mine) / Math.max(all, mine)), batteryLoad(weapon) * mine);
    if (n > 0) out.push({ weapon, n });
  }
  return out;
}

/** The same in words: "96 interceptors", or "60 GMLRS M31 and 10 ATACMS (unitary)". */
export function loadText(list: readonly { weapon: string; n: number }[], interceptors = "interceptors"): string {
  const parts = list.map((x) => `${x.n.toLocaleString("en-GB")} ${isInterceptor(x.weapon) ? interceptors : nameOf(x.weapon)}`);
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** Batteries and launchers that have arrived put what they brought into the store of their new base. */
export function unloadTick(w: World): World {
  let depots = w.depots;
  for (const u of movers(w.deployment, depots)) {
    const by = depots[storeOf(u.id)]?.[u.country] ?? {};
    for (const [weapon, n] of Object.entries(by)) {
      if (n > 0) depots = changeDepot(changeDepot(depots, storeOf(u.id), u.country, weapon, -n), u.base, u.country, weapon, n);
    }
  }
  return depots === w.depots ? w : { ...w, depots };
}
function movers(d: Deployment, depots: World["depots"]): DUnit[] {
  const out: DUnit[] = [];
  for (const key of Object.keys(depots)) {
    const u = key.startsWith("unit:") ? d.units[key.slice(5)] : undefined;
    if (u && u.cls !== "ship" && !u.move) out.push(u);
  }
  return out;
}

// ------------------------------------------------------------------ by truck

export interface HaulOrder {
  /** Whose missiles they are. */
  country: string;
  from: string;
  to: string;
  weapon: string;
  amount: number;
}

/** Trucks with interceptors or missiles in pods, on their way. */
export interface Haul extends HaulOrder {
  id: string;
  side: Side;
  /** They go to an ally: the country that gets them. They have left the sender's stock. */
  gift?: string;
  /** The way by road, from start to end. */
  route: readonly LatLon[];
  /** When they were ordered (or came off the aircraft), when the trucks drive off, and when all is unloaded. */
  orderedS: number;
  departS: number;
  arriveS: number;
  /** They came by air: these trucks only drive the last part from the airfield. */
  flown?: true;
  /** Called back: on the way to the store they came from. */
  back?: true;
  why: string;
}

const hm = (s: number) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`; };
const km = (m: number) => Math.round(m / 1000).toLocaleString("en-GB");
const nameOf = (weapon: string) => EQUIPMENT_BY_ID.get(weapon)?.name ?? weapon;
/** "THAAD interceptors", "ATACMS (unitary)". */
export const storeName = (weapon: string): string => `${nameOf(weapon)}${isInterceptor(weapon) ? " interceptors" : ""}`;

/** Seconds of driving along a way by road. */
export const driveS = (r: RoadRoute): number => Math.round(((r.lengthM * RULES.roadFactor) / 1000 / RULES.roadKmh) * H);

/** The way trucks of a country drive between two bases, or why they cannot. */
function drive(d: Deployment, country: string, a: DBase, b: DBase, sideOf: SideOf): Outcome<RoadRoute> {
  const r = roadRoute(d, country, a, b, sideOf);
  if (typeof r !== "string") return { ok: true, value: r, why: "" };
  return { ok: false, reason: `${r[0]!.toUpperCase()}${r.slice(1)} in the way by road from ${a.name} to ${b.name}.` };
}

/** What stops interceptors or missiles in pods from being sent to a base at all, by road or by air. */
export function sendProblem(w: World, o: HaulOrder, sideOf: SideOf): string | null {
  const d = w.deployment;
  const from = d.bases[o.from], to = d.bases[o.to], owner = d.countries[o.country];
  if (!from || !to) return "Unknown base.";
  if (!owner || !sideOf(owner.mapId)) return `${owner?.name ?? o.country} is not in the war.`;
  if (!isSiteStore(o.weapon)) return `${nameOf(o.weapon)} is not an interceptor of a land-based air defence system, nor a missile for rocket launchers.`;
  if (from.id === to.id) return "Pick-up and destination are the same base.";
  if (from.fallen || to.fallen) return `${(from.fallen ? from : to).name} is in the enemy's hands.`;
  if (to.built && to.readyAtS > w.timeS) return `${to.name} is still being built.`;
  if (to.atSea || isSubGroup(d, to.id)) return "Ships fill up in port, not from here.";
  const access = accessProblem(d, o.country, to, sideOf);
  if (access) return access;
  if (!takerAt(w, o.country, to.id, o.weapon, sideOf)) return isPodMissile(o.weapon) ? `Rocket launchers cannot stand at ${to.name}, so nothing could fire them there.` : `No ${nameOf(o.weapon)} battery of your side is at ${to.name} or on its way there, so nothing could fire them. Move a battery there first.`;
  if (!Number.isInteger(o.amount) || o.amount < 1) return "Choose at least one missile.";
  const have = depotAt(w, from.id, o.country, o.weapon);
  return o.amount > have ? `${from.name} holds only ${have} ${storeName(o.weapon)} of ${owner.name}.` : null;
}

/** Plans sending interceptors or missiles in pods by truck: when they are there, or why it cannot be done. */
export function planHaul(w: World, o: HaulOrder, sideOf: SideOf): Outcome<Haul> {
  const no = sendProblem(w, o, sideOf);
  if (no) return { ok: false, reason: no };
  const from = w.deployment.bases[o.from]!, to = w.deployment.bases[o.to]!;
  const road = drive(w.deployment, o.country, from, to, sideOf);
  if (!road.ok) return { ok: false, reason: `${road.reason} Send them with cargo aircraft.` };
  const taker = takerAt(w, o.country, to.id, o.weapon, sideOf)!;
  const departS = w.timeS + CARGO_RULES.loadH * H, arriveS = departS + driveS(road.value) + CARGO_RULES.unloadH * H;
  const why = `Trucks take ${o.amount} ${storeName(o.weapon)} from ${from.name} to ${to.name}: about ${km(road.value.lengthM * RULES.roadFactor)} km by road at ${RULES.roadKmh} km/h, plus ${CARGO_RULES.loadH} h to load and ${CARGO_RULES.unloadH} h to unload. There in ${hm(arriveS - w.timeS)}.`;
  return {
    ok: true, why,
    value: {
      id: `h${w.nextId}`, side: sideOf(w.deployment.countries[o.country]!.mapId)!, country: o.country, from: from.id, to: to.id, weapon: o.weapon, amount: o.amount,
      ...(taker !== o.country ? { gift: taker } : {}), route: road.value.points, orderedS: w.timeS, departS, arriveS, why,
    },
  };
}

/** Sends missiles by truck: they leave the store now. */
export function orderHaul(w: World, o: HaulOrder, sideOf: SideOf): Outcome<World> {
  const p = planHaul(w, o, sideOf);
  if (!p.ok) return p;
  return { ok: true, why: p.why, value: { ...takeOut(w, o, !!p.value.gift), hauls: [...(w.hauls ?? []), p.value], nextId: w.nextId + 1 } };
}

/** Takes missiles out of a base's store, and out of the country's stock when they go to an ally. */
export function takeOut(w: World, o: HaulOrder, gift: boolean): World {
  return {
    ...w, depots: changeDepot(w.depots, o.from, o.country, o.weapon, -o.amount),
    ...(gift ? { stocks: changeStock(w.stocks, o.country, o.weapon, -o.amount) } : {}),
  };
}

/** Missiles that came off an aircraft at an airfield and go on by truck to a site without a runway. */
export function haulOn(w: World, x: { side: Side; country: string; weapon: string; amount: number; airfield: string; to: string; truckS: number; route: readonly LatLon[]; gift?: string }, t: number): World {
  const a = w.deployment.bases[x.airfield]!, b = w.deployment.bases[x.to]!;
  const departS = t + CARGO_RULES.unloadH * H, arriveS = departS + x.truckS;
  const haul: Haul = {
    id: `h${w.nextId}`, side: x.side, country: x.country, from: a.id, to: b.id, weapon: x.weapon, amount: x.amount, ...(x.gift ? { gift: x.gift } : {}), flown: true,
    route: x.route, orderedS: t, departS, arriveS,
    why: `Flown to ${a.name}; trucks take the ${x.amount} ${storeName(x.weapon)} on to ${b.name}, there at ${clockText(arriveS, w)}.`,
  };
  return { ...w, hauls: [...(w.hauls ?? []), haul], nextId: w.nextId + 1 };
}

/** What calling trucks back would do now: what is cancelled and what happens, in words, and the trucks on their way back (null: they have not left). */
export function planHaulBack(w: World, id: string): Outcome<{ what: string; lines: string[]; back: Haul | null }> {
  const h = w.hauls?.find((x) => x.id === id);
  if (!h) return { ok: false, reason: "These trucks have already arrived." };
  if (h.back) return { ok: false, reason: "These trucks are already on their way back." };
  const from = w.deployment.bases[h.from]!, load = `${h.amount} ${storeName(h.weapon)}`;
  const what = `the trucks with ${load} to ${w.deployment.bases[h.to]?.name ?? h.to}`;
  const plan = (line: string, back: Haul | null): Outcome<{ what: string; lines: string[]; back: Haul | null }> => {
    const why = `Trucks called back at ${clockText(w.timeS, w)}. ${line}`;
    return { ok: true, why, value: { what, lines: [line], back: back && { ...back, why } } };
  };
  if (w.timeS < h.departS) return plan(`They have not left yet: the ${load} stay at ${from.name}.`, null);
  // The way back takes as long as they have driven so far; drawn as the same road the other way.
  const whole = roadEndS(h) - h.departS, driven = Math.min(whole, w.timeS - h.departS);
  const arriveS = w.timeS + driven + CARGO_RULES.unloadH * H;
  return plan(`They turn round now and bring the ${load} back to ${from.name} at ${clockText(arriveS, w)}.`, {
    ...h, to: h.from, route: [...h.route].reverse(), back: true, ...(h.gift ? { gift: h.country } : {}),
    orderedS: w.timeS, departS: w.timeS - (whole - driven), arriveS,
  });
}

/** Calls trucks back: not yet left, the missiles are in the store again at once; on the road, they turn round. */
export function orderHaulBack(w: World, id: string): Outcome<World> {
  const p = planHaulBack(w, id);
  if (!p.ok) return p;
  const h = w.hauls!.find((x) => x.id === id)!, back = p.value.back;
  if (back) return { ok: true, why: p.why, value: { ...w, hauls: w.hauls!.map((x) => (x === h ? back : x)) } };
  return { ok: true, why: p.why, value: putIn({ ...w, hauls: w.hauls!.filter((x) => x !== h) }, { ...h, to: h.from, ...(h.gift ? { gift: h.country } : {}) }) };
}

function putIn(w: World, h: Haul): World {
  return { ...w, depots: changeDepot(w.depots, h.to, h.gift ?? h.country, h.weapon, h.amount), ...(h.gift ? { stocks: changeStock(w.stocks, h.gift, h.weapon, h.amount) } : {}) };
}

/** When trucks reach the other base and start to unload. Those that come from an aircraft have been unloaded once and only drive. */
export const roadEndS = (h: Haul): number => (h.flown ? h.arriveS : h.arriveS - CARGO_RULES.unloadH * H);

/** How far along the road trucks are, 0 to 1. */
export function haulProgress(h: Haul, t: number): number {
  return Math.max(0, Math.min(1, (t - h.departS) / Math.max(1, roadEndS(h) - h.departS)));
}

/** Trucks that arrive fill the store of the base. A base lost in the meantime: they turn back. */
export function haulTick(w: World, t: number): World {
  if (!w.hauls?.length) return w;
  let world = w;
  for (const h of w.hauls) {
    if (h.arriveS > t) continue;
    world = { ...world, hauls: world.hauls!.filter((x) => x.id !== h.id) };
    const lost = world.deployment.bases[h.to]?.fallen && !h.back;
    world = putIn(world, lost ? { ...h, to: h.from, ...(h.gift ? { gift: h.country } : {}) } : h);
    const place = world.deployment.bases[lost ? h.from : h.to]?.name ?? h.to;
    world = addNote(world, h.side, t, `Trucks ${h.back || lost ? "brought back" : "delivered"} ${h.amount} ${storeName(h.weapon)} to ${place}.`);
  }
  return world;
}

// ------------------------------------------------------------------ the airfield of a site

/** The air base that serves a place for cargo aircraft, and how long trucks take between them. Null when there is none. */
export function airfieldFor(w: World, u: DUnit, b: DBase, sideOf: SideOf): { field: DBase; truckS: number; route: readonly LatLon[] } | null {
  if (cargoBaseProblem(w, u, b, sideOf) === null) return { field: b, truckS: 0, route: [] };
  if (b.atSea) return null;
  const near = Object.values(w.deployment.bases)
    .filter((x) => x.kind === "air" && !x.fallen && x.readyAtS <= w.timeS && distanceM(x, b) <= MAGAZINE_RULES.airfieldKm * 1000)
    .sort((x, y) => distanceM(x, b) - distanceM(y, b) || x.id.localeCompare(y.id));
  for (const x of near) {
    if (cargoBaseProblem(w, u, x, sideOf) !== null) continue;
    const r = drive(w.deployment, u.country, x, b, sideOf);
    if (r.ok) return { field: x, truckS: driveS(r.value), route: r.value.points };
  }
  return null;
}

// ------------------------------------------------------------------ the quickest way

/** How interceptors or missiles in pods get from one base to another soonest: by truck, or with one of the country's own cargo aircraft if that saves enough time. */
export type Way = { by: "truck"; order: HaulOrder; arriveS: number; why: string } | { by: "air"; order: CargoOrder; arriveS: number; why: string };

export function quickestWay(w: World, o: HaulOrder, sideOf: SideOf): Outcome<Way> {
  const no = sendProblem(w, o, sideOf);
  if (no) return { ok: false, reason: no };
  const road = planHaul(w, o, sideOf);
  let best: Way | null = road.ok ? { by: "truck", order: o, arriveS: road.value.arriveS, why: road.why } : null;
  let reason = road.ok ? "" : road.reason;
  let planes = 0;
  for (const u of Object.values(w.deployment.units)) {
    if (u.country !== o.country || u.move || !isTransport(u)) continue;
    const free = u.count - busyCount(w, u.id), per = perAircraft(u, o.weapon);
    if (free < 1 || per < 1) continue;
    planes++;
    const order: CargoOrder = { unit: u.id, count: Math.ceil(o.amount / per), from: o.from, to: o.to, weapon: o.weapon, amount: o.amount };
    const p = planCargo(w, order, sideOf);
    if (!p.ok) { if (!best) reason = p.reason; continue; }
    const arriveS = deliveredS(p.value.missions[0]!);
    const slack = best?.by === "truck" ? MAGAZINE_RULES.truckSlackH * H : 0;
    if (!best || arriveS < best.arriveS - slack) best = { by: "air", order, arriveS, why: p.why };
  }
  if (best) return { ok: true, value: best, why: best.why };
  return { ok: false, reason: planes ? reason : `${reason.replace(" Send them with cargo aircraft.", "")} ${w.deployment.countries[o.country]!.name} has no cargo aircraft free.` };
}

/** The quickest way to bring any missiles or bombs that bases keep: those of ground units by truck or aircraft, those of aircraft always by cargo aircraft. */
export function bringWay(w: World, p: Omit<HaulOrder, "to">, to: string, sideOf: SideOf): Outcome<Way> {
  if (isSiteStore(p.weapon)) return quickestWay(w, { country: p.country, from: p.from, to, weapon: p.weapon, amount: p.amount }, sideOf);
  const r = quickestCargo(w, { from: p.from, to, weapon: p.weapon, amount: p.amount }, p.country, sideOf);
  return r.ok ? { ok: true, why: r.why, value: { by: "air", ...r.value, why: r.why } } : r;
}

/** When what a cargo flight carries is in the store: at landing, or after the trucks have driven on from the airfield. */
export function deliveredS(m: Mission): number {
  const landS = m.arriveS[m.targetIndex]!;
  return m.cargo?.unload ? landS + CARGO_RULES.unloadH * H + (m.cargo.truckS ?? 0) : landS;
}
