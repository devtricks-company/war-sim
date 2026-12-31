/**
 * Weapons stored at each base, and cargo flights that move them.
 *
 * Bombs and air-launched missiles (the weapons in the aircraft loadouts) are kept at bases: an
 * aircraft can only load what its own base holds. At the start each country's stock is shared out
 * over its air bases in proportion to the aircraft there that can carry the weapon. Transport
 * aircraft (C-17, C-5) fly them from one base to another: they take off from their home base,
 * pick the weapons up, fly them to the destination, unload and fly home.
 *
 * Interceptors of land-based air defence are kept at bases too (engine 0.37.0): each battery fires only
 * what is stored where it stands. See magazines.ts, also for sending them by truck. The same goes for the
 * missiles in pods that HIMARS and M270 launchers fire (engine 0.40.0): isSiteStore below means both.
 *
 * Invariant: for every country and weapon kept at bases, the depots add up to the country's stock,
 * except for weapons on a cargo flight or on trucks, which are put in a depot again on delivery.
 * All other missiles and drones fired from the ground or ships stay in the country stock, as before.
 *
 * Interceptors for an ally (step 11): they leave the giver's stock when they are sent and join the
 * ally's when they arrive.
 */
import { EQUIPMENT_BY_ID, isAirWeapon, isPodMissile, loadsFor, type Equipment } from "../data";
import { distanceM } from "./detmath";
import { accessProblem, type DBase, type DUnit, type Deployment, type LatLon, type Outcome, type SideOf } from "./deployment";
import { MISSION_RULES, busyCount, flownPart, launch, makeMission, type Mission, type Plan, type World } from "./missions";
import { } from "./recon";
import { closedReason } from "./repair";
import { hostProblem } from "./politics";
import { wayRound } from "./airway";
import { airfieldFor, haulOn, holdersOf, sendProblem, takeOut, takerAt } from "./magazines";
import { clockText } from "./prewar";

/** Game rules for cargo flights. Not real-world numbers: tune them freely. */
export const CARGO_RULES = {
  /** Hours to load the aircraft at the pick-up base. */
  loadH: 3,
  /** Hours to unload at the destination. */
  unloadH: 2,
  /** Hours on the ground for each fuel stop on a long leg. */
  fuelStopH: 2,
  /** Range of one leg without a stop, as times the combat radius: loaded, and empty. */
  rangeLoaded: 2,
  rangeEmpty: 2.5,
  /** Weight of one interceptor with its canister, kg, by the layer it works in (game values). */
  interceptorKg: { exo: 1500, upper: 900, medium: 500, short: 160, point: 50 } as Readonly<Record<string, number>>,
  /** Missiles in pods weigh this many times more with their share of the pod (a full pod of six rockets weighs about 2.3 t). */
  podFactor: 1.25,
} as const;

const H = 3600;

/** Weapons by base id, then country (ISO3), then weapon id. */
export type Depots = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;

export interface Cargo {
  weapon: string;
  amount: number;
  from: string;
  to: string;
  /** Interceptors or missiles in pods for an ally: the country that gets them. They have left the sender's stock. */
  gift?: string;
  /** Interceptors from or to a site without a runway: the air base where the aircraft loads or unloads. Trucks do the rest. */
  load?: string;
  unload?: string;
  /** Which stop is the pick-up, when a turning point comes between it and the delivery. */
  loadIndex?: number;
  /** How long the trucks drive from the air base where it unloads, and their way. */
  truckS?: number;
  route?: readonly LatLon[];
  /** The same between the pick-up place and the air base where it loads, for a flight that is called back. */
  wayIn?: { truckS: number; route: readonly LatLon[] };
}

export interface CargoOrder {
  /** Transport unit that flies it. */
  unit: string;
  /** Aircraft used. */
  count: number;
  /** Base the weapons are picked up from, and where they go. */
  from: string;
  to: string;
  weapon: string;
  amount: number;
}

/**
 * Shares each country's air weapons over its air bases, by the aircraft there that can carry them, its
 * interceptors over its air defence sites, by the batteries there, and its missiles in pods over the bases with
 * launchers for them, by the pods these launchers carry.
 */
