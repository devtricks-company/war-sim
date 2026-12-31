/**
 * Electronic warfare: jamming aircraft such as the EA-18G Growler.
 *
 * While it is in the air, a jamming aircraft does four things (each a simple GAME rule, not a
 * measured one; the aircraft's own figures are in the catalogue under electronicWarfare):
 *
 * 1. Listening. Its receivers hear enemy air defence radars within sensorRangeKm, name them and fix
 *    them to within fixKm (in recon.ts, like a signals aircraft but sharper). They also sometimes hear
 *    the radios of missile launcher crews, which gives a rough position.
 * 2. Jamming radars. Enemy air defence within jamKm of it has a lower chance against your aircraft
 *    and against your missiles and drones, and wastes interceptors on false targets.
 * 3. Cutting communications. Enemy batteries within jamKm can't share a picture over their data
 *    links, so each handles fewer threats at once, and enemy fighters can't be guided onto them.
 * 4. Hitting back. When an enemy battery switches its radar on to track your aircraft, a jamming
 *    aircraft with anti-radar missiles left fires a pair at it; the battery switches its radar off
 *    for a while to survive, and may be destroyed.
 */
import { EQUIPMENT_BY_ID, loadsFor } from "../data";
import { distanceM } from "./detmath";
import type { LatLon, Side, SideOf } from "./deployment";
import { launch, missionAt, type Mission, type World } from "./missions";
import { RECON_RULES, addNote, airborne, baseName, enemyTargets } from "./recon";
import { changeDepot, weaponStock } from "./cargo";
import { decoyNear, decoysUp } from "./decoys";
import { heightKm, hiddenBy, samReachKm } from "./highflight";
import { clockText } from "./prewar";

export const EW_RULES = {
  /** Chance per five-minute look that a jamming aircraft's receivers locate an air defence radar within range. */
  listenFind: 0.5,
  /** Chance per five-minute look that signals receivers hear a launcher crew's radio within range, and how rough that fix is, km. */
  radioFind: 0.03,
  radioErrorKm: 10,
  /** Enemy surface-to-air chance against your aircraft within jamming range. */
  vsAircraft: 0.5,
  /** Enemy interceptor chance against your missiles and drones arriving within jamming range. */
  vsMissiles: 0.7,
  /** Extra interceptors a jammed battery wastes on false targets each time it engages. */
  falseTargets: 1,
  /** Share of threats a battery can engage at once when its data links are jammed. */
  cutOffChannels: 0.5,
  /** Anti-radar missiles fired at once at a battery that tracks your aircraft. */
  harmPair: 2,
  /** Hours a battery keeps its radar off after anti-radar missiles are fired at it. */
  quietH: 1,
  /** The anti-radar missile jamming aircraft carry. */
  harm: "agm-88",
} as const;

const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");

export interface Jammer {
  mission: Mission;
  pos: LatLon;
  jamKm: number;
  name: string;
}

/** The side's jamming aircraft in the air at time t, where they are. */
export function jammers(w: World, side: Side, t: number): Jammer[] {
  const out: Jammer[] = [];
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "flight") continue;
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    const ew = e?.kind === "aircraft" ? e.electronicWarfare : undefined;
    if (!ew) continue;
    const s = missionAt(m, t);
    if (s.status !== "outbound" && s.status !== "holding" && s.status !== "returning") continue;
    out.push({ mission: m, pos: s.position, jamKm: ew.jamKm.value, name: e!.name });
  }
  return out;
}

/** The side's nearest jamming aircraft whose jamming reaches this point at time t, or null. */
export function jammerOver(w: World, side: Side, pos: LatLon, t: number): Jammer | null {
  let best: Jammer | null = null;
  let bestD = Infinity;
  for (const j of jammers(w, side, t)) {
    const d = distanceM(j.pos, pos);
    if (d <= j.jamKm * KM && d < bestD) { best = j; bestD = d; }
  }
  return best;
}

/** Anti-radar missiles a jamming flight still carries: its load, less those reserved for its own target and those fired back. */
export function harmsLeft(w: World, m: Mission): number {
  const per = loadsFor(m.equipment).find((l) => l.weapon === EW_RULES.harm)?.perAircraft.value ?? 0;
  const reserved = m.aim?.weapon === EW_RULES.harm ? m.aim.weapons : 0;
  let fired = 0;
  for (const x of Object.values(w.missions)) if (x.firedBy === m.id) fired += x.count;
  return Math.max(0, per * m.count - reserved - fired);
}

