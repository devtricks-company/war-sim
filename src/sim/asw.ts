/**
 * Hunting submarines (step 14).
 *
 * Every five minutes each thing that can hear a submarine gets a chance to: the sonar of warships, the
 * helicopters of warships with a sonar on a cable, aircraft that drop floating microphones (sonobuoys)
 * such as the P-8A, and other submarines. The chance depends on how quiet the submarine is, on what it is
 * doing (its snorkel is up, it has just fired, it runs from an attack), and on how far it is. Once
 * something has been heard, everybody looks there, and the next chance is better.
 *
 * What is heard goes on the side's map as a mark with a circle of doubt around it (SubContact). The
 * circle grows while nobody hears it again, and after some hours the mark is taken off.
 *
 * Light torpedoes do the rest: armed patrols, helicopters and ships near the mark drop them by themselves.
 * Submarines with orders to attack fire at other submarines too. An armed patrol leaves its place for a mark
 * within reach. Nothing here tells the hunting side what it does not know: a flight that hears nothing says
 * nothing.
 */
import { EQUIPMENT_BY_ID, airAsw, shipAsw } from "../data";
import { BOAT_RULES, boatsState } from "./boats";
import { distanceM } from "./detmath";
import { submarineOf, type DUnit, type LatLon, type Side, type SideOf } from "./deployment";
import { missionAt, orderRetarget, retargetable, type DamageReport, type Mission, type World } from "./missions";
import { RECON_RULES, addNote, airPicture, airborne, basePosition, blur, knownDanger } from "./recon";
import { roll } from "./random";
import { HUNT_RULES } from "./seahunt";
import { clearOfEnemy, overSea, seaHeightKm } from "./seapatrol";
import { SUB_RULES, evade, setSub, snorkels, subState, submarinesOf } from "./submarines";
import { SOUND_RULES, addTorpedoes, isTorpedo, seaState, soundFactor, subContacts, torpedoOf, torpedoesArriving, underFire, withSea, type SubContact } from "./undersea";
import { beforeWar, clockText } from "./prewar";

