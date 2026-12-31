/**
 * How the computer keeps its forces going. Step 11.
 *
 * Each country it plays, every time it thinks:
 * - names the damaged base it needs most as the one to repair first;
 * - moves its aircraft away from a country that left the war;
 * - sends trucks with interceptors, or missiles for rocket launchers, to a site of its own that runs low, from one that has plenty;
 * - and, if it has transport aircraft, now and then flies some to a site, its own or of an ally
 *   with the same system, that is running out while it still has plenty itself.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { startStock } from "./cover";
import { depotAt, isSiteStore, isTransport, orderCargo, perAircraft } from "./cargo";
import { batteriesAt, firesFrom, orderHaul, sharesOf, startPerBattery, storeName } from "./magazines";
import { distanceM } from "./detmath";
import type { DUnit, Side, SideOf } from "./deployment";
import { busyCount, orderUnitMove, type World } from "./missions";
import { mindOf, remember } from "./opponent";
import { addNote } from "./recon";
import { baseState, orderRepair } from "./repair";
import { hostProblem } from "./politics";

export const UPKEEP_RULES = {
  /** It changes the base it repairs first only for one worth this many times more. */
  switchAbove: 1.5,
  /** Hours between two interceptor flights to allies. */
  giftEveryH: 12,
  /** A site gets interceptors when it has less than this share of what it started with left, and the giver more than the second share. */
  needBelow: 0.4,
  giveAbove: 0.5,
  /** It gives at most this share of what it has at a time. */
  giveShare: 0.15,
  /** At most this share of one store leaves at a time. */
  truckShare: 0.5,
} as const;

const H = 3600;

/** How much a country needs a damaged base back: what stands there and cannot work, more while it is closed. */
function repairNeed(w: World, baseId: string, units: readonly DUnit[]): number {
  const s = baseState(w, baseId);
  if (!s.parts.length) return 0;
  const here = units.filter((u) => u.base === baseId && !u.move).reduce((n, u) => n + u.count, 0);
  return (1 + here) * (s.closedUntilS !== null ? 4 : 1);
}

function repairs(w: World, iso: string): World {
  if (!w.repairs) return w;
  const units = Object.values(w.deployment.units);
  const now = w.repairFirst?.[iso] ?? null;
  let best: string | null = null, need = 0;
  for (const id of Object.keys(w.repairs).sort()) {
    if (w.deployment.bases[id]?.country !== iso) continue;
    const n = repairNeed(w, id, units);
    if (n > need) { best = id; need = n; }
  }
  if (!best || best === now || (now && need <= UPKEEP_RULES.switchAbove * repairNeed(w, now, units))) return w;
  const r = orderRepair(w, { country: iso, base: best });
  return r.ok ? r.value : w;
}

/** Aircraft that may not fly from where they are, because the host country left, move to the nearest base that takes them. */
function leaveHost(w: World, iso: string, side: Side, sideOf: SideOf): World {
  if (!w.left) return w;
  for (const u of Object.values(w.deployment.units)) {
    if (u.country !== iso || u.cls !== "aircraft" || u.move || u.count < 1) continue;
    const at = w.deployment.bases[u.base];
    const free = u.count - busyCount(w, u.id);
    if (!at || free < 1 || !hostProblem(w, u, at, side)) continue;
    const near = Object.values(w.deployment.bases).filter((b) => b.kind === "air" && !b.atSea && b.id !== at.id && b.hostMapId !== at.hostMapId)
      .sort((a, b) => distanceM(a, at) - distanceM(b, at) || a.id.localeCompare(b.id)).slice(0, 12);
    for (const b of near) {
      if (hostProblem(w, u, b, side)) continue;
      const r = orderUnitMove(w, u.id, b.id, sideOf, free);
      if (r.ok) return addNote(r.value, side, w.timeS, `${free} × ${EQUIPMENT_BY_ID.get(u.equipment)?.name} leave ${at.name} for ${b.name}.`);
    }
  }
  return w;
}

/** A site that needs interceptors or missiles in pods: how many it has against what its batteries or launchers had at the start. */
interface Need { base: string; taker: string; weapon: string; share: number; start: number; left: number }

/** Sites of a side whose batteries of these systems run out, the emptiest first. What is already on its way to them counts. */
function needs(w: World, side: Side, sideOf: SideOf, weapons: ReadonlySet<string>): Need[] {
  const sites = new Map<string, Need & { batteries: number }>();
  for (const u of Object.values(w.deployment.units)) {
    if (u.move || u.count < 1 || (u.cls !== "air-defence" && u.cls !== "launcher")) continue;
    for (const weapon of firesFrom(u.equipment)) {
      if (!weapons.has(weapon) || sideOf(u.mapId) !== side || w.stocks[u.country]?.[weapon] === undefined) continue;
      const k = `${u.base}|${u.country}|${weapon}`, n = u.count * sharesOf(u.equipment, weapon);
      const have = sites.get(k);
      if (have) have.batteries += n;
      else sites.set(k, { base: u.base, taker: u.country, weapon, share: 0, start: 0, left: depotAt(w, u.base, u.country, weapon), batteries: n });
    }
  }
  const coming = (n: Need, x: { to: string; weapon: string; amount: number }) => { if (x.to === n.base && x.weapon === n.weapon) n.left += x.amount; };
  const flights = Object.values(w.missions).filter((m) => m.cargo && m.result === null && !(m.lost && m.lost.s <= w.timeS));
  const out: Need[] = [];
  for (const n of sites.values()) {
    n.start = startPerBattery(w, n.taker, n.weapon) * n.batteries;
    if (n.start <= 0 || n.left >= n.start * UPKEEP_RULES.needBelow) continue;
    for (const m of flights) coming(n, m.cargo!);
    for (const h of w.hauls ?? []) coming(n, h);
    n.share = n.left / n.start;
    if (n.share < UPKEEP_RULES.needBelow) out.push(n);
  }
  return out.sort((a, b) => a.share - b.share || b.start - a.start || a.base.localeCompare(b.base) || a.weapon.localeCompare(b.weapon));
}