export function initialDepots(d: Deployment, stocks: Readonly<Record<string, Readonly<Record<string, number>>>>): Depots {
  const out: Record<string, Record<string, Record<string, number>>> = {};
  const put = (base: string, country: string, weapon: string, n: number) => {
    if (n <= 0) return;
    const b = (out[base] ??= {});
    const c = (b[country] ??= {});
    c[weapon] = (c[weapon] ?? 0) + n;
  };
  const units = Object.values(d.units).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const country of Object.keys(stocks).sort()) {
    const own = Object.values(d.bases).filter((b) => b.country === country).sort((a, b) => (a.id < b.id ? -1 : 1));
    const airBases = own.filter((b) => b.kind === "air");
    const mine = units.filter((u) => u.country === country);
    for (const weapon of Object.keys(stocks[country]!).sort()) {
      const atSite = isSiteStore(weapon);
      if (!isAirWeapon(weapon) && !atSite) continue;
      const total = stocks[country]![weapon]!;
      if (total <= 0) continue;
      // Aircraft that can carry it, or batteries or launchers that fire it, by base.
      const carriers = new Map<string, number>();
      if (atSite) for (const h of holdersOf(mine, country, weapon)) carriers.set(h.store, (carriers.get(h.store) ?? 0) + h.count);
      else for (const u of mine) {
        if (!d.bases[u.base]) continue;
        if (!loadsFor(u.equipment).some((l) => l.weapon === weapon)) continue;
        carriers.set(u.base, (carriers.get(u.base) ?? 0) + u.count);
      }
      const all = [...carriers.values()].reduce((a, b) => a + b, 0);
      if (all === 0) {
        const home = isInterceptor(weapon) ? own.find((b) => b.kind === "air-defence") ?? airBases[0] ?? own.find((b) => !b.atSea) : atSite ? own.find((b) => b.kind === "army") ?? airBases[0] ?? own.find((b) => !b.atSea) : airBases[0];
        if (home) put(home.id, country, weapon, total);
        continue;
      }
      let given = 0;
      let biggest = "";
      let most = -1;
      for (const [base, n] of [...carriers.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
        const share = Math.floor((total * n) / all);
        put(base, country, weapon, share);
        given += share;
        if (n > most) { most = n; biggest = base; }
      }
      put(biggest, country, weapon, total - given);
    }
  }
  return out;
}

/** How many of a weapon a base holds for a country. */
export function depotAt(w: World, baseId: string, country: string, weapon: string): number {
  return w.depots[baseId]?.[country]?.[weapon] ?? 0;
}

/**
 * Weapons a unit can use: aircraft load air weapons from their own base, and rocket launchers fire the missiles
 * in pods stored where they stand; everything else fired from the ground or ships comes from the country's stock.
 */
export function weaponStock(w: World, u: DUnit, weapon: string): number {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (fromBase(e, weapon)) return depotAt(w, u.base, u.country, weapon);
  return w.stocks[u.country]?.[weapon] ?? 0;
}

/** Whether a unit of this type takes a weapon from the store of its base, not from the stock of its country. */
export function fromBase(e: Equipment | undefined, weapon: string): boolean {
  return (e?.kind === "aircraft" && isAirWeapon(weapon)) || (e?.kind === "launcher" && isPodMissile(weapon));
}

/** Adds (or with a negative n, takes) weapons at a base. */
export function changeDepot(depots: Depots, baseId: string, country: string, weapon: string, n: number): Depots {
  const b = depots[baseId] ?? {};
  const c = b[country] ?? {};
  return { ...depots, [baseId]: { ...b, [country]: { ...c, [weapon]: (c[weapon] ?? 0) + n } } };
}

/** Bombs and air-launched missiles stored at a base, by country, largest first. For interceptors and missiles in pods see magazinesAt. */
export function depotList(w: World, baseId: string): { country: string; weapon: string; count: number }[] {
  const out: { country: string; weapon: string; count: number }[] = [];
  for (const [country, ws] of Object.entries(w.depots[baseId] ?? {})) {
    for (const [weapon, count] of Object.entries(ws)) if (count > 0 && !isSiteStore(weapon)) out.push({ country, weapon, count });
  }
  return out.sort((a, b) => b.count - a.count || (a.weapon < b.weapon ? -1 : 1));
}