export const ASW_RULES = {
  /** Chance to hear a submarine, as a share, by how quiet it is. */
  noise: { "very-quiet": 0.3, quiet: 0.55, noisy: 1 },
  /** That many times easier: with its snorkel up, for a while after it has fired, and while it runs away. */
  snorkel: 2.5,
  loud: 2,
  running: 1.5,
  /** And when it was heard within this many minutes, so that everybody knows where to look. */
  known: 2,
  knownMin: 60,
  /** After torpedoes the water is full of noise and bubbles: so long nobody of that side hears the submarine, minutes. */
  deafMin: 40,
  /** At most so many ships of a group search at a time, with their helicopters and long sonars: the others guard the group. */
  searching: 2,

  /** Sonobuoys: how far one flight's field hears, km, the chance per five minutes, and how closely it places the submarine, km. */
  buoyKm: 30,
  buoyFind: 0.12,
  buoyErrorKm: 2,
  /** Sonobuoys dropped every five minutes while it searches at its point. */
  buoysPerTick: 1,
  /** The radar of such an aircraft sees a snorkel this near, km, with this chance; not from high up through waves of radar clutter. */
  mastKm: 50,
  mastFind: 0.2,
  /** A long cable of microphones behind a warship. */
  towedKm: 30,
  towedFind: 0.05,
  towedErrorKm: 6,
  /** The sonar in the bow. */
  hullKm: 7,
  hullFind: 0.15,
  hullErrorKm: 1,
  /** Helicopters with a sonar on a cable: they search around their ship, and fly to a mark that is known. */
  dipKm: 40,
  dipFind: 0.02,
  dipToKm: 60,
  dipToFind: 0.12,
  dipErrorKm: 1.5,
  /** One submarine hears another. */
  subKm: 20,
  subFind: 0.06,
  /** A quiet submarine hears better, because its own noise does not get in the way: so many times as well. */
  ears: { "very-quiet": 1.5, quiet: 1, noisy: 0.4 },
  subErrorKm: 4,
  /** Missiles from a submarine that a radar sees leave the water give its place away, km. */
  launchErrorKm: 10,
  /** Ships that are hit by a torpedo know that it is within its range. */
  datumErrorKm: 12,

  /** The circle of doubt around a mark grows this fast, km/h, and the mark is dropped after so many hours. */
  growKmh: 12,
  dropH: 6,
  /** A torpedo is dropped only on a mark heard this lately, minutes, and placed this closely, km. */
  dropMin: 10,
  dropErrorKm: 5,
  /** How near each must be to attack, km. */
  aircraftKm: 25,
  helicopterKm: 50,
  tubesKm: 8,
  submarineKm: 15,
  /** Torpedoes in one attack, and the chance that each hits. One hit sinks. */
  perAircraft: 2,
  hitLight: 0.25,
  hitHeavy: 0.4,
  /** An armed patrol goes to a mark this near to its patrol point, km, heard within this many hours, and stays over it so long, hours. */
  goKm: 500,
  goFreshH: 2,
  goStayH: [3, 2, 1, 0.5] as readonly number[],
  /** Not for a mark nearer than this to where it already searches, km. */
  goApartKm: 20,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");

// ------------------------------------------------------------------ the marks on the map

/** How far the submarine can be from its mark now, km. */
export const doubtKm = (c: SubContact, t: number): number => c.errorKm + ASW_RULES.growKmh * Math.max(0, t - c.seenS) / H;

/** What a mark is called. The side cannot tell which submarine it is, or whose. */
export const subName = (c: SubContact): string => (c.sunkS !== null ? "Sunk submarine" : c.sure ? "Submarine" : "Possible submarine");

/** The mark a side has of a submarine, if it still has one. */
const markOf = (w: World, side: Side, unitId: string): SubContact | undefined => subContacts(w, side).find((c) => c.unit === unitId);

/** Puts a submarine that was heard on the side's map, or moves its mark. */
function mark(w: World, side: Side, u: DUnit, pos: LatLon, errorKm: number, by: string, t: number, sure = false): World {
  const st = seaState(w);
  const old = markOf(w, side, u.id);
  // Heard less closely at the same moment: nothing new.
  if (old && old.seenS === t && old.errorKm <= errorKm) return w;
  const id = old?.id ?? `sub:${st.nextContact}`;
  const last = old?.history.at(-1);
  const c: SubContact = {
    id, unit: u.id, lat: pos.lat, lon: pos.lon, errorKm, firstS: old?.firstS ?? t, seenS: t, by, sure: sure || !!old, goneS: null, sunkS: null,
    history: last && last.by === by ? old!.history : [...(old?.history ?? []), { s: t, by, errorKm }].slice(-8),
  };
  const world = withSea(w, { contacts: { ...st.contacts, [side]: { ...st.contacts[side], [id]: c } }, nextContact: old ? st.nextContact : st.nextContact + 1 });
  return old ? world : addNote(world, side, t, `${by}: something under water, placed to within ${Math.round(errorKm)} km. It may be a submarine.`);
}

const patchMark = (w: World, side: Side, c: SubContact, x: Partial<SubContact>): World => {
  const st = seaState(w);
  return withSea(w, { contacts: { ...st.contacts, [side]: { ...st.contacts[side], [c.id]: { ...c, ...x } } } });
};

// ------------------------------------------------------------------ what a flight has on board

/** Whether a flight searches for submarines: a patrol aircraft with sonobuoys on a search or an armed patrol. */
export const huntsSubs = (m: Mission): boolean => m.kind === "flight" && (m.task === "patrol" || m.task === "recon") && !!airAsw(m.equipment);

/** Sonobuoys a flight still has at time t. It drops them steadily while it stays over a point at sea. */
export function buoysLeft(m: Mission, t: number): number {
  const a = airAsw(m.equipment);
  if (!a || !huntsSubs(m)) return 0;
  let ticks = 0;
  for (let i = 1; i < m.waypoints.length; i++) {
    const held = Math.min(t, m.leaveS[i]!) - m.arriveS[i]!;
    if (held > 0 && overSea(m.waypoints[i]!)) ticks += Math.floor(held / RECON_RULES.tickS);
  }
  return Math.max(0, Math.round(a.buoys.value * m.count) - ticks * ASW_RULES.buoysPerTick);
}

/** Light torpedoes an armed patrol still has on board. A plain search flight carries none. */
export function torpedoesLeft(w: World, m: Mission): number {
  const a = m.task === "patrol" && huntsSubs(m) ? airAsw(m.equipment) : undefined;
  if (!a) return 0;
  let dropped = 0;
  for (const x of Object.values(w.missions)) if (x.firedBy === m.id && isTorpedo(x)) dropped += x.count;
  return Math.max(0, Math.round(a.torpedoes.value * m.count) - dropped);
}

// ------------------------------------------------------------------ the ears

/** A warship with what it has against submarines. */
interface Hunter { u: DUnit; pos: LatLon; name: string; kit: NonNullable<ReturnType<typeof shipAsw>>; sound: number }

function huntersOf(w: World, side: Side, sideOf: SideOf, t: number): Hunter[] {
  return Object.values(w.deployment.units).flatMap((u) => {
    if (u.cls !== "ship" || u.move || u.count < 1 || sideOf(u.mapId) !== side) return [];
    const kit = shipAsw(u.equipment), b = w.deployment.bases[u.base];
    // Ships in port do not listen.
    if (!kit || !b?.atSea) return [];
    const pos = basePosition(b, t);
    return [{ u, pos, name: u.name, kit, sound: soundFactor(pos) }];
  }).sort((a, b) => a.u.id.localeCompare(b.u.id));
}

/** One submarine's turn to be heard by a side: the best thing that hears it at this tick. */
function hearSub(w: World, side: Side, sub: DUnit, pos: LatLon, ships: readonly Hunter[], flights: readonly { m: Mission; at: LatLon }[], own: readonly DUnit[], t: number): World {
  const R = ASW_RULES;
  const st = subState(w, sub);
  const old = markOf(w, side, sub.id);
  if ((old?.deafS ?? 0) > t) return w;
  const known = !!old && t - old.seenS <= R.knownMin * 60;
  const up = snorkels(w, sub, t);
  const ease = R.noise[submarineOf(sub)!.noise] * (up ? R.snorkel : 1) * ((st.loudS ?? 0) > t ? R.loud : 1) * (st.phase === "evade" ? R.running : 1) * (known ? R.known : 1);
  const sound = soundFactor(pos);
  const heard: { errorKm: number; by: string; key: string }[] = [];
  const hears = (p: number, ...key: string[]) => p > 0 && roll(w.seed, "asw", ...key, sub.id, t) < Math.min(0.9, p * ease);

  for (const { m, at } of flights) {
    const km = distanceM(at, pos) / KM;
    if (km > R.mastKm) continue;
    const name = EQUIPMENT_BY_ID.get(m.equipment)!.name;
    if (km <= R.buoyKm * sound && buoysLeft(m, t) > 0 && hears(R.buoyFind, "buoy", m.id)) heard.push({ errorKm: R.buoyErrorKm, by: `Sonobuoys of ${name} (${m.id})`, key: m.id });
    else if (up && (seaHeightKm(m, t) ?? 0) > 0 && roll(w.seed, "mast", m.id, sub.id, t) < R.mastFind) heard.push({ errorKm: 1, by: `Radar of ${name} (${m.id}) saw a snorkel`, key: m.id });
  }
  const searching = new Map<string, number>();
  for (const s of ships) {
    const km = distanceM(s.pos, pos) / KM;
    if (km > R.dipToKm) continue;
    const n = searching.get(s.u.base) ?? 0;
    searching.set(s.u.base, n + 1);
    const reach = Math.min(sound, s.sound);
    if (s.kit.sonar.kind !== "none" && km <= R.hullKm && hears(R.hullFind, "hull", s.u.id)) { heard.push({ errorKm: R.hullErrorKm, by: `Sonar of ${s.name}`, key: s.u.id }); continue; }
    if (n >= R.searching) continue;
    if (s.kit.sonar.kind === "towed" && km <= R.towedKm * reach && hears(R.towedFind, "towed", s.u.id)) { heard.push({ errorKm: R.towedErrorKm, by: `Towed sonar of ${s.name}`, key: s.u.id }); continue; }
    if (!s.kit.helicopters || (boatsState(w).helicoptersS[s.u.id] ?? 0) > t) continue;
    // Helicopters fly to a mark that is known; without one they search around their ship.
    const p = known && km <= R.dipToKm ? R.dipToFind : km <= R.dipKm ? R.dipFind : 0;
    if (hears(p * (sound < 1 ? 0.7 : 1), "dip", s.u.id)) heard.push({ errorKm: R.dipErrorKm, by: `${s.kit.helicopters.name} from ${s.name}`, key: s.u.id });
  }
  for (const u of own) {
    const b = w.deployment.bases[u.base];
    if (!b?.atSea) continue;
    if (distanceM(basePosition(b, t), pos) / KM <= R.subKm * sound && hears(R.subFind * R.ears[submarineOf(u)!.noise], "sub", u.id)) heard.push({ errorKm: R.subErrorKm, by: `${u.name} (sonar)`, key: u.id });
  }
  const best = heard.sort((a, b) => a.errorKm - b.errorKm || a.key.localeCompare(b.key))[0];
  return best ? mark(w, side, sub, blur(w.seed, pos, best.errorKm, "asw", best.key, sub.id, t), best.errorKm, best.by, t) : w;
}

// ------------------------------------------------------------------ the attack

/** Drops torpedoes on a mark: from an armed patrol, a helicopter, a ship's tubes or a submarine, whichever is there. */
function attack(w: World, side: Side, c: SubContact, ships: readonly Hunter[], flights: readonly { m: Mission; at: LatLon }[], own: readonly DUnit[], t: number): World {
  const R = ASW_RULES;
  const at = { lat: c.lat, lon: c.lon };
  const drop = (x: { unit: DUnit; flight?: Mission; torpedo: string; count: number; from: LatLon; km: number; who: string }): World => {
    const torpedo = torpedoOf(x.torpedo)!;
    const what = `${x.count} × ${torpedo.name}`;
    const world = addTorpedoes(w, {
      side, unit: x.unit, ...(x.flight ? { flight: x.flight } : {}), torpedo: torpedo.id, count: x.count, from: x.from, at,
      // Aircraft drop theirs near the mark; a submarine's has to run all the way.
      distM: torpedo.size === "heavy" ? x.km * KM : Math.min(x.km, 4) * KM,
      targetId: c.id, targetName: "a submarine",
      name: `${x.who}: ${what} at a submarine`,
      why: `${c.by} placed a submarine to within ${Math.round(c.errorKm)} km. ${x.who} dropped ${what} there: they swim in circles, listen, and follow what they hear.`,
    }, t);
    return addNote(patchMark(world, side, c, { sure: true, deafS: t + R.deafMin * 60 }), side, t, `${x.who} attacked a submarine with ${what}.`);
  };
  for (const { m, at: from } of flights) {
    const km = distanceM(from, at) / KM, left = km <= R.aircraftKm ? torpedoesLeft(w, m) : 0, u = w.deployment.units[m.unit];
    if (left < 1 || !u) continue;
    return drop({ unit: u, flight: m, torpedo: airAsw(m.equipment)!.torpedo, count: Math.min(left, R.perAircraft), from, km, who: `${EQUIPMENT_BY_ID.get(m.equipment)!.name} (${m.id})` });
  }
  const near = ships.map((s) => ({ s, km: distanceM(s.pos, at) / KM })).sort((x, y) => x.km - y.km || x.s.u.id.localeCompare(y.s.u.id));
  for (const { s, km } of near) {
    if (!s.kit.helicopters || !s.kit.torpedo || km > R.helicopterKm || (boatsState(w).helicoptersS[s.u.id] ?? 0) > t) continue;
    // It has to fly there first.
    if (km > BOAT_RULES.helicopterKmh * (t - c.firstS + RECON_RULES.tickS) / H) continue;
    const world = drop({ unit: s.u, torpedo: s.kit.torpedo, count: 1, from: s.pos, km, who: `${s.kit.helicopters.name} from ${s.name}` });
    const b = boatsState(world);
    return { ...world, boats: { ...b, helicoptersS: { ...b.helicoptersS, [s.u.id]: t + Math.round((BOAT_RULES.helicopterCycleH + km / BOAT_RULES.helicopterKmh) * H) } } };
  }
  for (const { s, km } of near) if (s.kit.tubes && s.kit.torpedo && km <= R.tubesKm) return drop({ unit: s.u, torpedo: s.kit.torpedo, count: 1, from: s.pos, km, who: s.name });
  for (const u of own) {
    const b = w.deployment.bases[u.base], st = subState(w, u);
    if (!b?.atSea || st.mode !== "attack" || st.phase === "home" || st.torpedoes < 1) continue;
    const from = basePosition(b, t), km = distanceM(from, at) / KM;
    if (km > R.submarineKm) continue;
    const world = drop({ unit: u, torpedo: submarineOf(u)!.torpedo, count: 1, from, km, who: u.name });
    return setSub(world, u, { torpedoes: st.torpedoes - 1, loudS: t + SUB_RULES.loudMin * 60 }, "Fired a torpedo at another submarine.", t);
  }
  return w;
}

/** A torpedo reaches the place of a mark: it finds the submarine, or it does not. */
function strikeSub(w: World, m: Mission): World {
  const aim = m.aim!, at = m.arriveS[1]!, enemy = other(m.side);
  const c = seaState(w).contacts[m.side][aim.targetId];
  const torpedo = torpedoOf(m.equipment)!;
  const u = c && w.deployment.units[c.unit];
  const b = u && w.deployment.bases[u.base];
  const report: DamageReport = { target: aim.name, targetId: aim.targetId, baseId: null, arrived: aim.weapons, hits: 0, parts: [], destroyed: [], damaged: [], stores: [], shareBefore: null, shareAfter: null, missed: "" };
  const done = (world: World, result: string) => addNote({ ...world, missions: { ...world.missions, [m.id]: { ...world.missions[m.id]!, result, report } } }, m.side, at, result);
  const what = `${aim.weapons} × ${torpedo.name} at a submarine`;
  if (!c || !u || u.count < 1 || !b?.atSea || c.sunkS !== null || distanceM(basePosition(b, at), aim.pos) > SOUND_RULES.seekKm * KM) {
    report.missed = "nothing was there any more";
    return done(w, `${what}: missed, nothing was there any more.`);
  }
  const p = torpedo.size === "light" ? ASW_RULES.hitLight : ASW_RULES.hitHeavy;
  for (let i = 0; i < aim.weapons; i++) if (roll(w.seed, "torpedo", m.id, i) < p) report.hits++;
  const chance = `${Math.round(p * 100)}% per torpedo`;
  if (report.hits < 1) {
    report.missed = "the submarine got away";
    const world = evade(w, u, aim.pos, at, "Attacked with torpedoes, not hit. Gets away.");
    return addNote(done(world, `${what}: missed, the submarine got away. (${chance}.)`), enemy, at, `${u.name} was attacked with torpedoes and got away.`);
  }
  const name = EQUIPMENT_BY_ID.get(u.equipment)!.name;
  report.destroyed = [{ unit: u.id, country: u.country, equipment: u.equipment, count: 1, what: "ship" }];
  let world: World = { ...w, deployment: { ...w.deployment, units: { ...w.deployment.units, [u.id]: { ...u, count: 0 } } } };
  world = patchMark(world, m.side, c, { sunkS: at, sure: true });
  return addNote(done(world, `${what}: hit. A ${name} was sunk. (${chance}.)`), enemy, at, `${u.name} was sunk by a ${torpedo.name}.`);
}

// ------------------------------------------------------------------ the clock

/** Everything that hunts submarines at one tick. */
export function aswTick(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  for (const m of torpedoesArriving(w, t)) if (m.aim!.targetId.startsWith("sub:")) world = strikeSub(world, m);
  const subs = submarinesOf(world.deployment);
  if (!subs.length) return world;
  for (const side of ["A", "B"] as const) {
    const theirs = subs.filter((u) => !u.move && sideOf(u.mapId) === other(side) && world.deployment.bases[u.base]?.atSea);
    if (theirs.length) world = hunt(world, side, theirs, subs.filter((u) => sideOf(u.mapId) === side && !u.move), t, sideOf);
    // Marks that nobody has heard for too long.
    for (const c of subContacts(world, side)) if (t - c.seenS > ASW_RULES.dropH * H) world = patchMark(world, side, c, { goneS: t });
    world = divert(world, side, sideOf, t);
  }
  return world;
}

function hunt(w: World, side: Side, theirs: readonly DUnit[], own: readonly DUnit[], t: number, sideOf: SideOf): World {
  let world = w;
  const posOf = new Map(theirs.map((u) => [u.id, basePosition(w.deployment.bases[u.base]!, t)]));
  const flights = Object.values(w.missions).filter((m) => m.side === side && huntsSubs(m) && airborne(m, t)).map((m) => ({ m, at: missionAt(m, t).position })).sort((a, b) => a.m.id.localeCompare(b.m.id));
  const near = (p: LatLon) => [...posOf.values()].some((q) => distanceM(p, q) <= ASW_RULES.dipToKm * KM);
  const ships = huntersOf(w, side, sideOf, t).filter((s) => near(s.pos));
  const ears = own.filter((u) => { const b = w.deployment.bases[u.base]; return !!b?.atSea && near(basePosition(b, t)); });
  // 1. Missiles that leave the water in sight of a radar, and torpedoes that hit a ship, give a submarine away.
  const fresh = Object.values(w.missions).filter((m) => m.kind === "missile" && m.side === other(side) && !m.parent && !m.firedBy && posOf.has(m.unit) && m.arriveS[1]! > t - RECON_RULES.tickS);
  if (fresh.length) {
    const seen = new Set(airPicture(w, side, sideOf, t).map((x) => x.id));
    for (const m of fresh) {
      const u = theirs.find((x) => x.id === m.unit)!;
      const from = m.waypoints[0]!;
      if (seen.has(m.id) && t - m.leaveS[0]! <= RECON_RULES.launchSeenMin * 60 && !markOf(world, side, u.id)) {
        world = mark(world, side, u, blur(w.seed, from, ASW_RULES.launchErrorKm, "sub-launch", m.id), ASW_RULES.launchErrorKm, `Radar followed ${EQUIPMENT_BY_ID.get(m.equipment)!.name} back to the sea`, t, true);
      } else if (isTorpedo(m) && m.result !== null && m.arriveS[1]! <= t && (markOf(world, side, u.id)?.seenS ?? 0) < m.leaveS[0]!) {
        world = mark(world, side, u, blur(w.seed, from, ASW_RULES.datumErrorKm, "sub-fired", m.id), ASW_RULES.datumErrorKm, "A torpedo attack", t, true);
      }
    }
  }
  // 2. Everybody listens.
  for (const u of theirs) if (world.deployment.units[u.id]!.count > 0) world = hearSub(world, side, u, posOf.get(u.id)!, ships, flights, ears, t);
  // 3. Torpedoes on what was heard just now.
  if (beforeWar(w)) return world;
  for (const c of subContacts(world, side)) {
    if (t - c.seenS <= ASW_RULES.dropMin * 60 && (c.deafS ?? 0) <= t && c.errorKm <= ASW_RULES.dropErrorKm && !underFire(world, side, c.id, t, RECON_RULES.tickS)) world = attack(world, side, c, ships, flights, ears, t);
  }
  return world;
}

/** Armed patrols near a mark go there and search. */
function divert(w: World, side: Side, sideOf: SideOf, t: number): World {
  const marks = subContacts(w, side).filter((c) => t - c.seenS <= ASW_RULES.goFreshH * H);
  if (!marks.length || t % (HUNT_RULES.everyMin * 60) !== 0) return w;
  let world = w;
  const now = () => ({ ...world, timeS: t });
  const flights = Object.values(w.missions).filter((m) => m.side === side && m.task === "patrol" && huntsSubs(m) && airborne(m, t)).sort((a, b) => a.id.localeCompare(b.id));
  const taken = new Set<string>();
  for (const m of flights) {
    const s = missionAt(m, t), heading = m.waypoints[m.targetIndex]!;
    if (s.status === "returning" || torpedoesLeft(world, m) < 1 || buoysLeft(m, t) < 1) continue;
    const there = marks.find((c) => distanceM(heading, c) <= ASW_RULES.goApartKm * KM);
    if (there) { taken.add(there.id); continue; }
    const c = marks.filter((x) => !taken.has(x.id) && distanceM(heading, x) <= ASW_RULES.goKm * KM).sort((a, b) => distanceM(s.position, a) - distanceM(s.position, b) || a.id.localeCompare(b.id))[0];
    if (!c || !retargetable(now(), m.id).ok || !overSea(c) || !clearOfEnemy(world, side, s.position, c, sideOf, HUNT_RULES.keepOffKm)) continue;
    for (const loiterH of ASW_RULES.goStayH) {
      const r = orderRetarget(now(), { mission: m.id, target: { lat: c.lat, lon: c.lon }, loiterH });
      if (!r.ok) continue;
      if (knownDanger(world, side, r.value.missions[m.id]!, t).risk > HUNT_RULES.maxRisk) break;
      taken.add(c.id);
      world = addNote({ ...r.value, timeS: world.timeS }, side, t, `${EQUIPMENT_BY_ID.get(m.equipment)!.name} (${m.id}) goes to look for the submarine, ${Math.round(distanceM(s.position, c) / KM)} km away.`);
      break;
    }
  }
  return world;
}

/** Where a side last heard something under water, in words. */
export const heardText = (w: World, c: SubContact, t: number): string => `${c.by}, at ${clockText(c.seenS, w)}. It is within ${Math.round(doubtKm(c, t))} km of the mark.`;
