/**
 * Supplies: what comes in each day, what ships still carry, and how long stocks last. Step 11.
 *
 * - Deliveries: each country file says how many missiles, drones and interceptors reach the country
 *   per day (new production and orders). They arrive every morning. The numbers are small next to the
 *   stocks, as in reality: what is fired in a night takes weeks to replace.
 * - Ships cannot reload missiles at sea. A ship with air defence keeps most of its cells for
 *   interceptors; once its land-attack cells are empty it must go to a friendly port, where it takes
 *   on new missiles within a day, unless the piers are damaged.
 * - Interceptors are kept at each air defence site, and missiles in pods with their launchers; new ones go to the
 *   site with the fewest for each battery or launcher. More can be sent from site to site, also to an ally with the same system (magazines.ts).
 *
 * The record of the stock every six hours (World.stockLog) gives the use per day and the days left.
 */
import { EQUIPMENT_BY_ID, forceOf, isAirWeapon, loadsFor } from "../data";
import { changeDepot, depotAt, isSiteStore } from "./cargo";
import { startStock } from "./cover";
import { BOAT_RULES } from "./boats";
import { sharesOf } from "./magazines";
import { isFlotilla, type DUnit, type SideOf } from "./deployment";
import type { World } from "./missions";
import { addNote } from "./recon";
import { closedFor } from "./repair";
import { beforeWar, warStartS } from "./prewar";

export const SUPPLY_RULES = {
  /** Deliveries arrive at this hour every day (game clock). */
  deliverAtH: 6,
  /** Ships with air defence keep this share of their cells for land-attack missiles; the rest hold interceptors. */
  strikeCells: 0.35,
  /** Hours in a friendly port to fill all of a ship's empty cells. */
  portReloadH: 24,
  /** The stock is written down this often, and kept for a day. */
  logEveryH: 6,
  /** Below this share of its starting stock an interceptor counts as running low. */
  lowShare: 0.35,
} as const;

const H = 3600;
const DAY = 24 * H;

/** Missiles against land and ship targets that a ship carries when full. */
export function shipCells(u: DUnit): number {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (e?.kind !== "ship") return 0;
  // Ships and boats that carry only anti-ship missiles or rockets: that many each.
  if (e.antiShip) return Math.round(e.antiShip.perShip.value * u.count);
  // Carriers and landing ships attack with their aircraft: their own launchers hold only short-range missiles against aircraft and missiles.
  if (e.role === "carrier" || e.role === "amphibious") return 0;
  // A submarine has launchers for such missiles or it has none; its torpedoes are counted apart (submarines.ts).
  if (e.submarine) return Math.round(e.missileCells.value * u.count);
  return Math.max(1, Math.round(e.missileCells.value * (e.airDefence.length ? SUPPLY_RULES.strikeCells : 1)));
}

/** Missiles a ship can still fire before it has to go to a port. */
export function cellsLeft(w: World, u: DUnit): number {
  return Math.max(0, shipCells(u) - (w.cellsUsed?.[u.id] ?? 0));
}

/** Whether a ship takes on missiles where it is now: in a port on land of its own side with working piers. */
export function inPort(w: World, u: DUnit, sideOf: SideOf, t = w.timeS): boolean {
  const b = w.deployment.bases[u.base];
  if (!b || u.move || b.atSea || b.kind !== "naval") return false;
  const owner = w.deployment.countries[b.country];
  return !!owner && sideOf(owner.mapId) !== undefined && sideOf(owner.mapId) === sideOf(u.mapId) && closedFor(w, b.id, "ship", t) === null;
}

/** One country's delivery of one weapon. */
export interface Delivery { equipment: string; count: number }

/** What reaches a country on the morning of day `day` (0 is the first day of the war). */
export function deliveriesOn(w: Pick<World, "region" | "files">, country: string, day: number): Delivery[] {
  const out: Delivery[] = [];
  for (const s of forceOf(w, country)?.supply ?? []) {
    // Less than one a day comes as one every few days.
    const count = Math.floor((day + 1) * s.perDay.value + 1e-9) - Math.floor(day * s.perDay.value + 1e-9);
    if (count > 0) out.push({ equipment: s.equipment, count });
  }
  return out;
}

