/**
 * Patrols that also carry a bomb or a missile for targets on the ground or at sea. Jay asked for it on 31 Dec 2026:
 * "I select the weapon for the patrol. The patrol can hit the target that I select."
 *
 * 1. What it carries. When a patrol is ordered, it can be given one of the strike weapons of its aircraft type
 *    (Mission.strike), besides its air-to-air missiles. As on armed patrols at sea (seahunt.ts), the weapons stay in
 *    the store of its base until they are let go: a full load is what each aircraft carries, and no more than the
 *    base has.
 * 2. The order (orderPatrolStrike). While it is in the air it can be sent to attack a base, a target its side has
 *    found, or a point. Near enough, it lets its weapons go at once. Else it flies to the nearest place from which
 *    they reach (the same share of their range as in a strike), lets them go there (armedTick), and goes back to its
 *    place for the time that is left, or home when its fuel does not allow that.
 * 3. The weapons fly on as their own mission, as the stand-off missiles of a strike do: the enemy's air defence fires
 *    at them, and what gets through is rolled like any other strike (strike.ts). A bomb is still a bomb.
 * 4. While it is on its way to attack, it does not go for enemy aircraft by itself (cap.ts).
 *
 * Nobody attacks before the war begins. Both sides follow the same rules; the computer does not use this yet.
 */
import { EQUIPMENT_BY_ID, loadsFor } from "../data";
import { distanceM, intermediate } from "./detmath";
import type { LatLon, Outcome, SideOf } from "./deployment";
import { launch, missionAt, planHome, planRetarget, retargetable, type Mission, type World } from "./missions";
import { addNote, airborne, knownDanger } from "./recon";
import { changeDepot, weaponStock } from "./cargo";
import { STRIKE_RULES, fitsTarget, type StrikeTarget } from "./strike";
import { homeOf, untilOf } from "./cap";
import { isDecoy } from "./decoys";
import { clockText, tooEarly } from "./prewar";

export const ARMED_RULES = {
  /** It flies to this share of the distance from which its weapons reach, so that it is surely near enough. */
  closeShare: 0.95,
  /** After its attack it goes back to its place for the time that is left, or the longest of these hours that its fuel allows. */
  stayH: [4, 3, 2, 1.5, 1, 0.5, 0.25] as readonly number[],
  /** It was sent somewhere else when its point is farther than this from the place it was to fire from, km. */
  nearKm: 2,
} as const;

const KM = 1000;
const H = 3600;

/** The attack a patrol is on its way to. */
export interface PatrolAttack {
  targetId: string;
  name: string;
  /** Where it aims, and the place it flies to, from which its weapons reach. */
  pos: LatLon;
  from: LatLon;
  weapons: number;
  /** Its patrol place, and until when it was to stay there. */
  back: { at: LatLon; untilS: number };
}

export interface PatrolStrikeOrder {
  mission: string;
  target: StrikeTarget;
  /** Weapons to use; all it has left when left out. */
  weapons?: number;
}

/** What happens when a patrol is sent to attack: its new route (none when it fires from where it is), and the times. */
export interface PatrolStrikePlan {
  missions: Mission[];
  weapons: number;
  /** When it lets its weapons go, and when they arrive. */
  fireS: number;
  hitS: number;
  warnings: string[];
  why: string;
}

/** The strike weapons a patrol of this aircraft type can be given: bombs and missiles, no decoys. */
export function strikeLoads(equipment: string): { weapon: string; per: number }[] {
  return loadsFor(equipment).filter((l) => EQUIPMENT_BY_ID.get(l.weapon)?.kind === "missile" && !isDecoy(l.weapon)).map((l) => ({ weapon: l.weapon, per: l.perAircraft.value }));
}

/** The strike weapon a patrol carries: which, how many on each aircraft, and how far from the target it lets it go, km. */
export function strikeLoad(m: Mission): { weapon: string; name: string; per: number; releaseKm: number } | null {
  if (m.kind !== "flight" || m.task !== "patrol" || !m.strike) return null;
  const l = loadsFor(m.equipment).find((x) => x.weapon === m.strike);
  const e = EQUIPMENT_BY_ID.get(m.strike);
  if (!l || e?.kind !== "missile") return null;
  return { weapon: m.strike, name: e.name, per: l.perAircraft.value, releaseKm: e.rangeKm.value * STRIKE_RULES.releaseShare };
}

/** Strike weapons a patrol still has: its load, less what it let go, and no more than its base has in store. */
export function strikeLeft(w: World, m: Mission): number {
  const load = strikeLoad(m), u = w.deployment.units[m.unit];
  if (!load || !u) return 0;
  let fired = 0;
  for (const x of Object.values(w.missions)) if (x.firedBy === m.id && x.equipment === load.weapon) fired += x.count;
  return Math.max(0, Math.min(load.per * m.count - fired, weaponStock(w, u, load.weapon)));
}