export function isTransport(u: DUnit): boolean {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  return e?.kind === "aircraft" && e.role === "transport" && !!e.payloadKg;
}

/** Interceptors of a ground air defence system, which can go to an ally that has the same system. */
export function isInterceptor(weapon: string): boolean {
  const e = EQUIPMENT_BY_ID.get(weapon);
  return e?.kind === "air-defence" && e.platform === "ground";
}

/** What is stored at a base with the batteries or launchers that fire it: interceptors, and missiles in pods for HIMARS and M270. */
export const isSiteStore = (weapon: string): boolean => isInterceptor(weapon) || isPodMissile(weapon);

/** Weight of one weapon in kg, with its share of the pod if it comes in one, or null if the catalogue has none. */
export function weaponKg(weapon: string): number | null {
  const e = EQUIPMENT_BY_ID.get(weapon);
  if (e?.kind === "air-defence" && e.platform === "ground") return CARGO_RULES.interceptorKg[e.layer] ?? null;
  return e?.kind === "missile" && e.weightKg ? e.weightKg.value * (isPodMissile(weapon) ? CARGO_RULES.podFactor : 1) : null;
}

/** Most of a weapon one transport aircraft carries. */
export function perAircraft(u: DUnit, weapon: string): number {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const kg = weaponKg(weapon);
  if (e?.kind !== "aircraft" || !e.payloadKg || !kg) return 0;
  return Math.floor(e.payloadKg.value / kg);
}

/** Bases a cargo flight can use: the country's own or allied air bases on land, ready, on its side. */
export function cargoBaseProblem(w: World, u: DUnit, b: DBase | undefined, sideOf: SideOf): string | null {
  if (!b) return "Unknown base.";
  if (b.atSea || b.kind !== "air") return `${b.name} is not an air base on land: cargo aircraft cannot land there.`;
  if (b.built && b.readyAtS > w.timeS) return `${b.name} is still being built.`;
  return accessProblem(w.deployment, u.country, b, sideOf);
}