/** Stores of a country that can spare missiles: more than their own batteries need, the fullest first. */
function spare(w: World, iso: string, weapon: string): { base: string; have: number }[] {
  const out: { base: string; have: number }[] = [];
  const per = startPerBattery(w, iso, weapon);
  for (const [base, by] of Object.entries(w.depots)) {
    const have = by[iso]?.[weapon] ?? 0;
    const b = w.deployment.bases[base];
    if (have < 1 || !b || b.fallen) continue;
    if (have > per * batteriesAt(w.deployment, base, weapon, iso) * UPKEEP_RULES.giveAbove) out.push({ base, have });
  }
  return out.sort((a, b) => b.have - a.have || a.base.localeCompare(b.base));
}

/** Interceptors and missiles in pods a country has in store. */
const systemsOf = (w: World, iso: string): ReadonlySet<string> => new Set(Object.entries(w.stocks[iso] ?? {}).filter(([id, n]) => n > 0 && isSiteStore(id)).map(([id]) => id));

/** Trucks from its fuller sites to its own that run out, where a road leads there. */
function trucks(w: World, iso: string, side: Side, sideOf: SideOf, t: number): World {
  let world = w;
  for (const x of needs(w, side, sideOf, systemsOf(w, iso))) {
    if (x.taker !== iso) continue;
    const to = world.deployment.bases[x.base]!;
    const near = spare(world, iso, x.weapon).filter((s) => s.base !== x.base).sort((a, b) => distanceM(world.deployment.bases[a.base]!, to) - distanceM(world.deployment.bases[b.base]!, to) || a.base.localeCompare(b.base));
    for (const s of near.slice(0, 6)) {
      const amount = Math.floor(Math.min(s.have * UPKEEP_RULES.truckShare, x.start - x.left));
      if (amount < 1) continue;
      const r = orderHaul(world, { country: iso, from: s.base, to: x.base, weapon: x.weapon, amount }, sideOf);
      if (!r.ok) continue;
      world = addNote(r.value, side, t, `${w.deployment.countries[iso]!.name} sends trucks with ${amount} ${storeName(x.weapon)} to ${to.name}, which is running out.`);
      break;
    }
  }
  return world;
}

/** Flies missiles to the site that needs them most, its own or of an ally, if there is one. */
function gifts(w: World, iso: string, side: Side, sideOf: SideOf, t: number): World {
  if (t - (mindOf(w, iso).giftS ?? -Infinity) < UPKEEP_RULES.giftEveryH * H) return w;
  const planes = Object.values(w.deployment.units).filter((u) => u.country === iso && !u.move && isTransport(u) && u.count - busyCount(w, u.id) > 0).sort((a, b) => a.id.localeCompare(b.id))[0];
  if (!planes) return w;
  const plenty = new Set([...systemsOf(w, iso)].filter((id) => w.stocks[iso]![id]! > startStock(w, iso, id) * UPKEEP_RULES.giveAbove));
  for (const x of needs(w, side, sideOf, plenty)) {
    const total = w.stocks[iso]![x.weapon]!;
    for (const s of spare(w, iso, x.weapon).slice(0, 4)) {
      const amount = Math.min(perAircraft(planes, x.weapon), Math.floor(total * UPKEEP_RULES.giveShare), Math.floor(s.have * UPKEEP_RULES.truckShare));
      const r = amount > 0 && s.base !== x.base ? orderCargo(w, { unit: planes.id, count: 1, from: s.base, to: x.base, weapon: x.weapon, amount }, sideOf) : null;
      if (!r?.ok) continue;
      const said = addNote(r.value, side, t, `${w.deployment.countries[iso]!.name} flies ${amount} ${storeName(x.weapon)} to ${w.deployment.bases[x.base]!.name}, which is running out.`);
      return remember(said, iso, { giftS: t });
    }
  }
  return w;
}

/** Repairs, aircraft in the wrong country, and help for allies. */
export function upkeepTick(w: World, iso: string, side: Side, sideOf: SideOf, t: number): World {
  return gifts(trucks(leaveHost(repairs(w, iso), iso, side, sideOf), iso, side, sideOf, t), iso, side, sideOf, t);
}
