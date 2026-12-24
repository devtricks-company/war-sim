/**
 * Weapons stored at each base, and cargo flights that move them.
 *
 * Bombs and air-launched missiles (the weapons in the aircraft loadouts) are kept at bases: an
 * aircraft can only load what its own base holds. At the start each country's stock is shared out
 * over its air bases in proportion to the aircraft there that can carry the weapon. Transport
 * aircraft (C-17, C-5) fly them from one base to another: they take off from their home base,
 * pick the weapons up, fly them to the destination, unload and fly home.
 *
 * Invariant: for every country and air weapon, the depots add up to the country's stock, except
 * for weapons on a cargo flight (counted in the cargo, not in a depot), which are handed back on
 * delivery. Missiles, drones and interceptors fired from the ground or ships stay in the country
 * stock, as before.
 *
 * Interceptors for an ally (step 11): transport aircraft also fly interceptors from their own country's
 * stock to a base of an ally that uses the same system. They leave the giver's stock when the flight
 * is ordered and join the ally's when it arrives.
 */
import { EQUIPMENT_BY_ID, isAirWeapon, loadsFor, type Equipment } from "../data";
import { distanceM } from "./detmath";
import { accessProblem, type DBase, type DUnit, type Deployment, type LatLon, type Outcome, type SideOf } from "./deployment";
import { MISSION_RULES, busyCount, flownPart, launch, makeMission, type Mission, type Plan, type World } from "./missions";
import { clockText } from "./recon";
import { closedReason } from "./repair";
import { hostProblem } from "./politics";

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
} as const;

const H = 3600;

/** Weapons by base id, then country (ISO3), then weapon id. */
export type Depots = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;