/** Works out an attack by a patrol in the air, without ordering it. */
export function planPatrolStrike(w: World, o: PatrolStrikeOrder, sideOf: SideOf): Outcome<PatrolStrikePlan> {
  const early = tooEarly(w);
  if (early) return early;
  const m = w.missions[o.mission];
  const u = m ? w.deployment.units[m.unit] : undefined;
  if (!m || !u) return { ok: false, reason: "Unknown mission." };
  const load = strikeLoad(m);
  if (!load) return { ok: false, reason: `${m.name} carries no bombs or missiles for targets on the ground. Choose one when you order a patrol.` };
  const t = w.timeS, s = missionAt(m, t);
  if (m.lost) return { ok: false, reason: "This flight was shot down." };
  if (!airborne(m, t)) return { ok: false, reason: t < m.leaveS[0]! ? "It has not taken off yet. Give the order when it is in the air." : "It has already landed." };
  if (m.cancelled || s.status === "returning") return { ok: false, reason: "It is on its way home." };
  if (m.cap?.chase) return { ok: false, reason: "It is going for enemy aircraft now. Give the order after the fight." };
  const left = strikeLeft(w, m);
  if (left < 1) return { ok: false, reason: `It has no ${load.name} left.` };
  if (!fitsTarget(w, load.weapon, o.target)) return { ok: false, reason: `${load.name} is not made for this kind of target.` };
  const e = EQUIPMENT_BY_ID.get(load.weapon);
  if (e?.kind !== "missile") return { ok: false, reason: "Unknown weapon." };
  const n = Math.min(left, Math.max(1, Math.round(o.weapons ?? left)));
  const here = s.position;
  const d = distanceM(here, o.target.pos);
  const flightS = (m_: number) => Math.max(60, Math.round(m_ / (e.speedKmh.value / 3.6)));
  if (d <= load.releaseKm * KM) {
    const why = `It is ${Math.round(d / KM)} km from ${o.target.name}, near enough: it lets go ${n} × ${load.name} now, and stays on patrol.`;
    return { ok: true, why, value: { missions: [], weapons: n, fireS: t, hitS: t + flightS(d), warnings: [], why } };
  }
  const ready = retargetable(w, m.id);
  if (!ready.ok) return ready;
  const fromKm = load.releaseKm * ARMED_RULES.closeShare;
  const from = intermediate(o.target.pos, here, (fromKm * KM) / d);
  const r = planRetarget(w, { mission: m.id, target: from, loiterH: 0.25 });
  if (!r.ok) return r;
  const next = r.value.missions[0]!;
  const fireS = next.arriveS[next.targetIndex]!;
  const warnings = [...r.value.warnings];
  const danger = knownDanger(w, m.side, next, t, sideOf);
  if (danger.risk > 0.005) warnings.push(`Known air defence on the way (${danger.threats.join(", ")}): chance of losing it about ${Math.round(danger.risk * 100)}%.`);
  const attack: PatrolAttack = { targetId: o.target.id, name: o.target.name, pos: o.target.pos, from, weapons: n, back: m.attack?.back ?? { at: homeOf(m), untilS: untilOf(m) } };
  const why = `It flies ${Math.round((d - fromKm * KM) / KM)} km to a place ${Math.round(fromKm)} km from ${o.target.name}, lets go ${n} × ${load.name} there at ${clockText(fireS, w)}, and goes back to its place.`;
  return { ok: true, why, value: { missions: r.value.missions.map((x, i) => (i === 0 ? { ...x, attack } : x)), weapons: n, fireS, hitS: fireS + flightS(fromKm * KM), warnings, why } };
}

/** Sends a patrol in the air to attack a target with the strike weapon it carries. */
export function orderPatrolStrike(w: World, o: PatrolStrikeOrder, sideOf: SideOf): Outcome<World> {
  const p = planPatrolStrike(w, o, sideOf);
  if (!p.ok) return p;
  const m = w.missions[o.mission]!;
  if (!p.value.missions.length) {
    const fired = fire(w, m, { targetId: o.target.id, name: o.target.name, pos: o.target.pos }, p.value.weapons, w.timeS);
    // It was on its way to another target: that is off, and it goes back to its place.
    return { ok: true, why: p.value.why, value: m.attack ? goBack(fired, m.id, w.timeS) : fired };
  }
  const missions = { ...w.missions };
  for (const x of p.value.missions) missions[x.id] = x;
  return { ok: true, why: p.value.why, value: addNote({ ...w, missions }, m.side, w.timeS, `${m.name} was sent to attack ${o.target.name}. ${p.value.why}`) };
}

