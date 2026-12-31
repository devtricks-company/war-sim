/**
 * Cancelling the move of a unit (engine 0.38.0): a battery, launchers, aircraft, a ship or tanks that
 * were sent to another base and are not there yet.
 *
 * - It has not left yet: it stays where it is. It is ready again as soon as it has undone its packing,
 *   which takes as long as it has packed so far (at once, when it was cancelled at once).
 * - It is on its way: it turns round where it is and goes back the way it came. That takes as long as
 *   it has travelled, plus the time to set up again.
 * - It brings the missiles it took along back into the store of its old base.
 * - Tankers that fly with fighters go back with them, and then to their own base.
 * - A part of a unit that comes back is one unit with the rest again.
 *
 * A unit cannot go back to a base that is lost, or to a group at sea that has sailed on.
 * Trucks and cargo flights with missiles have their own ways back: magazines.ts and cancel.ts.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { RULES, accessProblem, type DUnit, type Deployment, type LatLon, type Outcome, type SideOf, type UnitMove } from "./deployment";
import { distanceM } from "./detmath";
import { highFlightOf } from "./highflight";
import { loadText, storeOf, unloadTick } from "./magazines";
import { MISSION_RULES, missionAt, type Mission, type World } from "./missions";
import { RECON_RULES, basePosition } from "./recon";
import { clockText } from "./prewar";

const H = 3600;
/** A group at sea that is further than this from where the unit left it has sailed on, metres. */
const SAILED_ON_M = 5000;

export interface MoveBack {
  /** The unit that turns round: fighters, when the order was for the tankers that fly with them. */
  unit: string;
  /** What is cancelled, in words: "the move of Patriot batteries, Kadena to Naha". */
  what: string;
  /** What happens, one line each, in plain words. */
  lines: string[];
  /** When it is ready again at its old base. */
  readyS: number;
  /** The way back, or null when it is ready at once. */
  move: UnitMove | null;
  /** The flight of the tankers that go with it, changed (null: they have not taken off, so there is no flight). */
  tankers: { unit: string; id: string; flight: Mission | null } | null;
}

/** Whether a unit has to pack up and set up: everything on the ground. Aircraft and ships only get ready. */
const setsUp = (u: DUnit) => u.cls !== "aircraft" && u.cls !== "ship";
/** Things happen at whole ticks, so a war gives the same result however long the steps of the clock are. */
const atTick = (s: number) => Math.ceil(s / RECON_RULES.tickS) * RECON_RULES.tickS;

/** The tankers that fly with a unit to its new base, and the unit that tankers fly with. */
function flyingWith(w: World, u: DUnit): DUnit | undefined {
  const mv = u.move;
  if (!mv || u.cls !== "aircraft") return undefined;
  return Object.values(w.deployment.units).find((x) => {
    if (x.id === u.id || !x.move || x.move.to !== mv.to || x.move.arriveS !== mv.arriveS) return false;
    const [tankers, others] = mv.withMission ? [u, x] : [x, u];
    const m = tankers.move!.withMission ? w.missions[tankers.move!.withMission] : undefined;
    return !!m && !others.move!.withMission && m.name.endsWith(` with ${others.name}`);
  });
}

