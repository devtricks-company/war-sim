/**
 * Wild Weasels: fighters that hunt enemy air defence. Jay asked for them on 24 Dec 2026, from a
 * description of the US Air Force's F-16CM Block 50/52 (F-16CJ) with the HTS pod.
 *
 * What a Wild Weasel does in the game (its figures are in the catalogue under wildWeasel; the rest are
 * game values in WEASEL_RULES):
 *
 * 1. Listening and fixing (recon.ts, look). The HTS pod hears enemy radars that are on, all around the
 *    aircraft, without sending anything itself. One aircraft alone first gets a rough fix (a few miles);
 *    each new bearing as it flies on and turns halves the error, down to near weapon grade. Two or more
 *    aircraft share bearings over Link 16 and fix the radar at once, close enough to aim GPS bombs.
 * 2. Baiting and shooting first (weaselTick, every half hour before enemy air defence fires). A radar
 *    the side has located that switches on to track your aircraft (the Wild Weasel itself, flying at the
 *    edge of its reach as bait, or the aircraft it protects) gets a pair of HARMs before it can complete
 *    its shot. The crew switches the radar off to survive, so the battery is silent for an hour while
 *    your aircraft pass. The HARMs fly on to where the radar was located: a weapon-grade fix still hits
 *    it, a rough fix misses.
 * 3. Destroying the site (strike.ts). Bombs aimed at the fix destroy launchers for good. Its targeting
 *    pod, pointed at the fix, finds the battery within a few km and guides bombs dropped over it onto it.
 * 4. Its own jamming pod makes it harder to hit (defence.ts, samJam).
 */
import { EQUIPMENT_BY_ID } from "../data";
import { distanceM } from "./detmath";
import type { LatLon, Side, SideOf } from "./deployment";
import { launch, missionAt, type Mission, type World } from "./missions";
import { RECON_RULES, addNote, airborne, baseName, enemyTargets, type Contact, type Target } from "./recon";
import { EW_RULES, harmsLeft } from "./ew";
import { changeDepot, weaponStock } from "./cargo";
import { aircraftLinked, linked } from "./network";
import { decoyNear, decoysUp } from "./decoys";
import { heightKm, hiddenBy, samReachKm } from "./highflight";
import { clockText } from "./prewar";

export const WEASEL_RULES = {
  /** Chance per five-minute look that the HTS pod picks up a radar that is on, within its range. */
  hear: 0.5,
  /** One aircraft alone: each new bearing shrinks its fix to this share. */
  soloShrink: 0.5,
  /** ...but never closer than this many times the fix two aircraft get (position quality PGM 2 rather than PGM 1). */
  soloBestFactor: 2,
  /** A fix this close or closer is good enough to aim bombs and HARMs at a radar that has switched off, km (STRIKE_RULES.hitKm). */
  weaponGradeKm: 1,
  /** HARMs are fired first only at a fix seen within this many hours: the battery may have moved since. */
  freshH: 1,
  /** Share of the enemy's surface-to-air chance against a Wild Weasel with its own jamming pod on. A game value. */
  selfJam: 0.7,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");

/** The Wild Weasel kit of an aircraft type, if it is one. */
export function weaselKit(equipmentId: string) {
  const e = EQUIPMENT_BY_ID.get(equipmentId);
  return e?.kind === "aircraft" ? e.wildWeasel : undefined;
}

export interface Weasel {
  mission: Mission;
  pos: LatLon;
  name: string;
  /** How far its HTS pod hears radars, km. */
  hearKm: number;
}

/** The side's Wild Weasel flights in the air at time t, where they are, in mission order. */
export function weasels(w: World, side: Side, t: number): Weasel[] {
  const out: Weasel[] = [];
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "flight" || !airborne(m, t)) continue;
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    if (e?.kind !== "aircraft" || !e.wildWeasel) continue;
    out.push({ mission: m, pos: missionAt(m, t).position, name: e.name, hearKm: e.sensorRangeKm?.value ?? 0 });
  }
  return out.sort((a, b) => Number(a.mission.id.slice(1)) - Number(b.mission.id.slice(1)));
}