export interface Cargo {
  weapon: string;
  amount: number;
  from: string;
  to: string;
  /** Interceptors for an ally: the country that gets them. */
  gift?: string;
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

/** Shares each country's air weapons over its air bases, by the aircraft there that can carry them. */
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
    const airBases = Object.values(d.bases).filter((b) => b.country === country && b.kind === "air").sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const weapon of Object.keys(stocks[country]!).sort()) {
      if (!isAirWeapon(weapon)) continue;
      const total = stocks[country]![weapon]!;
      if (total <= 0) continue;
      // Aircraft that can carry it, by base.
      const carriers = new Map<string, number>();
      for (const u of units) {
        if (u.country !== country || !d.bases[u.base]) continue;
        if (!loadsFor(u.equipment).some((l) => l.weapon === weapon)) continue;
        carriers.set(u.base, (carriers.get(u.base) ?? 0) + u.count);
      }
      const all = [...carriers.values()].reduce((a, b) => a + b, 0);
      if (all === 0) {
        const home = airBases[0];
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
 * Weapons a unit can use: aircraft load air weapons from their own base; everything else (missiles
 * fired from the ground or ships) comes from the country's stock.
 */
export function weaponStock(w: World, u: DUnit, weapon: string): number {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (e?.kind === "aircraft" && isAirWeapon(weapon)) return depotAt(w, u.base, u.country, weapon);
  return w.stocks[u.country]?.[weapon] ?? 0;
}

/** Adds (or with a negative n, takes) weapons at a base. */
export function changeDepot(depots: Depots, baseId: string, country: string, weapon: string, n: number): Depots {
  const b = depots[baseId] ?? {};
  const c = b[country] ?? {};
  return { ...depots, [baseId]: { ...b, [country]: { ...c, [weapon]: (c[weapon] ?? 0) + n } } };
}

/** Weapons stored at a base, by country, largest first. */
export function depotList(w: World, baseId: string): { country: string; weapon: string; count: number }[] {
  const out: { country: string; weapon: string; count: number }[] = [];
  for (const [country, ws] of Object.entries(w.depots[baseId] ?? {})) {
    for (const [weapon, count] of Object.entries(ws)) if (count > 0) out.push({ country, weapon, count });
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

/** Allies that use the same air defence system as a country, and so can take its interceptors. */
export function alliesWith(w: World, country: string, weapon: string, sideOf: SideOf): string[] {
  const side = sideOf(w.deployment.countries[country]?.mapId ?? "");
  if (!side || !isInterceptor(weapon)) return [];
  const out = new Set<string>();
  for (const u of Object.values(w.deployment.units)) if (u.country !== country && u.count > 0 && u.equipment === weapon && sideOf(u.mapId) === side) out.add(u.country);
  return [...out].sort();
}

/** Weight of one weapon in kg, or null if the catalogue has none. */
export function weaponKg(weapon: string): number | null {
  const e = EQUIPMENT_BY_ID.get(weapon);
  if (e?.kind === "air-defence" && e.platform === "ground") return CARGO_RULES.interceptorKg[e.layer] ?? null;
  return e?.kind === "missile" && e.weightKg ? e.weightKg.value : null;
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

/** One leg of a cargo flight: its length, fuel stops on the way, and how long it takes with them. */
function cargoLeg(e: Extract<Equipment, { kind: "aircraft" }>, a: LatLon, b: LatLon, loaded: boolean): { D: number; stops: number; s: number } {
  const D = distanceM(a, b);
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
  const gift = isInterceptor(o.weapon);
  if (!weapon || !(isAirWeapon(o.weapon) || gift) || !kg) return { ok: false, reason: `${weapon?.name ?? o.weapon} is not a bomb or missile that aircraft carry, nor an interceptor.` };
  if (!Number.isInteger(o.amount) || o.amount < 1) return { ok: false, reason: "Choose at least one weapon to carry." };
  if (!Number.isInteger(o.count) || o.count < 1) return { ok: false, reason: "Choose at least one aircraft." };
  const free = u.count - busyCount(w, u.id);
  if (o.count > free) return { ok: false, reason: `${u.name} has ${free} of ${u.count} ready now; the rest are away.` };
  if (o.from === o.to) return { ok: false, reason: "Pick-up and destination are the same base." };
  const home = w.deployment.bases[u.base];
  const from = w.deployment.bases[o.from];
  const to = w.deployment.bases[o.to];
  if (!home || home.atSea) return { ok: false, reason: "Cargo aircraft fly from a base on land." };
  const stuck = hostProblem(w, u, home, side) ?? closedReason(w, home.id, "aircraft") ?? closedReason(w, o.from, "aircraft");
  if (stuck) return { ok: false, reason: stuck };
  const p1 = cargoBaseProblem(w, u, from, sideOf);
  if (p1) return { ok: false, reason: p1 };
  const p2 = cargoBaseProblem(w, u, to, sideOf);
  if (p2) return { ok: false, reason: p2 };
  const giver = w.deployment.countries[u.country]?.name ?? u.country;
  if (gift) {
    const taker = w.deployment.countries[to!.country]?.name ?? to!.country;
    if (to!.country === u.country) return { ok: false, reason: `${giver}'s batteries already share its interceptors. Choose a base of an ally.` };
    if (!alliesWith(w, u.country, o.weapon, sideOf).includes(to!.country)) return { ok: false, reason: `${taker} has no ${weapon.name} batteries and cannot use them.` };
  }
  const have = gift ? w.stocks[u.country]?.[o.weapon] ?? 0 : depotAt(w, o.from, u.country, o.weapon);
  if (o.amount > have) return { ok: false, reason: gift ? `${giver} has only ${have} ${weapon.name} interceptors.` : `${from!.name} holds only ${have} ${weapon.name} for ${giver}.` };
  const per = perAircraft(u, o.weapon);
  const need = Math.ceil(o.amount / per);
  if (need > o.count) {
    return { ok: false, reason: `${o.amount} ${weapon.name} weigh ${Math.round((o.amount * kg) / 1000).toLocaleString("en-GB")} t: that needs ${need} ${e.name} (${per} each), not ${o.count}.` };
  }

  const leg = (a: LatLon, b: LatLon, loaded: boolean) => cargoLeg(e, a, b, loaded);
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
  if (from!.id !== home.id) {
    const l = leg(pos(home), pos(from!), false);
    t += l.s; stops += l.stops; dist += l.D;
    wp.push(pos(from!)); arrive.push(t); t += CARGO_RULES.loadH * H; leave.push(t); labels.push(`Load at ${from!.name}`);
    lines.push(`Flies empty to ${from!.name} (${km(l.D)} km).`);
  } else {
    // Loading happens at home before take-off.
    t += CARGO_RULES.loadH * H;
    leave[0] = t;
  }
  const loaded = leg(pos(from!), pos(to!), true);
  t += loaded.s; stops += loaded.stops; dist += loaded.D;
  wp.push(pos(to!)); arrive.push(t); t += CARGO_RULES.unloadH * H; leave.push(t); labels.push(`Unload at ${to!.name}`);
  const targetIndex = wp.length - 1;
  const back = leg(pos(to!), pos(home), false);
  t += back.s; stops += back.stops; dist += back.D;
  wp.push(pos(home)); arrive.push(t); leave.push(t); labels.push(home.name);

  const deliverS = arrive[targetIndex]!;
  const why = [
    `${o.count} × ${e.name} carry ${o.amount} ${weapon.name}${gift ? " interceptors" : ""} (${Math.round((o.amount * kg) / 1000).toLocaleString("en-GB")} t; up to ${per} per aircraft) from ${from!.name} to ${to!.name}.`,
    ...lines,
    `Loaded leg ${km(loaded.D)} km; delivered in ${hm(deliverS - w.timeS)}, back home in ${hm(t - w.timeS)}.`,
    stops ? `${stops} fuel stop${stops > 1 ? "s" : ""} of ${CARGO_RULES.fuelStopH} h on the way.` : "",
    `${km(dist)} km in all.`,
  ].filter(Boolean).join(" ");
  const m: Mission = makeMission(w, {
    kind: "flight", task: "cargo", side, u, count: o.count, equipment: u.equipment,
    wp, arrive, leave, labels, targetIndex, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: false, why,
  });
  m.cargo = { weapon: o.weapon, amount: o.amount, from: from!.id, to: to!.id, ...(gift ? { gift: to!.country } : {}) };
  return { ok: true, value: { missions: [m], warnings: [], why }, why };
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
  const from = w.deployment.bases[m.cargo.from];
  if (!from) return { ok: false, reason: "Unknown base." };
  const last = m.waypoints.length - 1;
  const home = m.waypoints[last]!, homeName = m.labels[last]!;
  // Weapons are on board from the moment it leaves the pick-up base: the stop before the delivery.
  const loaded = t >= m.leaveS[m.targetIndex - 1]!;
  const part = flownPart(m, t, "Turns back", false);
  const wp = [...part.wp], arrive = [...part.arrive], leave = [...part.leave], labels = [...part.labels];
  let at = part.from, s = t, targetIndex = part.passed - 1;
  if (loaded) {
    const pos = { lat: from.lat, lon: from.lon };
    s += cargoLeg(e, at, pos, true).s;
    targetIndex = wp.length;
    wp.push(pos); arrive.push(s); s += CARGO_RULES.unloadH * H; leave.push(s); labels.push(`Unload at ${from.name}`);
    at = pos;
  }
  s += cargoLeg(e, at, home, false).s;
  wp.push(home); arrive.push(s); leave.push(s); labels.push(homeName);
  const name = EQUIPMENT_BY_ID.get(m.cargo.weapon)?.name ?? m.cargo.weapon;
  const why = loaded
    ? `${note} Takes its ${m.cargo.amount} ${name} back to ${from.name}, unloads them there from ${clockText(arrive[targetIndex]!)}, and is home at ${homeName} at ${clockText(s)}.`
    : `${note} Flies home empty and lands at ${homeName} at ${clockText(s)}. The ${m.cargo.amount} ${name} stay at ${from.name}.`;
  const { cargo, ...rest } = m;
  const mission: Mission = {
    ...rest, ...(loaded ? { cargo: { ...cargo, to: cargo.from, ...(cargo.gift ? { gift: m.country } : {}) } } : {}),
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
  if (isInterceptor(o.weapon)) return { ok: true, value: { ...w2, stocks: changeStock(w2.stocks, u.country, o.weapon, -o.amount) }, why: p.why };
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
    const toName = world.deployment.bases[m.cargo.to]?.name ?? m.cargo.to;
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
    // Interceptors left their country's stock when the flight was ordered; bombs and missiles are still counted in it.
    const stocks = gift ? changeStock(world.stocks, gift, m.cargo.weapon, delivered)
      : lostN > 0 ? changeStock(world.stocks, m.country, m.cargo.weapon, -lostN) : world.stocks;
    world = {
      ...world,
      stocks,
      depots: delivered && !gift ? changeDepot(world.depots, m.cargo.to, m.country, m.cargo.weapon, delivered) : world.depots,
      missions: { ...world.missions, [m.id]: { ...m, result } },
    };
  }
  return world;
}