const km = (m: number) => Math.round(m / 1000).toLocaleString("en-GB");
const hm = (s: number) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`; };

/** One leg of a cargo flight, straight or over turning points: its length, fuel stops on the way, and how long it takes with them. */
function cargoLeg(e: Extract<Equipment, { kind: "aircraft" }>, a: LatLon, b: LatLon, loaded: boolean, via: readonly LatLon[] = []): { D: number; stops: number; s: number } {
  const D = [...via, b].reduce((x, p) => ({ m: x.m + distanceM(x.at, p), at: p }), { m: 0, at: a }).m;
  const reach = e.combatRadiusKm.value * 1000 * (loaded ? CARGO_RULES.rangeLoaded : CARGO_RULES.rangeEmpty);
  const stops = Math.max(0, Math.ceil(D / reach) - 1);
  return { D, stops, s: D / (e.cruiseSpeedKmh.value / 3.6) + stops * CARGO_RULES.fuelStopH * H };
}

/** Plans a cargo flight: when it picks up and delivers, or why it cannot. */
export function planCargo(w: World, o: CargoOrder, sideOf: SideOf): Outcome<Plan> {
  const u = w.deployment.units[o.unit];
  if (!u) return { ok: false, reason: "Unknown unit." };
  const side = sideOf(u.mapId);
  if (!side) return { ok: false, reason: `${w.deployment.countries[u.country]?.name ?? u.country} is not in the war.` };
  if (!isTransport(u)) return { ok: false, reason: `${u.name} is not a cargo aircraft.` };
  if (u.move) return { ok: false, reason: `${u.name} is moving to another base. Wait until it arrives.` };
  const e = EQUIPMENT_BY_ID.get(u.equipment)!;
  if (e.kind !== "aircraft") return { ok: false, reason: "Not an aircraft." };
  const weapon = EQUIPMENT_BY_ID.get(o.weapon);
  const kg = weaponKg(o.weapon);
  const rounds = isSiteStore(o.weapon);
  if (!weapon || !(isAirWeapon(o.weapon) || rounds) || !kg) return { ok: false, reason: `${weapon?.name ?? o.weapon} is not a bomb or missile that aircraft carry, an interceptor or a missile for rocket launchers.` };
  if (!Number.isInteger(o.amount) || o.amount < 1) return { ok: false, reason: "Choose at least one weapon to carry." };
  if (!Number.isInteger(o.count) || o.count < 1) return { ok: false, reason: "Choose at least one aircraft." };
  const free = u.count - busyCount(w, u.id);
  if (o.count > free) return { ok: false, reason: `${u.name} has ${free} of ${u.count} ready now; the rest are away.` };
  if (o.from === o.to) return { ok: false, reason: "Pick-up and destination are the same base." };
  const home = w.deployment.bases[u.base];
  const from = w.deployment.bases[o.from];
  const to = w.deployment.bases[o.to];
  if (!home || home.atSea) return { ok: false, reason: "Cargo aircraft fly from a base on land." };
  const giver = w.deployment.countries[u.country]?.name ?? u.country;
  // Interceptors and missiles in pods can come from and go to sites without a runway: the aircraft uses the nearest air base, and trucks do the rest.
  let load = from, unload = to, truckToS = 0, truckFromS = 0, truckIn: readonly LatLon[] = [], truckOut: readonly LatLon[] = [];
  if (rounds) {
    const no = sendProblem(w, { country: u.country, from: o.from, to: o.to, weapon: o.weapon, amount: o.amount }, sideOf);
    if (no) return { ok: false, reason: no };
    const a = airfieldFor(w, u, from!, sideOf), b = airfieldFor(w, u, to!, sideOf);
    if (!a || !b) return { ok: false, reason: `No air base your cargo aircraft can use has a road to ${(a ? to : from)!.name}.` };
    load = a.field; truckToS = a.truckS; truckIn = a.route; unload = b.field; truckFromS = b.truckS; truckOut = b.route;
    if (load.id === unload.id) return { ok: false, reason: `${load.name} is the air base for both places: send them by truck.` };
  }
  const stuck = hostProblem(w, u, home, side) ?? closedReason(w, home.id, "aircraft") ?? closedReason(w, load?.id ?? o.from, "aircraft");
  if (stuck) return { ok: false, reason: stuck };
  const p1 = cargoBaseProblem(w, u, load, sideOf);
  if (p1) return { ok: false, reason: p1 };
  const p2 = cargoBaseProblem(w, u, unload, sideOf);
  if (p2) return { ok: false, reason: p2 };
  const taker = rounds ? takerAt(w, u.country, o.to, o.weapon, sideOf) : null;
  const gift = !!taker && taker !== u.country;
  const have = depotAt(w, o.from, u.country, o.weapon);
  if (o.amount > have) return { ok: false, reason: `${from!.name} holds only ${have} ${weapon.name} for ${giver}.` };
  const per = perAircraft(u, o.weapon);
  const need = Math.ceil(o.amount / per);
  if (need > o.count) {
    return { ok: false, reason: `${o.amount} ${weapon.name} weigh ${Math.round((o.amount * kg) / 1000).toLocaleString("en-GB")} t: that needs ${need} ${e.name} (${per} each), not ${o.count}.` };
  }

  const pos = (b: DBase): LatLon => ({ lat: b.lat, lon: b.lon });
  const t0 = w.timeS + MISSION_RULES.aircraftPrepH * H;
  const wp: LatLon[] = [];
  const arrive: number[] = [];
  const leave: number[] = [];
  const labels: string[] = [];
  const lines: string[] = [];
  let t = t0;
  let stops = 0;
  let dist = 0;
  wp.push(pos(home)); arrive.push(w.timeS); leave.push(t0); labels.push(home.name);
  /** Flies on to a base; round enemy countries if a way over a friendly base keeps it out of them. */
  const fly = (b: DBase, loaded: boolean) => {
    const a = wp.at(-1)!, end = pos(b), via = wayRound(w, side, a, end, sideOf);
    const l = cargoLeg(e, a, end, loaded, via ? [via] : []);
    if (via) { const past = Math.round(t + (l.s * distanceM(a, via)) / l.D); wp.push(via); arrive.push(past); leave.push(past); labels.push("Turning point"); }
    t += l.s; stops += l.stops; dist += l.D;
    wp.push(end); arrive.push(t);
    return l;
  };
  // Trucks bring interceptors from a site without a runway: loaded there first, then the drive.
  const readyS = truckToS ? w.timeS + CARGO_RULES.loadH * H + truckToS : 0;
  if (truckToS) lines.push(`Trucks bring them from ${from!.name} to ${load!.name} (${hm(truckToS)}).`);
  if (load!.id !== home.id) {
    const l = fly(load!, false);
    t = Math.max(t, readyS) + CARGO_RULES.loadH * H; leave.push(t); labels.push(`Load at ${load!.name}`);
    lines.push(`Flies empty to ${load!.name} (${km(l.D)} km).`);
  } else {
    // Loading happens at home before take-off.
    t = Math.max(t, readyS) + CARGO_RULES.loadH * H;
    leave[0] = t;
  }
  const loadIndex = wp.length - 1;
  const loaded = fly(unload!, true);
  t += CARGO_RULES.unloadH * H; leave.push(t); labels.push(`Unload at ${unload!.name}`);
  const targetIndex = wp.length - 1;
  fly(home, false);
  leave.push(t); labels.push(home.name);

  const landS = arrive[targetIndex]!;
  if (truckFromS) lines.push(`Lands at ${unload!.name}; trucks take them on to ${to!.name} (${hm(truckFromS)}).`);
  const deliverS = truckFromS ? landS + CARGO_RULES.unloadH * H + truckFromS : landS;
  const why = [
    `${o.count} × ${e.name} carry ${o.amount} ${weapon.name}${isInterceptor(o.weapon) ? " interceptors" : ""} (${Math.round((o.amount * kg) / 1000).toLocaleString("en-GB")} t; up to ${per} per aircraft) from ${from!.name} to ${to!.name}.`,
    ...lines,
    `Loaded leg ${km(loaded.D)} km; delivered in ${hm(deliverS - w.timeS)}, back home in ${hm(t - w.timeS)}.`,
    stops ? `${stops} fuel stop${stops > 1 ? "s" : ""} of ${CARGO_RULES.fuelStopH} h on the way.` : "",
    `${km(dist)} km in all${labels.includes("Turning point") ? ", with a way round enemy countries" : ""}.`,
  ].filter(Boolean).join(" ");
  const m: Mission = makeMission(w, {
    kind: "flight", task: "cargo", side, u, count: o.count, equipment: u.equipment,
    wp, arrive, leave, labels, targetIndex, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: false, why,
  });
  m.cargo = {
    weapon: o.weapon, amount: o.amount, from: from!.id, to: to!.id, ...(gift ? { gift: taker! } : {}),
    ...(load!.id !== from!.id ? { load: load!.id } : {}), ...(loadIndex !== targetIndex - 1 ? { loadIndex } : {}), ...(unload!.id !== to!.id ? { unload: unload!.id, truckS: truckFromS, route: truckOut } : {}),
    ...(load!.id !== from!.id ? { wayIn: { truckS: truckToS, route: truckIn } } : {}),
  };
  return { ok: true, value: { missions: [m], warnings: [], why }, why };
}

/** The country's own cargo aircraft that bring bombs or missiles for aircraft soonest from one air base to another, and as many of them as the weight needs. */
export function quickestCargo(w: World, o: Omit<CargoOrder, "unit" | "count">, country: string, sideOf: SideOf): Outcome<{ order: CargoOrder; arriveS: number }> {
  let best: { order: CargoOrder; arriveS: number; why: string } | null = null, reason = `${w.deployment.countries[country]?.name ?? country} has no cargo aircraft free (C-17 or C-5).`;
  for (const u of Object.values(w.deployment.units)) {
    if (u.country !== country || u.move || !isTransport(u)) continue;
    const per = perAircraft(u, o.weapon);
    if (per < 1 || u.count - busyCount(w, u.id) < 1) continue;
    const order: CargoOrder = { ...o, unit: u.id, count: Math.ceil(o.amount / per) };
    const p = planCargo(w, order, sideOf);
    if (!p.ok) { reason = p.reason; continue; }
    const m = p.value.missions[0]!, arriveS = m.arriveS[m.targetIndex]!;
    if (!best || arriveS < best.arriveS) best = { order, arriveS, why: p.why };
  }
  return best ? { ok: true, value: best, why: best.why } : { ok: false, reason };
}

/**
 * Calls back a cargo flight that is in the air or loading at another base. Still empty, it flies
 * straight home (`loaded` false: its weapons never left the pick-up base). With the weapons on
 * board it takes them back to the base they came from, unloads there and then flies home.
 */
export function planCargoBack(w: World, id: string, note: string): Outcome<{ mission: Mission; loaded: boolean }> {
  const m = w.missions[id];
  const e = m ? EQUIPMENT_BY_ID.get(m.equipment) : undefined;
  if (!m?.cargo || e?.kind !== "aircraft") return { ok: false, reason: "Not a cargo flight." };
  const t = w.timeS;
  if (t >= m.arriveS[m.targetIndex]!) return { ok: false, reason: `${m.name} has already delivered its weapons.` };
  const from = w.deployment.bases[m.cargo.load ?? m.cargo.from];
  if (!from) return { ok: false, reason: "Unknown base." };
  const last = m.waypoints.length - 1;
  const home = m.waypoints[last]!, homeName = m.labels[last]!;
  // Weapons are on board from the moment it leaves the pick-up base: the stop before the delivery.
  const loadIndex = m.cargo.loadIndex ?? m.targetIndex - 1;
  const loaded = t >= m.leaveS[loadIndex]!;
  const part = flownPart(m, t, "Turns back", false);
  const wp = [...part.wp], arrive = [...part.arrive], leave = [...part.leave], labels = [...part.labels];
  let s = t, targetIndex = part.passed - 1;
  /** Back the way it came: over the turning points it has passed between two stops. */
  const fly = (b: LatLon, first: number, last: number, load: boolean) => {
    const a = wp.at(-1)!;
    const via = m.waypoints.slice(first + 1, last).filter((_, i) => m.labels[first + 1 + i] === "Turning point" && m.arriveS[first + 1 + i]! <= t).reverse();
    const l = cargoLeg(e, a, b, load, via);
    let from = a, gone = 0;
    for (const p of via) { gone += distanceM(from, p); from = p; const past = s + (l.s * gone) / l.D; wp.push(p); arrive.push(past); leave.push(past); labels.push("Turning point"); }
    s += l.s;
    wp.push(b); arrive.push(s);
  };
  if (loaded) {
    fly({ lat: from.lat, lon: from.lon }, loadIndex, m.targetIndex, true);
    targetIndex = wp.length - 1;
    s += CARGO_RULES.unloadH * H; leave.push(s); labels.push(`Unload at ${from.name}`);
  }
  fly(home, 0, loadIndex, false);
  leave.push(s); labels.push(homeName);
  const name = EQUIPMENT_BY_ID.get(m.cargo.weapon)?.name ?? m.cargo.weapon;
  const why = loaded
    ? `${note} Takes its ${m.cargo.amount} ${name} back to ${from.name}, unloads them there from ${clockText(arrive[targetIndex]!, w)}, and is home at ${homeName} at ${clockText(s, w)}.`
    : `${note} Flies home empty and lands at ${homeName} at ${clockText(s, w)}. The ${m.cargo.amount} ${name} stay at ${w.deployment.bases[m.cargo.from]?.name ?? from.name}.`;
  const { cargo, ...rest } = m;
  const mission: Mission = {
    ...rest, ...(loaded ? { cargo: { weapon: cargo.weapon, amount: cargo.amount, from: cargo.from, to: cargo.from, ...(cargo.gift ? { gift: m.country } : {}), ...(cargo.load ? { load: cargo.load, unload: cargo.load, truckS: cargo.wayIn?.truckS ?? 0, route: cargo.wayIn?.route ?? [] } : {}) } } : {}),
    waypoints: wp, arriveS: arrive.map(Math.round), leaveS: leave.map(Math.round), labels, targetIndex,
    freeS: Math.round(s + MISSION_RULES.turnaroundH * H), why,
  };
  return { ok: true, value: { mission, loaded }, why };
}

/** Adds (or with a negative n, takes) weapons in a country's stock. */
export function changeStock(stocks: World["stocks"], country: string, weapon: string, n: number): World["stocks"] {
  return { ...stocks, [country]: { ...stocks[country], [weapon]: Math.max(0, (stocks[country]?.[weapon] ?? 0) + n) } };
}

/** Orders a cargo flight: the weapons leave the pick-up base's store now and are counted in the cargo. */
export function orderCargo(w: World, o: CargoOrder, sideOf: SideOf): Outcome<World> {
  const p = planCargo(w, o, sideOf);
  if (!p.ok) return p;
  const u = w.deployment.units[o.unit]!;
  const w2 = launch(w, p.value);
  if (isSiteStore(o.weapon)) return { ok: true, value: takeOut(w2, { country: u.country, from: o.from, to: o.to, weapon: o.weapon, amount: o.amount }, !!p.value.missions[0]!.cargo?.gift), why: p.why };
  return { ok: true, value: { ...w2, depots: changeDepot(w2.depots, o.from, u.country, o.weapon, -o.amount) }, why: p.why };
}

/** Delivers cargo flights that reach their destination in this tick. Aircraft shot down on the way lose their share. */
export function cargoTick(w: World, t: number, tickS: number): World {
  let world = w;
  for (const m of Object.values(w.missions).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))) {
    if (!m.cargo || m.result !== null) continue;
    const at = m.arriveS[m.targetIndex]!;
    if (at > t || at <= t - tickS) continue;
    const name = EQUIPMENT_BY_ID.get(m.cargo.weapon)?.name ?? m.cargo.weapon;
    // At a site without a runway the aircraft unloads at an air base near it, and trucks go on from there.
    const field = m.cargo.unload && world.deployment.bases[m.cargo.unload] ? m.cargo.unload : null;
    const toName = world.deployment.bases[field ?? m.cargo.to]?.name ?? m.cargo.to;
    let result: string;
    let delivered = 0;
    if (m.lost && m.lost.s <= at) {
      result = `${m.name}: shot down on the way. The ${m.cargo.amount} ${name} were lost.`;
    } else {
      const down = (m.downed ?? []).filter((x) => x.s <= at).length;
      delivered = down ? Math.floor((m.cargo.amount * (m.count - down)) / m.count) : m.cargo.amount;
      result = down
        ? `${m.name}: ${m.cancelled ? "brought back" : "delivered"} ${delivered} of ${m.cargo.amount} ${name} to ${toName}; ${down} aircraft were shot down with the rest.`
        : `${m.name}: ${m.cancelled ? "brought back" : "delivered"} ${delivered} ${name} to ${toName}.`;
    }
    const lostN = m.cargo.amount - delivered;
    const gift = m.cargo.gift;
    if (field && delivered) {
      world = haulOn(world, { side: m.side, country: m.country, weapon: m.cargo.weapon, amount: delivered, airfield: field, to: m.cargo.to, truckS: m.cargo.truckS ?? 0, route: m.cargo.route ?? [], ...(gift ? { gift } : {}) }, at);
      result += ` Trucks take them on to ${world.deployment.bases[m.cargo.to]?.name ?? m.cargo.to}, there at ${clockText(world.hauls!.at(-1)!.arriveS, w)}.`;
    }
    // What goes to an ally left its country's stock when the flight was ordered; everything else is still counted in it.
    const stocks = gift ? (field ? world.stocks : changeStock(world.stocks, gift, m.cargo.weapon, delivered))
      : lostN > 0 ? changeStock(world.stocks, m.country, m.cargo.weapon, -lostN) : world.stocks;
    world = {
      ...world,
      stocks,
      depots: delivered && !field ? changeDepot(world.depots, m.cargo.to, gift ?? m.country, m.cargo.weapon, delivered) : world.depots,
      missions: { ...world.missions, [m.id]: { ...m, result } },
    };
  }
  return world;
}