/** Share of the enemy's surface-to-air chance against this flight from its own jamming pod (1 when it has none). */
export function selfJamOf(m: Mission): number {
  return weaselKit(m.equipment) ? WEASEL_RULES.selfJam : 1;
}

/** A fix of a radar that a Wild Weasel can build on: the battery has not moved since (from signals or a look). */
function usableFix(c: Contact | undefined, tg: Target): number | null {
  if (!c || c.goneS !== null || c.destroyedS !== null || c.level === "suspected") return null;
  return distanceM(c, tg.pos) <= c.errorKm * KM + 500 ? c.errorKm : null;
}

/** How a Wild Weasel's look fixed a radar. */
export interface HtsFix {
  errorKm: number;
  /** Two or more aircraft shared bearings: in the same flight, or with this other flight over Link 16. */
  team: boolean;
  partner: Mission | null;
  /** The fix before this look, if there was one it could build on. */
  before: number | null;
}

/**
 * How closely a Wild Weasel flight fixes a radar it hears at time t. Two or more aircraft (the flight
 * itself, or another Wild Weasel flight of a linked country whose pod also reaches the radar) get the
 * team fix at once. One aircraft alone gets its rough first fix, then halves the side's latest fix with
 * every look from a new bearing.
 */
export function htsFix(w: World, m: Mission, tg: Target, t: number, known: Contact | undefined): HtsFix | null {
  const kit = weaselKit(m.equipment);
  if (!kit) return null;
  const best = kit.teamFixKm.value;
  const before = usableFix(known, tg);
  const partner = m.count >= 2 ? null : weasels(w, m.side, t).find((x) => x.mission.id !== m.id
    && distanceM(x.pos, tg.pos) <= x.hearKm * KM
    && (x.mission.country === m.country || (aircraftLinked(w, m.country) && aircraftLinked(w, x.mission.country) && linked(w, t, m.country, x.mission.country))))?.mission ?? null;
  if (m.count >= 2 || partner) return { errorKm: Math.min(best, before ?? best), team: true, partner, before };
  const soloBest = best * WEASEL_RULES.soloBestFactor;
  const errorKm = before === null ? kit.soloFixKm.value : before <= soloBest ? before : Math.max(soloBest, before * WEASEL_RULES.soloShrink);
  return { errorKm, team: false, partner: null, before };
}

/** "within 8 km", "within 200 m". */
export function fixText(km: number): string {
  return km < 1 ? `within ${Math.round(km * 1000)} m` : `within ${Math.round(km * 10) / 10} km`;
}

const eqName = (id: string | null) => (id ? EQUIPMENT_BY_ID.get(id)?.name ?? id : "");

/**
 * Every half hour, before enemy air defence fires: a battery the side has located (by its own Wild
 * Weasels or any other sensor) that switches its radar on to track the side's aircraft gets a pair of
 * HARMs from the nearest Wild Weasel that has the fix within HARM range. The battery switches its radar
 * off at once, so it does not fire this time. The HARMs are aimed at the fix.
 */