const eqName = (id: string | null) => (id ? EQUIPMENT_BY_ID.get(id)?.name ?? id : "");

/**
 * Every half hour, when enemy air defence looks for targets: a battery that switches its radar on
 * to track the side's aircraft gets a pair of anti-radar missiles from the nearest jamming aircraft
 * in range that still has them, and switches its radar off.
 */
export function ewTick(w: World, t: number, sideOf: SideOf): World {
  if (t % (RECON_RULES.engageEveryMin * 60) !== 0) return w;
  let world = w;
  const harm = EQUIPMENT_BY_ID.get(EW_RULES.harm);
  if (harm?.kind !== "missile") return w;
  const harmRangeKm = harm.rangeKm.value;
  for (const side of ["A", "B"] as const) {
    const js = jammers(world, side, t);
    if (!js.length || !js.some((j) => harmsLeft(world, j.mission) >= EW_RULES.harmPair)) continue;
    const flights = Object.values(world.missions).filter((m) => m.side === side && airborne(m, t)).map((m) => ({ pos: missionAt(m, t).position, height: heightKm(m, t), hidden: hiddenBy(world, m) }));
    const lures = decoysUp(world, side, t);
    for (const tg of enemyTargets(world, side, sideOf, t)) {
      if (tg.kind !== "group" || !tg.sam || !tg.emits) continue;
      // Only a battery tracking the side's aircraft, or decoys it takes for aircraft, has its radar on.
      const real = flights.some((f) => distanceM(f.pos, tg.pos) < samReachKm(tg.sam!, f.height, f.hidden) * KM);
      if (!real && !decoyNear(lures, tg.pos, tg.sam.rangeKm)) continue;
      const what = real ? "your aircraft" : "your decoys";
      const j = js
        .filter((x) => harmsLeft(world, x.mission) >= EW_RULES.harmPair && distanceM(x.pos, tg.pos) <= harmRangeKm * KM)
        .sort((a, b) => distanceM(a.pos, tg.pos) - distanceM(b.pos, tg.pos) || a.mission.id.localeCompare(b.mission.id))[0];
      if (!j) continue;
      const u = world.deployment.units[j.mission.unit];
      if (!u || weaponStock(world, u, EW_RULES.harm) < EW_RULES.harmPair) continue;
      const id = `M${world.nextId}`;
      const km = distanceM(j.pos, tg.pos) / KM;
      const arrive = t + Math.max(60, Math.round((km * KM) / (harm.speedKmh.value / 3.6)));
      const where = baseName(world, tg);
      const radar = `${eqName(tg.equipment)} radar near ${where}`;
      const n = EW_RULES.harmPair;
      const m: Mission = {
        id, kind: "missile", task: "launch", side, country: j.mission.country, unit: j.mission.unit, count: n, equipment: EW_RULES.harm,
        name: `${j.mission.op ? `${j.mission.op} · ` : ""}HARM ${id}: ${n} from ${j.mission.id} (${j.name})`,
        waypoints: [j.pos, tg.pos], arriveS: [t, arrive], leaveS: [t, arrive], labels: ["Fired", "Radar"], targetIndex: 1,
        orderedS: t, freeS: t, minFuel: null, fuel: null, busyUnits: 0, refuelAt: [], tanker: null, oneWay: true,
        why: `${j.name} (${j.mission.id}) heard the ${radar} switch on to track ${what} and fired ${n} × ${harm.name} at it from ${Math.round(km)} km.`,
        lost: null, op: j.mission.op, role: "sead",
        aim: { targetId: tg.id, name: radar, pos: tg.pos, weapon: EW_RULES.harm, weapons: n },
        result: null, parent: null, defence: null, firedBy: j.mission.id,
      };
      // The missiles come off the aircraft: from the country's stock (launch) and its base's store.
      world = launch(world, { missions: [m], warnings: [], why: "" });
      world = { ...world, depots: changeDepot(world.depots, u.base, u.country, EW_RULES.harm, -n), quiet: { ...world.quiet, [tg.id]: t + EW_RULES.quietH * 3600 } };
      world = addNote(world, side, t, `${j.name} (${j.mission.id}) fired ${n} × ${harm.name} at the ${radar}, which was tracking ${what}, at ${clockText(t, w)}.`);
      world = addNote(world, other(side), t, `${tg.name} near ${where} switched its radar off for ${EW_RULES.quietH} hour${EW_RULES.quietH === 1 ? "" : "s"}: anti-radar missiles were fired at it.`);
    }
  }
  return world;
}
