/**
 * Cancelling a strike or a mission. The player can call off a strike package's attack on one target
 * while it is still on its way (a package can strike several targets; the others go ahead), or any
 * single mission: reconnaissance, patrol, jamming, plain flights, cargo flights, missiles not fired.
 *
 * Strikes:
 * - Flights still on the ground stay there; their weapons go back to the store at once.
 * - Flights in the air that have not dropped or released their weapons turn for home from where
 *   they are, meeting their tanker on the way if they need it. They keep their weapons, which go
 *   back to the store when they land (and are lost if the aircraft is shot down on the way).
 * - Escorts go home too. Tankers no longer needed go home; tankers still needed wait longer.
 * - Missiles from ships and launchers that have not been fired stay in stock.
 * - Missiles, drones and released stand-off weapons already in the air cannot be called back.
 *
 * Single missions:
 * - On the ground the aircraft stay and are free again at once; in the air (also over their point)
 *   they turn for home from where they are, as above. What they have already seen is kept.
 * - Cargo flights: weapons not yet picked up stay at the pick-up base. With the weapons on board
 *   the flight takes them back to that base, then flies home.
 * - A tanker is cancelled with the flight it refuels.
 */
import { EQUIPMENT_BY_ID, isAirWeapon, isPodMissile } from "../data";
import type { Outcome, Side } from "./deployment";
import { missionAt, planHome, type Mission, type World } from "./missions";
import { missionEndS } from "./recon";
import { changeDepot, planCargoBack } from "./cargo";
import { isTorpedo } from "./undersea";
import { clockText } from "./prewar";

/** Calls off a strike package's attack on one target. */
export interface StrikeCancelOrder {
  /** The strike package ("Op 3"). */
  op: string;
  /** The target in it whose strike is called off ("base:IRN:shiraz", "grp:...", "point:..."). */
  target: string;
}

/** Calls off one mission ("M12"). A mission of a strike package calls off its strike on that target. */
export interface MissionCancelOrder {
  mission: string;
}

export type CancelOrder = StrikeCancelOrder | MissionCancelOrder;

/** What cancelling does, mission by mission, before it is done (for the confirm box) and after. */
export interface CancelPlan {
  /** Changed and new versions of missions. */
  missions: Mission[];
  /** Released-weapon missions that will now never leave their aircraft. */
  removed: string[];
  /** Weapons back in the store now (flights still on the ground, missiles not fired). */
  back: {
    country: string; base: string | null; weapon: string; count: number;
    /** Cargo: still counted in the country's stock, so only the base's store gets them back. */
    inStock?: boolean;
  }[];
  /** Flights that turn for home, flights that stay on the ground, missiles not fired. */
  turned: Mission[];
  grounded: Mission[];
  notFired: Mission[];
  /** Weapons already in the air, which still arrive. */
  tooLate: Mission[];
  targetName: string;
  /** What is cancelled, in words: "Op 1's strike on Bushehr", "Recon M3: 1 × U-2". */
  what: string;
  /** What happens, one line each, in plain words. */
  lines: string[];
  why: string;
}

/** The package target a mission serves. */
export function opTargetOf(m: Mission): string | null {
  return m.opTarget ?? m.aim?.targetId ?? null;
}