/** Lets so many weapons go at a target: they fly on as a mission of their own, and leave the store of its base. */
function fire(w: World, p: Mission, a: Pick<PatrolAttack, "targetId" | "name" | "pos">, n: number, t: number): World {
  const load = strikeLoad(p), u = w.deployment.units[p.unit];
  const e = load ? EQUIPMENT_BY_ID.get(load.weapon) : undefined;
  if (!load || !u || e?.kind !== "missile") return w;
  const count = Math.min(n, strikeLeft(w, p));
  if (count < 1) return w;
  const from = missionAt(p, t).position;
  const km = distanceM(from, a.pos) / KM;
  const plane = EQUIPMENT_BY_ID.get(p.equipment)?.name ?? p.equipment;
  const id = `M${w.nextId}`;
  const arrive = t + Math.max(60, Math.round((km * KM) / (e.speedKmh.value / 3.6)));
  const m: Mission = {
    id, kind: "missile", task: "launch", side: p.side, country: p.country, unit: p.unit, count, equipment: load.weapon,
    name: `${e.name} ${id}: ${count} from ${p.id} (${plane})`,
    waypoints: [from, a.pos], arriveS: [t, arrive], leaveS: [t, arrive], labels: ["Released", "Target"], targetIndex: 1,
    orderedS: t, freeS: t, minFuel: null, fuel: null, busyUnits: 0, refuelAt: [], tanker: null, oneWay: true,
    why: `${plane} (${p.id}) on patrol was ordered to attack ${a.name} and let go ${count} × ${e.name} from ${Math.round(km)} km.`,
    lost: null, op: null, role: "strike",
    aim: { targetId: a.targetId, name: a.name, pos: a.pos, weapon: load.weapon, weapons: count },
    result: null, parent: null, defence: null, firedBy: p.id,
    // Short of the stand-off distance of a strike it is a bomb, and counted as one.
    ...(e.rangeKm.value < STRIKE_RULES.standoffKm ? { bomb: true as const } : {}),
  };
  const world = launch(w, { missions: [m], warnings: [], why: "" });
  return addNote({ ...world, depots: changeDepot(world.depots, u.base, u.country, load.weapon, -count) }, p.side, t,
    `${plane} (${p.id}) on patrol let go ${count} × ${e.name} at ${a.name} from ${Math.round(km)} km at ${clockText(t, w)}. They arrive at ${clockText(arrive, w)}.`);
}

/** After its attack, or when it is off: back to its patrol place if time and fuel allow, else home. */
function goBack(w: World, id: string, t: number): World {
  const m0 = w.missions[id]!;
  if (!m0.attack) return w;
  const { attack, ...m } = m0;
  const world: World = { ...w, missions: { ...w.missions, [id]: m } };
  if (m.lost || m.cancelled || !airborne(m, t)) return world;
  const now = { ...world, timeS: t };
  const put = (ms: readonly Mission[]): World => {
    const missions = { ...world.missions };
    for (const x of ms) missions[x.id] = x;
    const mine = missions[id]!;
    // A fighter patrol remembers until when it stays (cap.ts).
    if (mine.cap) missions[id] = { ...mine, cap: { ...mine.cap, untilS: mine.leaveS[mine.targetIndex]! } };
    return { ...world, missions };
  };
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if ((e?.kind === "aircraft" || e?.kind === "drone") && retargetable(now, id).ok) {
    const there = t + distanceM(missionAt(m, t).position, attack.back.at) / (e.cruiseSpeedKmh.value / 3.6);
    const left = (attack.back.untilS - there) / H;
    for (const loiterH of [left, ...ARMED_RULES.stayH]) {
      if (loiterH > left || loiterH < 0.25) continue;
      const r = planRetarget(now, { mission: id, target: attack.back.at, loiterH });
      if (r.ok) return put(r.value.missions);
    }
  }
  const r = planHome(now, id, "Its attack is done.");
  return r.ok ? put(r.value) : world;
}

/** Patrols that were sent to attack: those that have reached their place let their weapons go, then go back. */
export function armedTick(w: World, t: number, _sideOf: SideOf): World {
  let world = w;
  for (const m0 of Object.values(w.missions)) {
    if (!m0.attack) continue;
    const m = world.missions[m0.id]!, a = m.attack;
    if (!a) continue;
    const off = (): World => { const { attack: _attack, ...rest } = m; return { ...world, missions: { ...world.missions, [m.id]: rest } }; };
    if (m.lost || m.cancelled || !airborne(m, t)) { world = off(); continue; }
    const s = missionAt(m, t);
    // Called home, or sent to another point since: the attack is off.
    if (s.status === "returning" || distanceM(m.waypoints[m.targetIndex]!, a.from) > ARMED_RULES.nearKm * KM) { world = off(); continue; }
    if (s.status !== "holding") continue;
    world = goBack(fire(world, m, a, a.weapons, t), m.id, t);
  }
  return world;
}