/** Where new weapons go: the air base with the most aircraft that carry them; for interceptors and missiles in pods the site with the fewest for each battery or launcher. */
function depotFor(w: World, country: string, weapon: string): string | null {
  if (isSiteStore(weapon)) {
    const sites = new Map<string, number>();
    for (const u of Object.values(w.deployment.units)) { const shares = u.country === country && !u.move ? u.count * sharesOf(u.equipment, weapon) : 0; if (shares > 0) sites.set(u.base, (sites.get(u.base) ?? 0) + shares); }
    const each = (base: string, shares: number) => depotAt(w, base, country, weapon) / shares;
    return [...sites].sort((a, b) => each(...a) - each(...b) || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  }
  const n = new Map<string, number>();
  for (const u of Object.values(w.deployment.units)) {
    if (u.country !== country || u.move || u.count < 1 || !loadsFor(u.equipment).some((l) => l.weapon === weapon)) continue;
    n.set(u.base, (n.get(u.base) ?? 0) + u.count);
  }
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

/** The clock's day on whose morning the first deliveries of the war come. */
const firstMorning = (w: Pick<World, "beganS">): number => Math.floor((warStartS(w) - SUPPLY_RULES.deliverAtH * H) / DAY) + 1;

/** Deliveries, ships reloading in port, and the record of the stocks. */
export function supplyTick(w: World, t: number, sideOf: SideOf): World {
  if (t % H !== 0) return w;
  let world = w;
  // Ships in port take on missiles, a part of them every hour.
  if (world.cellsUsed) {
    let cells: Record<string, number> | null = null;
    for (const [id, used] of Object.entries(world.cellsUsed)) {
      const u = world.deployment.units[id];
      if (used <= 0 || !u || !inPort(world, u, sideOf, t)) continue;
      cells ??= { ...world.cellsUsed };
      cells[id] = Math.max(0, used - Math.ceil(shipCells(u) / (isFlotilla(u) ? BOAT_RULES.restH : SUPPLY_RULES.portReloadH)));
    }
    if (cells) world = { ...world, cellsUsed: cells };
  }
  // Before the war nothing new comes in: waiting longer changes the stocks of neither side.
  if ((t / H) % 24 === SUPPLY_RULES.deliverAtH && !beforeWar(w)) {
    const day = Math.floor(t / DAY) - firstMorning(w);
    for (const iso of Object.keys(world.deployment.countries).sort()) {
      const side = sideOf(world.deployment.countries[iso]!.mapId);
      if (!side) continue;
      const list = deliveriesOn(w, iso, day);
      if (!list.length) continue;
      for (const { equipment, count } of list) {
        world = { ...world, stocks: { ...world.stocks, [iso]: { ...world.stocks[iso], [equipment]: (world.stocks[iso]?.[equipment] ?? 0) + count } } };
        const base = isAirWeapon(equipment) || isSiteStore(equipment) ? depotFor(world, iso, equipment) : null;
        if (base) world = { ...world, depots: changeDepot(world.depots, base, iso, equipment, count) };
      }
      world = addNote(world, side, t, `Delivered to ${world.deployment.countries[iso]!.name}: ${list.map((d) => `${d.count} ${EQUIPMENT_BY_ID.get(d.equipment)?.name ?? d.equipment}`).join(", ")}.`);
    }
  }
  if ((t / H) % SUPPLY_RULES.logEveryH === 0) {
    const log = [...(world.stockLog ?? []), { s: t, stocks: world.stocks }].filter((x) => x.s >= t - DAY);
    world = { ...world, stockLog: log };
  }
  return world;
}

/** One line of the supplies list: a weapon or interceptor of a country. */
export interface SupplyRow {
  equipment: string;
  left: number;
  start: number;
  /** Fewer now than a day ago (deliveries included), per 24 hours. */
  perDay: number;
  /** Days the stock lasts at that rate; null when it is not going down. */
  daysLeft: number | null;
  low: boolean;
  /** Next delivery: how many and when; null when none comes. */
  next: { count: number; s: number } | null;
}

/** When the next delivery of a weapon reaches a country, and how many. */
export function nextDelivery(w: Pick<World, "region" | "files" | "beganS">, country: string, equipment: string, t: number): { count: number; s: number } | null {
  if (beforeWar(w)) return null;
  const first = Math.floor((t - SUPPLY_RULES.deliverAtH * H) / DAY) + 1, start = firstMorning(w);
  for (let day = Math.max(start, first); day < first + 60; day++) {
    const d = deliveriesOn(w, country, day - start).find((x) => x.equipment === equipment);
    if (d) return { count: d.count, s: day * DAY + SUPPLY_RULES.deliverAtH * H };
  }
  return null;
}

/** A country's missiles, drones, bombs and interceptors: how many are left and how long they last. */
export function supplyRows(w: World, country: string): SupplyRow[] {
  const then = w.stockLog?.[0];
  const hours = then ? (w.timeS - then.s) / H : w.timeS / H;
  return Object.entries(w.stocks[country] ?? {}).map(([equipment, left]) => {
    const start = startStock(w, country, equipment);
    const before = then ? then.stocks[country]?.[equipment] ?? 0 : start;
    const perDay = hours > 0 ? Math.max(0, ((before - left) / Math.max(hours, SUPPLY_RULES.logEveryH)) * 24) : 0;
    return {
      equipment, left, start, perDay,
      daysLeft: perDay > 0 ? left / perDay : null,
      low: left <= start * SUPPLY_RULES.lowShare || (perDay > 0 && left / perDay < 1.5),
      next: nextDelivery(w, country, equipment, w.timeS),
    };
  }).filter((r) => r.start > 0 || r.left > 0);
}