/** Missions of a package's strike on one target (tankers are handled with the flights they serve). */
function strikeMissions(w: World, o: StrikeCancelOrder): Mission[] {
  return Object.values(w.missions)
    .filter((m) => m.op === o.op && m.kind !== "tanker" && opTargetOf(m) === o.target)
    .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Works out what cancelling a strike or a mission would do now. Pure: changes nothing. */
export function planCancel(w: World, o: CancelOrder): Outcome<CancelPlan> {
  return "mission" in o ? planMissionCancel(w, o.mission) : planStrikeCancel(w, o);
}

/** The base whose store a missile was taken from; null when it came from the country's stock. */
const storeFor = (w: World, m: Mission): string | null => (isPodMissile(m.equipment) ? w.deployment.units[m.unit]?.base ?? null : null);

/** Puts missiles that have not been fired back in stock: the launchers are free again now. */
function notFiredNow(m: Mission, t: number, why: string): Mission {
  const at = m.waypoints[0]!, name = m.labels[0]!;
  return { ...m, waypoints: [at, at], arriveS: [t, t], leaveS: [t, t], labels: [name, name], targetIndex: 1, freeS: t, why, cancelled: { s: t, why, back: false } };
}

/** What cancelling does to the tankers, in words. */
function tankerLine(w: World, changed: Iterable<Mission>): string | null {
  const tankers = [...changed].filter((m) => m.kind === "tanker");
  const waiting = tankers.filter((m) => m.freeS > (w.missions[m.id]?.freeS ?? m.freeS)).length;
  const home = tankers.length - waiting;
  const parts = [
    home ? `${plural(home, "tanker")} no longer needed ${home === 1 ? "goes" : "go"} home` : "",
    waiting ? `${plural(waiting, "tanker")} ${waiting === 1 ? "waits" : "wait"} longer to refuel ${waiting === 1 ? "its flight" : "their flights"} on the way home` : "",
  ].filter(Boolean);
  return parts.length ? `${parts.join("; ")}.` : null;
}

/** Cancelling one mission that is not part of a strike package. */
function planMissionCancel(w: World, id: string, note?: string): Outcome<CancelPlan> {
  const m = w.missions[id];
  if (!m) return { ok: false, reason: "Unknown mission." };
  const t = w.timeS;
  const target = opTargetOf(m);
  // With a note the game itself calls off this one mission; the rest of its strike goes ahead.
  if (m.op && target && note) return callOff(w, [m], m.name, m.aim?.name ?? "the target", note, m.op);
  if (m.op && target) return planStrikeCancel(w, { op: m.op, target });
  if (m.cancelled) return { ok: false, reason: `${m.name} is already cancelled.` };
  if (m.lost && m.lost.s <= t) return { ok: false, reason: `${m.name} was shot down.` };
  if (t >= missionEndS(m)) return { ok: false, reason: `${m.name} is already over.` };
  if (m.kind === "tanker") {
    if (m.oneWay) return { ok: false, reason: "These tankers fly with aircraft that are moving to another base. Cancel the move of those aircraft: the tankers then go home too." };
    const served = Object.values(w.missions).find((x) => x.tanker === m.id && !x.cancelled);
    return served ? planMissionCancel(w, served.id, note) : { ok: false, reason: `${m.name} is already on its way home.` };
  }
  const head = note ?? `${m.name} cancelled at ${clockText(t, w)}.`;
  const done = (part: Partial<CancelPlan> & { missions: Mission[]; lines: string[] }): Outcome<CancelPlan> => {
    const why = `${head} ${part.lines.join(" ")}`;
    return { ok: true, why, value: { removed: [], back: [], turned: [], grounded: [], notFired: [], tooLate: [], targetName: m.name, what: m.name, why, ...part } };
  };

  if (m.kind === "missile") {
    // A torpedo swims from the moment it is fired, and never came out of a country's store.
    if (isTorpedo(m)) return { ok: false, reason: `Too late to cancel: ${weaponsText([m])} already in the water. A torpedo cannot be called back.` };
    // Until the clock passes the launch time, nothing has left the launcher.
    if (t > m.leaveS[0]!) return { ok: false, reason: `Too late to cancel: ${weaponsText([m])} already in the air. A missile cannot be called back.` };
    return done({
      missions: [notFiredNow(m, t, `${head} Not fired: the ${weaponsText([m])} stay in stock.`)],
      back: [{ country: m.country, base: storeFor(w, m), weapon: m.equipment, count: m.count }], notFired: [m],
      lines: [`${weaponsText([m])} not fired: ${m.count === 1 ? "it stays" : "they stay"} in stock.`],
    });
  }
  if (m.oneWay) return { ok: false, reason: "This flight only goes one way and cannot be called back." };

  const ground = missionAt(m, t).status === "preparing";
  const cargoText = m.cargo ? `${m.cargo.amount} ${eqName(m.cargo.weapon)}` : "";
  const fromName = m.cargo ? w.deployment.bases[m.cargo.from]?.name ?? m.cargo.from : "";
  // Weapons a cargo flight has not picked up yet go back into the pick-up base's store at once
  // (interceptors for an ally: also into its own country's stock).
  const cargoBack: CancelPlan["back"] = !m.cargo ? []
    : [{ country: m.country, base: m.cargo.from, weapon: m.cargo.weapon, count: m.cargo.amount, ...(m.cargo.gift ? {} : { inStock: true }) }];
  const n = plural(m.count, "aircraft", "aircraft");
  const it = m.count === 1;
  const stamp = (x: Mission): Mission => ({ ...x, cancelled: { s: t, why: x.why, back: false } });

  if (m.cargo && !ground) {
    const r = planCargoBack(w, id, head);
    if (!r.ok) return r;
    const { mission, loaded } = r.value;
    const lands = clockText(mission.arriveS.at(-1)!, w);
    return done({
      missions: [stamp(mission)], turned: [m], back: loaded ? [] : cargoBack,
      lines: loaded
        ? [`${n} ${it ? "turns" : "turn"} back now with the ${cargoText} on board.`, `The weapons go back to ${fromName} at ${clockText(mission.arriveS[mission.targetIndex]!, w)}; then the aircraft ${it ? "flies" : "fly"} home and ${it ? "lands" : "land"} at ${lands}.`]
        : [`${n} ${it ? "flies" : "fly"} home empty now and ${it ? "lands" : "land"} at ${lands}.`, `The ${cargoText} stay at ${fromName}.`],
    });
  }

  const home = planHome(w, id, head);
  if (!home.ok) return home;
  const missions = home.value.map((x) => {
    if (x.id !== id) return x;
    const { cargo: _cargo, ...rest } = x;
    return stamp(rest);
  });
  const flight = missions.find((x) => x.id === id)!;
  const lines = [ground
    ? `${n} not yet in the air ${it ? "stays" : "stay"} at ${m.labels[0]} and ${it ? "is" : "are"} free again now.`
    : `${n} ${it ? "turns" : "turn"} for home now and ${it ? "lands" : "land"} at ${flight.labels.at(-1)} at ${clockText(flight.arriveS.at(-1)!, w)}.`];
  if (m.cargo) lines.push(`The ${cargoText} stay at ${fromName}.`);
  const watch = m.watch && !m.checking ? w.isr?.watches[m.watch] : undefined;
  if (watch) lines.push(`Your watch over ${watch.name} goes on: another aircraft takes its place. To end it, press Stop next to it in Find targets, Surveillance.`);
  const tk = tankerLine(w, missions);
  if (tk) lines.push(tk);
  return done({ missions, lines, back: cargoBack, ...(ground ? { grounded: [m] } : { turned: [m] }) });
}

/** Cancelling a package's strike on one target. */
function planStrikeCancel(w: World, o: StrikeCancelOrder): Outcome<CancelPlan> {
  const t = w.timeS;
  const all = strikeMissions(w, o);
  if (all.length === 0) return { ok: false, reason: `${o.op} has no strike on that target.` };
  const targetName = all.find((m) => m.aim && m.aim.targetId === o.target)?.aim?.name ?? all.find((m) => m.aim)?.aim?.name ?? "the target";
  const what = `${o.op}'s strike on ${targetName}`;
  return callOff(w, all, what, targetName, `${what} cancelled at ${clockText(t, w)}.`, o.op);
}

/** Works out calling off these missions of a strike: all of a strike the player cancels, or one flight that cannot go. */
function callOff(w: World, all: readonly Mission[], what: string, targetName: string, head: string, op: string): Outcome<CancelPlan> {
  const t = w.timeS;
  const turned: Mission[] = [], grounded: Mission[] = [], notFired: Mission[] = [], tooLate: Mission[] = [];
  const removed: string[] = [];
  const back: CancelPlan["back"] = [];
  const changed = new Map<string, Mission>();
  let wk = w;
  const lostBy = (m: Mission, s: number) => !!m.lost && m.lost.s <= s;
  const stamp = (m: Mission, why: string, weaponsOnBoard: boolean): Mission => ({ ...m, cancelled: { s: t, why, back: weaponsOnBoard } });

  for (const m0 of all) {
    const m = changed.get(m0.id) ?? m0;
    if (m.cancelled || lostBy(m, t)) continue;
    if (m.kind === "missile") {
      if (m.parent) {
        // A stand-off weapon an aircraft carries: dealt with with its aircraft, unless already let go.
        if (t >= m.leaveS[0]! && t < m.arriveS[m.arriveS.length - 1]! && !lostBy(w.missions[m.parent] ?? m, m.leaveS[0]!)) tooLate.push(m);
        continue;
      }
      if (t <= m.leaveS[0]!) {
        // Not fired yet (also at the very moment of launch, until the clock moves on).
        changed.set(m.id, notFiredNow(m, t, `${head} Not fired: the ${m.count} ${eqName(m.equipment)} stay in stock.`));
        back.push({ country: m.country, base: storeFor(w, m), weapon: m.equipment, count: m.count });
        notFired.push(m);
      } else if (t < m.arriveS[m.arriveS.length - 1]!) tooLate.push(m);
      continue;
    }
    // A flight: a strike flight until it reaches its target or release point; an escort until it leaves its escort point.
    const ti = m.targetIndex;
    const open = m.aim ? t < m.arriveS[ti]! : t < m.leaveS[ti]!;
    if (!open) continue;
    const ground = missionAt(m, t).status === "preparing";
    const weapons = m.aim?.weapon ? m.aim.weapons : 0;
    const home = planHome(wk, m.id, head);
    if (!home.ok) return { ok: false, reason: home.reason };
    for (const x of home.value) {
      const isFlight = x.id === m.id;
      const why = isFlight && weapons > 0
        ? `${x.why} ${ground ? `The ${weapons} ${eqName(m.aim!.weapon)} go back to the store.` : `It brings its ${weapons} ${eqName(m.aim!.weapon)} back to the store.`}`
        : x.why;
      const next = isFlight ? stamp({ ...x, why }, why, weapons > 0 && !ground) : x;
      changed.set(x.id, next);
      wk = { ...wk, missions: { ...wk.missions, [x.id]: next } };
    }
    if (ground && weapons > 0) {
      const u = w.deployment.units[m.unit];
      back.push({ country: m.country, base: u && isAirWeapon(m.aim!.weapon) ? u.base : null, weapon: m.aim!.weapon, count: weapons });
    }
    (ground ? grounded : turned).push(m);
    // Its stand-off weapons are not released now.
    for (const c of Object.values(w.missions)) if (c.parent === m.id && t < c.leaveS[0]!) removed.push(c.id);
  }

  if (!turned.length && !grounded.length && !notFired.length) {
    return { ok: false, reason: tooLate.length
      ? `Too late to cancel: ${weaponsText(tooLate)} already in the air, and everything else has struck or is on its way home.`
      : `Nothing left to cancel: ${op} has already struck ${targetName}.` };
  }

  const lines: string[] = [];
  const aircraft = (ms: Mission[]) => ms.reduce((n, m) => n + m.count, 0);
  const one = (ms: Mission[], a: string, b: string) => (ms.length === 1 ? a : b);
  if (turned.length) lines.push(`${plural(turned.length, "flight")} (${plural(aircraft(turned), "aircraft", "aircraft")}) ${one(turned, "turns", "turn")} for home now${turned.some((m) => m.aim) ? ` with ${one(turned, "its", "their")} weapons, which go back to the store when ${one(turned, "it lands", "they land")}` : ""}.`);
  if (grounded.length) lines.push(`${plural(grounded.length, "flight")} (${plural(aircraft(grounded), "aircraft", "aircraft")}) not yet in the air ${one(grounded, "stays", "stay")} on the ground${grounded.some((m) => m.aim) ? `; ${one(grounded, "its", "their")} weapons go back to the store` : ""}.`);
  const count = (ms: Mission[]) => ms.reduce((n, m) => n + m.count, 0);
  if (notFired.length) lines.push(`${weaponsText(notFired)} not fired: ${count(notFired) === 1 ? "it stays" : "they stay"} in stock.`);
  if (tooLate.length) lines.push(`Too late for ${weaponsText(tooLate)} already in the air: ${count(tooLate) === 1 ? "it arrives" : "they arrive"} at ${clockText(Math.min(...tooLate.map((m) => m.arriveS.at(-1)!)), w)}.`);
  const tk = tankerLine(w, changed.values());
  if (tk) lines.push(tk);
  const why = `${head} ${lines.join(" ")}`;
  return {
    ok: true, why,
    value: { missions: [...changed.values()], removed, back, turned, grounded, notFired, tooLate, targetName, what, lines, why },
  };
}

function weaponsText(ms: Mission[]): string {
  const by = new Map<string, number>();
  for (const m of ms) by.set(m.equipment, (by.get(m.equipment) ?? 0) + m.count);
  return [...by].map(([id, n]) => `${n} ${eqName(id)}`).join(" and ");
}

/** Cancels a strike or a mission (see planCancel). */
export function orderCancel(w: World, o: CancelOrder): Outcome<World> {
  return carryOut(w, planCancel(w, o));
}

/**
 * The game calls one mission off, whatever strike it belongs to: its base was closed before it could
 * take off, or its country left the war. `note` says why. Unchanged when nothing can be called back.
 */
export function callHome(w: World, id: string, note: string): World {
  const r = carryOut(w, planMissionCancel(w, id, note));
  return r.ok ? r.value : w;
}

function carryOut(w: World, p: Outcome<CancelPlan>): Outcome<World> {
  if (!p.ok) return p;
  const missions = { ...w.missions };
  for (const m of p.value.missions) missions[m.id] = m;
  for (const id of p.value.removed) delete missions[id];
  let stocks = w.stocks;
  let depots = w.depots;
  for (const b of p.value.back) {
    if (!b.inStock) stocks = { ...stocks, [b.country]: { ...stocks[b.country], [b.weapon]: (stocks[b.country]?.[b.weapon] ?? 0) + b.count } };
    if (b.base) depots = changeDepot(depots, b.base, b.country, b.weapon, b.count);
  }
  // Missiles a ship did not fire are still in their cells.
  let cellsUsed = w.cellsUsed;
  for (const m of p.value.notFired) {
    const used = cellsUsed?.[m.unit];
    if (used) cellsUsed = { ...cellsUsed, [m.unit]: Math.max(0, used - m.count) };
  }
  return { ok: true, value: { ...w, missions, stocks, depots, ...(cellsUsed ? { cellsUsed } : {}) }, why: p.why };
}

/** Whether a strike or a mission can still be cancelled now. */
export function cancellable(w: World, o: CancelOrder): boolean {
  return planCancel(w, o).ok;
}

/** A strike on its way to a target, for the target's card: the package, what is in it, when it arrives. */
export interface StrikeOnTheWay { op: string; target: string; aircraft: number; weapons: number; arriveS: number }

/** One side's strikes on a target that can still be cancelled, soonest first. */
export function strikesOnTheWay(w: World, side: Side, target: string): StrikeOnTheWay[] {
  const ops = new Set<string>();
  for (const m of Object.values(w.missions)) if (m.side === side && m.op && opTargetOf(m) === target && !m.cancelled) ops.add(m.op);
  const out: StrikeOnTheWay[] = [];
  for (const op of ops) {
    const p = planCancel(w, { op, target });
    if (!p.ok) continue;
    const t = w.timeS;
    const ms = strikeMissions(w, { op, target }).filter((m) => !m.cancelled && !(m.lost && m.lost.s <= t));
    // Still to come: flights that have not struck or released yet, and weapons not yet arrived.
    const flights = ms.filter((m) => m.kind === "flight" && (m.aim ? t < m.arriveS[m.targetIndex]! : t < m.leaveS[m.targetIndex]!));
    const missiles = ms.filter((m) => m.kind === "missile" && t < m.arriveS.at(-1)! && (!m.parent || t >= m.leaveS[0]!));
    const aircraft = flights.reduce((n, m) => n + m.count, 0);
    const weapons = flights.reduce((n, m) => n + (m.aim?.weapons ?? 0), 0) + missiles.reduce((n, m) => n + m.count, 0);
    const arrivals = [...flights, ...missiles].filter((m) => m.aim && !m.aim.released).map((m) => m.arriveS[m.targetIndex]!);
    const kids = ms.filter((m) => m.parent && flights.some((f) => f.id === m.parent)).map((m) => m.arriveS.at(-1)!);
    out.push({ op, target, aircraft, weapons, arriveS: Math.min(...arrivals, ...kids, Infinity) });
  }
  return out.sort((a, b) => a.arriveS - b.arriveS || a.op.localeCompare(b.op));
}

/**
 * Cancelled flights that land during this tick put the weapons they brought back into their base's
 * store and their country's stock. Shot down on the way home, the weapons are lost with them.
 */
export function cancelTick(w: World, t: number, tickS: number): World {
  let world = w;
  for (const m of Object.values(w.missions).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))) {
    if (!m.cancelled?.back || !m.aim?.weapon) continue;
    const at = m.arriveS[m.arriveS.length - 1]!;
    if (at > t || at <= t - tickS) continue;
    const landed = !(m.lost && m.lost.s <= at);
    const n = landed ? m.aim.weapons : 0;
    const u = world.deployment.units[m.unit];
    world = {
      ...world,
      stocks: n ? { ...world.stocks, [m.country]: { ...world.stocks[m.country], [m.aim.weapon]: (world.stocks[m.country]?.[m.aim.weapon] ?? 0) + n } } : world.stocks,
      depots: n && u && isAirWeapon(m.aim.weapon) ? changeDepot(world.depots, u.base, m.country, m.aim.weapon, n) : world.depots,
      missions: { ...world.missions, [m.id]: { ...m, cancelled: { ...m.cancelled, back: false } } },
    };
  }
  return world;
}