export function weaselTick(w: World, t: number, sideOf: SideOf): World {
  if (t % (RECON_RULES.engageEveryMin * 60) !== 0) return w;
  const harm = EQUIPMENT_BY_ID.get(EW_RULES.harm);
  if (harm?.kind !== "missile") return w;
  const harmRangeKm = harm.rangeKm.value;
  const n = EW_RULES.harmPair;
  let world = w;
  for (const side of ["A", "B"] as const) {
    if (!weasels(world, side, t).some((x) => harmsLeft(world, x.mission) >= n)) continue;
    const fixes = Object.values(world.intel[side].contacts)
      .filter((c) => c.kind === "group" && c.cls === "air-defence" && c.level !== "suspected" && c.goneS === null && c.destroyedS === null && c.seenS > t - WEASEL_RULES.freshH * H)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (!fixes.length) continue;
    const truth = new Map(enemyTargets(world, side, sideOf, t).map((x) => [x.id, x]));
    const flights = Object.values(world.missions).filter((m) => m.side === side && airborne(m, t)).map((m) => ({ m, pos: missionAt(m, t).position, height: heightKm(m, t), hidden: hiddenBy(world, m) }));
    const lures = decoysUp(world, side, t);
    for (const c of fixes) {
      const tg = truth.get(c.id);
      if (!tg?.sam || !tg.emits) continue;
      // Its radar is on to track an aircraft of the side within its reach, or decoys it takes for aircraft.
      const tracked = flights.filter((f) => distanceM(f.pos, tg.pos) < samReachKm(tg.sam!, f.height, f.hidden) * KM);
      const lured = decoyNear(lures, tg.pos, tg.sam.rangeKm);
      if (!tracked.length && !lured) continue;
      const j = weasels(world, side, t)
        .filter((x) => harmsLeft(world, x.mission) >= n && distanceM(x.pos, c) <= harmRangeKm * KM)
        .sort((a, b) => distanceM(a.pos, c) - distanceM(b.pos, c) || a.mission.id.localeCompare(b.mission.id))[0];
      if (!j) continue;
      const u = world.deployment.units[j.mission.unit];
      if (!u || weaponStock(world, u, EW_RULES.harm) < n) continue;
      const aim = { lat: c.lat, lon: c.lon };
      const km = distanceM(j.pos, aim) / KM;
      const id = `M${world.nextId}`;
      const arrive = t + Math.max(60, Math.round((km * KM) / (harm.speedKmh.value / 3.6)));
      const where = baseName(world, tg);
      const radar = `${eqName(tg.equipment)} radar near ${where}`;
      const bait = tracked.some((f) => f.m.id === j.mission.id);
      const what = bait ? "it" : tracked.length ? "your aircraft" : "your decoys";
      const good = c.errorKm <= WEASEL_RULES.weaponGradeKm;
      const m: Mission = {
        id, kind: "missile", task: "launch", side, country: j.mission.country, unit: j.mission.unit, count: n, equipment: EW_RULES.harm,
        name: `${j.mission.op ? `${j.mission.op} · ` : ""}HARM ${id}: ${n} from ${j.mission.id} (${j.name})`,
        waypoints: [j.pos, aim], arriveS: [t, arrive], leaveS: [t, arrive], labels: ["Fired", "Radar"], targetIndex: 1,
        orderedS: t, freeS: t, minFuel: null, fuel: null, busyUnits: 0, refuelAt: [], tanker: null, oneWay: true,
        why: `The ${radar} switched on to track ${bait ? `${j.name} ${j.mission.id} itself, flying at the edge of its reach as bait` : tracked.length ? "your aircraft" : `your decoys (${lured!.id}), taking them for aircraft`}. `
          + `${j.name} (${j.mission.id}) had it located ${fixText(c.errorKm)} and fired ${n} × ${harm.name} first, from ${Math.round(km)} km, before the battery could complete its shot. `
          + `The crew switched the radar off, so the HARMs fly on to the fix: ${good ? "close enough to hit the radar even though it is off" : "too rough to hit a radar that is off, but the battery was kept quiet"}.`,
        lost: null, op: j.mission.op, role: "sead",
        aim: { targetId: tg.id, name: radar, pos: aim, weapon: EW_RULES.harm, weapons: n },
        result: null, parent: null, defence: null, firedBy: j.mission.id,
      };
      world = launch(world, { missions: [m], warnings: [], why: "" });
      world = { ...world, depots: changeDepot(world.depots, u.base, u.country, EW_RULES.harm, -n), quiet: { ...world.quiet, [tg.id]: t + EW_RULES.quietH * H } };
      world = addNote(world, side, t, `${j.name} (${j.mission.id}) fired ${n} × ${harm.name} first at the ${radar} as it switched on to track ${what}, at ${clockText(t, w)}. It went quiet before it could fire. Its fix: ${fixText(c.errorKm)}.`);
      world = addNote(world, other(side), t, `${tg.name} near ${where} switched its radar off for ${EW_RULES.quietH} hour${EW_RULES.quietH === 1 ? "" : "s"} before it could fire: anti-radar missiles were fired at it.`);
    }
  }
  return world;
}