/** Works out what cancelling a unit's move would do now, or why it is not possible. Pure: changes nothing. */
export function planMoveBack(w: World, unitId: string, sideOf: SideOf): Outcome<MoveBack> {
  const d = w.deployment, t = w.timeS, u = d.units[unitId];
  if (!u) return { ok: false, reason: "This unit no longer exists." };
  const mv = u.move;
  if (!mv) return { ok: false, reason: `${u.name} is not on the move: it is at ${d.bases[u.base]?.name}.` };
  if (mv.withMission) {
    const led = flyingWith(w, u);
    return led ? planMoveBack(w, led.id, sideOf) : { ok: false, reason: `${u.name} cannot turn back on its own.` };
  }
  const from = d.bases[mv.from], to = d.bases[mv.to];
  if (mv.back) return { ok: false, reason: `${u.name} is already on its way back to ${to?.name}.` };
  if (!from) return { ok: false, reason: `The base ${u.name} left no longer exists.` };
  if (from.fallen) return { ok: false, reason: `${from.name} is in the enemy's hands now, so ${u.name} cannot go back there.` };
  if (distanceM(basePosition(from, t), mv.fromPos) > SAILED_ON_M) return { ok: false, reason: `${from.name} has sailed on since ${u.name} left it. Wait until ${u.name} is in ${to?.name}, then send it on.` };
  const access = accessProblem(d, u.country, from, sideOf);
  if (access) return { ok: false, reason: access };

  const what = `the move of ${u.name} to ${to?.name ?? "its new base"}`;
  const it = u.count === 1 ? "It" : "They";
  const load = Object.entries(w.depots[storeOf(u.id)]?.[u.country] ?? {}).flatMap(([weapon, n]) => (n > 0 ? [{ weapon, n }] : []));
  const tk = flyingWith(w, u);
  const lines: string[] = [];
  let move: UnitMove | null = null, readyS = t;

  const left = t >= mv.leaveS;
  if (!left) {
    // Packing up starts this long before it leaves. A battery that waits for transport aircraft has not packed yet.
    const packs = setsUp(u) ? Math.min(RULES.roadSetupH / 2 * H, mv.leaveS - mv.departS) : mv.leaveS - mv.departS;
    const undo = Math.max(0, t - (mv.leaveS - packs));
    if (undo > 0) readyS = atTick(t + undo);
    lines.push(`${it} ${u.count === 1 ? "has" : "have"} not left yet and ${u.count === 1 ? "stays" : "stay"} at ${from.name}, ready again ${readyS > t ? `at ${clockText(readyS, w)}` : "at once"}.`);
  } else {
    const whole = mv.reachS - mv.leaveS, gone = Math.min(t, mv.reachS) - mv.leaveS;
    const setS = setsUp(u) ? RULES.roadSetupH / 2 * H : 0;
    // There already and setting up: first it packs up again what it has set up.
    const packS = Math.min(setS, Math.max(0, t - mv.reachS));
    const leaveS = t + packS - (whole - gone), reachS = t + packS + gone;
    readyS = atTick(reachS + setS);
    move = {
      from: mv.to, to: mv.from, fromPos: mv.toPos, toPos: mv.fromPos, departS: t, arriveS: readyS, leaveS, reachS, back: true,
      ...(mv.byAir ? { byAir: mv.byAir } : {}), ...(mv.route ? { route: [...mv.route].reverse() } : {}), why: "",
    };
    lines.push(`${it} ${u.count === 1 ? "turns" : "turn"} round now and ${u.count === 1 ? "is" : "are"} ready again at ${from.name} at ${clockText(readyS, w)}.`);
  }
  if (readyS > t && !move) {
    const at = mv.fromPos;
    move = { from: mv.from, to: mv.from, fromPos: at, toPos: at, departS: t, arriveS: readyS, leaveS: t, reachS: t, back: true, why: "" };
  }
  if (load.length) lines.push(`${u.count === 1 ? "Its" : "Their"} ${loadText(load)} ${left ? "come back with" : "stay with"} ${u.count === 1 ? "it" : "them"}.`);
  let tankers: MoveBack["tankers"] = null;
  if (tk) {
    const id = tk.move!.withMission!;
    const flight = tankersBack(w, tk, w.missions[id]!, u, left ? { pos: mv.fromPos, name: from.name, s: move!.reachS } : null);
    tankers = { unit: tk.id, id, flight };
    const home = d.bases[tk.base]?.name;
    lines.push(!flight ? `The tankers stay at ${home}.` : `The tankers ${left ? "fly back with them and then" : "go"} home to ${home}.`);
  }
  const why = `Move cancelled at ${clockText(t, w)}. ${lines.join(" ")}`;
  if (move) move = { ...move, why };
  return { ok: true, why, value: { unit: u.id, what, lines, readyS, move, tankers } };
}

/**
 * Tankers that fly with aircraft whose move is cancelled: on the ground they stay (null: no flight).
 * In the air they turn round, go with the aircraft to the base those left (`via`), and fly home.
 */
function tankersBack(w: World, tk: DUnit, m: Mission, u: DUnit, via: { pos: LatLon; name: string; s: number } | null): Mission | null {
  const t = w.timeS, s = missionAt(m, t);
  if (s.status === "preparing") return null;
  const base = w.deployment.bases[tk.base]!, home = { lat: base.lat, lon: base.lon };
  const e = EQUIPMENT_BY_ID.get(tk.equipment);
  const speed = Math.min(RULES.ferryMaxKmh, e?.kind === "aircraft" ? e.cruiseSpeedKmh.value : RULES.ferryMaxKmh) / 3.6;
  const keep = s.status === "holding" ? s.next + 1 : s.next;
  const wp = m.waypoints.slice(0, keep), arrive = m.arriveS.slice(0, keep), leave = m.leaveS.slice(0, keep), labels = m.labels.slice(0, keep);
  const go = (pos: LatLon, at: number, label: string) => { wp.push(pos); arrive.push(at); leave.push(at); labels.push(label); };
  if (s.status === "holding") leave[keep - 1] = t;
  else go(s.position, t, "Turns back");
  const turned = wp.length - 1;
  if (via && distanceM(via.pos, home) > 1000) go(via.pos, Math.round(via.s), `Back at ${via.name}`);
  const last = wp[wp.length - 1]!;
  go(home, via && last === wp[turned] ? Math.round(via.s) : Math.round(leave[leave.length - 1]! + distanceM(last, home) / speed), base.name);
  const why = `Flew with ${u.name}, whose move was cancelled at ${clockText(t, w)}. It goes home to ${base.name} and lands at ${clockText(arrive[arrive.length - 1]!, w)}.`;
  return {
    ...m, oneWay: false, waypoints: wp, arriveS: arrive, leaveS: leave, labels, targetIndex: turned,
    freeS: Math.round(arrive[arrive.length - 1]! + MISSION_RULES.turnaroundH * H), why, cancelled: { s: t, why, back: false },
  };
}

/** Cancels a unit's move (see planMoveBack). */
export function orderMoveBack(w: World, unitId: string, sideOf: SideOf): Outcome<World> {
  const p = planMoveBack(w, unitId, sideOf);
  if (!p.ok) return p;
  const { move, tankers } = p.value, id = p.value.unit;
  const u = w.deployment.units[id]!, to = u.move!.to;
  let units: Record<string, DUnit> = { ...w.deployment.units, [id]: { ...u, move } };
  let missions = w.missions;
  if (tankers) {
    // They never moved base: their unit is still at home, and busy until they have landed.
    units = { ...units, [tankers.unit]: { ...units[tankers.unit]!, move: null } };
    const { [tankers.id]: _flight, ...others } = missions;
    missions = tankers.flight ? { ...missions, [tankers.id]: tankers.flight } : others;
  }
  let world: World = unloadTick({ ...w, missions, deployment: { ...w.deployment, units } });
  world = noTeam(world, u, to);
  if (!move) world = rejoin(world, id);
  if (tankers && !tankers.flight) world = rejoin(world, tankers.unit);
  return { ok: true, why: p.why, value: world };
}

/** The ground team of a high-flying aircraft does not go to the new base either, unless another one still moves there. */
function noTeam(w: World, u: DUnit, to: string): World {
  const hi = highFlightOf(u.equipment), at = w.groundTeams?.[to];
  if (!hi || at === undefined || at <= w.timeS) return w;
  if (Object.values(w.deployment.units).some((x) => highFlightOf(x.equipment) && (x.move ? x.move.to : x.base) === to)) return w;
  const { [to]: _team, ...groundTeams } = w.groundTeams!;
  return { ...w, groundTeams };
}

const returning = new WeakMap<Deployment["units"], readonly DUnit[]>();
/** Units whose move was cancelled and that are back at their base by `t`. */
export function comingHome(d: Deployment, t: number): string[] {
  let list = returning.get(d.units);
  if (!list) returning.set(d.units, list = Object.values(d.units).filter((u) => u.move?.back));
  return list.length ? list.filter((u) => u.move!.arriveS <= t).map((u) => u.id) : [];
}

/**
 * A part that was split off a unit to move, and is back with the rest: one unit again. It stays on
 * its own when something still refers to it (a mission it flew, a loss, a standing order), and so do ships.
 */
export function rejoin(w: World, id: string): World {
  const units = w.deployment.units, part = units[id], whole = units[id.replace(/\.d\d+$/, "")];
  if (!part || !whole || part === whole || part.cls === "ship") return w;
  if (part.move || whole.move || part.base !== whole.base || part.equipment !== whole.equipment || whole.count < 1) return w;
  if (w.cover?.[id] || w.outOfAction?.some((x) => x.unit === id) || Object.keys(w.losses).some((k) => k.startsWith(`grp:${id}#`)) || Object.values(w.missions).some((m) => m.unit === id)) return w;
  const { [id]: _part, ...rest } = units;
  return { ...w, deployment: { ...w.deployment, units: { ...rest, [whole.id]: { ...whole, count: whole.count + part.count } } } };
}
