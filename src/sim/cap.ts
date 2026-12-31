/**
 * Combat air patrols (CAP). Jay asked for them on 31 Dec 2026: "When a target is attacked, the nearest
 * fighter jets currently on patrol should automatically engage the attacking aircraft."
 *
 * 1. Who is on patrol. Every fighter flight sent out as a patrol (task "patrol") that is not part of a strike.
 *    A side can also order a standing patrol over a base, a group of ships or a point: two or four fighters stay
 *    there, and the next ones arrive before the last ones leave.
 * 2. Who they go for. Aircraft of an enemy attack (bombers, the aircraft that release missiles, radar hunters,
 *    jammers, decoy carriers and escorts) that the side's radars see, or the patrol's own radar. The patrol that
 *    can meet them soonest turns towards them by itself; the next one follows when the raid is large. It does not
 *    go farther than chaseKm from its place, nor into air defence the side knows of. Reconnaissance aircraft,
 *    tankers and transports are left alone.
 * 3. The fight (fight()). Each fighter fires two missiles. Escorts each tie up one fighter of the patrol, and
 *    fire back. The rest of the patrol fires at the aircraft that carry the weapons. An aircraft that is shot
 *    down before it drops its bombs or releases its missiles takes them down with it. The rest fly on.
 * 4. After it. With missiles and fuel left the patrol goes back to its place and can fight again; else it flies
 *    home, and a standing patrol sends the next fighters.
 * 5. Drones and cruise missiles. Fighters already in the air also fire at these when they arrive near them
 *    (defence.ts), without the minutes that fighters on the ground need to take off. They use the same missiles.
 *
 * 6. A whole squadron (sendSquadron()). Jay asked on 31 Dec 2026 to send a squadron to a region of the map as a
 *    patrol. Its aircraft fly in flights of four, spread over the region, and every flight follows rules 2 to 5.
 *    All together: they are there at the same time, fly home when fuel runs low, rest, and come again.
 *    In turns: one flight at a time is there, day and night.
 *
 * 7. Its missiles and its targets. Jay asked on 31 Dec 2026 to choose the weapon of a patrol, and what it goes for.
 *    Each fighter type has a short list of air-to-air missiles (data/equipment/air-to-air.ts): how many it carries,
 *    how far they fly and what kind of seeker they have. The first of the list is its usual one. A patrol fires
 *    within a share of the longest published range (rangeShare), and a heat-seeking missile does not care how
 *    small the target is on radar. A type without a list keeps the average missiles below. A patrol can also be
 *    told to leave aircraft, drones or cruise missiles alone (engage).
 *
 * Both sides follow the same rules; which computer-run countries keep patrols up is in their playbook. Before
 * the war begins patrols fly but do not fire. The chance per missile is a game value, the same for every country.
 */
import { AIR_MISSILE_BY_ID, EQUIPMENT_BY_ID, airLoadsFor, type AirSeeker, type Playbook } from "../data";
import { dcos, distanceM, dsin, intermediate } from "./detmath";
import { basePosition, RECON_RULES, addNote, airPicture, airborne, knownDanger } from "./recon";
import type { DUnit, LatLon, Outcome, Side, SideOf } from "./deployment";
import { busyCount, fuelRangeKm, launch, missionAt, planFlight, planHome, planRetarget, retargetable, MISSION_RULES, type Mission, type Plan, type World } from "./missions";
import { canScramble } from "./defence";
import { jammerOver } from "./ew";
import { linkOf } from "./network";
import { mindOf, remember } from "./opponent";
import { roll } from "./random";
import { beforeWar, clockText } from "./prewar";

export const CAP_RULES = {
  /** Air-to-air missiles each fighter on patrol carries when its type has no list of them, and how many a fighter fires in one fight. */
  missiles: 4,
  perFight: 2,
  /** Chance per missile against an aircraft that radar sees well, for a type without a list; multiplied by the target's radar signature (RECON_RULES.signatureFactor). */
  chance: 0.4,
  /** The same for a fighter whose radar and radio are jammed by a jamming aircraft of the enemy. */
  jammed: 0.5,
  /** How far its missiles reach, km, for a type without a list; and the share of it at which the patrol fires. */
  reachKm: 60,
  fireShare: 0.8,
  /** A missile of the lists reaches this share of its longest published range: from farther off, a target that turns away outruns it. */
  rangeShare: 0.6,
  /** How far a fighter's own radar sees aircraft, km. */
  radarKm: 120,
  /** Stealth aircraft are seen at this share of the distance. */
  stealthSeen: 0.1,
  /** A patrol meets attackers up to this far from its place, km, and looks this far ahead, minutes. */
  chaseKm: 300,
  aheadMin: 45,
  /** Aircraft of the same attack within this distance of each other fight as one group, km. */
  raidKm: 100,
  /** A second patrol joins when the raid has more than this many aircraft for each fighter sent. */
  perFighter: 2,
  /** Highest chance of being shot down by known air defence that it accepts on the way. */
  maxRisk: 0.3,
  /** Drones and cruise missiles: a patrol goes for those arriving this near, km. */
  missilesKm: 200,

  /** Standing patrols: how many fighters stay up, the hours a flight stays (longest that fuel allows), and the shortest worth flying. */
  sizes: [2, 4] as readonly number[],
  stayH: [4, 3, 2.5, 2, 1.5, 1] as readonly number[],
  tankerStayH: 3,
  /** They are looked after this often, and the next fighters arrive this long before the last leave, minutes. */
  everyMin: 15,
  overlapMin: 10,
  /** Fighters come from bases within this distance, km. */
  fromKm: 900,
  /** Pure fighters are preferred to strike aircraft, and stealth aircraft are kept for strikes. */
  fighterFirst: 1.5,
  keepStealth: 0.5,
  /** When a missile was chosen for a standing patrol, fighters that do not carry it count this much less. */
  otherMissile: 0.5,
  /** Most standing patrols a player's side can have. */
  maxAreas: 6,
  /** So many fighters of a standing patrol shot down by air defence within these hours, and it pauses for some hours. */
  losses: 2,
  lossH: 12,
  pauseH: 6,
  /** Fights kept in the list. */
  keepFights: 60,

  /** A squadron sent to a region: most aircraft, how many fly together, and the fewest worth sending. */
  squadron: 24,
  flight: 4,
  fewest: 2,
  /** How large the region can be, km from its middle to its edge, and how far out the flights stay, as a share of that. */
  regionKm: [100, 200, 300] as readonly number[],
  spread: 0.55,
  /** The most of its own fuel it uses while it stays there when a tanker waits on the way, as a share. */
  tankerShare: 0.6,
  /** With this many flights or more, one of them stays in the middle. */
  middleFrom: 5,

  /** The computer: how often a country thinks again about where its patrols are, hours; not nearer to each other than this, km. */
  thinkH: 6,
  apartKm: 250,
  /** A base struck within the last day is wanted this many times more; enemy air bases farther than this do not matter, km. */
  struckValue: 3,
  threatKm: 1800,
  /** A base it already has a patrol over is kept unless another needs it this many times more; and the bases it tries each time. */
  stays: 1.5,
  tries: 6,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const pct = (x: number) => `${Math.round(x * 100)}%`;
const eqOf = (id: string) => EQUIPMENT_BY_ID.get(id);
const eqName = (id: string) => eqOf(id)?.name ?? id;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------------ its missiles, and what it goes for

/** What a patrol goes for by itself: aircraft of an attack, attack drones, cruise missiles. */
export type CapTarget = "aircraft" | "drone" | "cruise";
export const CAP_TARGETS: readonly CapTarget[] = ["aircraft", "drone", "cruise"];

/** The air-to-air missiles of one fighter: which, how many, how far it fires them and how often one hits. */
export interface AirGear {
  /** Id of the missile (data/equipment/air-to-air.ts), or null for the average missiles of the game. */
  id: string | null;
  name: string;
  /** Missiles on each fighter. */
  per: number;
  /** How far the patrol fires them, km. */
  reachKm: number;
  chance: number;
  seeker: AirSeeker;
  /** Its longest published range, km; null for the average missiles. */
  rangeKm: number | null;
}

/** The missiles a fighter type flies with: the one asked for when it carries it, else its usual one, else the average ones. */
export function gearFor(equipment: string, weapon?: string | null): AirGear {
  const loads = airLoadsFor(equipment);
  const l = loads.find((x) => x.weapon === weapon) ?? loads[0];
  const a = l ? AIR_MISSILE_BY_ID.get(l.weapon) : undefined;
  if (!l || !a) return { id: null, name: "air-to-air missile", per: CAP_RULES.missiles, reachKm: CAP_RULES.reachKm, chance: CAP_RULES.chance, seeker: "radar", rangeKm: null };
  return { id: a.id, name: a.name, per: l.perAircraft.value, reachKm: Math.round(a.rangeKm.value * CAP_RULES.rangeShare), chance: a.chance.value, seeker: a.seeker, rangeKm: a.rangeKm.value };
}

/** The missiles a fighter type can be given, its usual one first. Empty for a type without a list. */
export const gearChoices = (equipment: string): AirGear[] => airLoadsFor(equipment).map((l) => gearFor(equipment, l.weapon));

/** The missiles a flight carries. */
export const gearOf = (m: Mission): AirGear => gearFor(m.equipment, m.airWeapon);

/** Whether a patrol goes for this kind of target by itself. */
export const engages = (m: Mission, what: CapTarget): boolean => !m.engage || m.engage.includes(what);

/** The kinds of target as they are stored: in the order of CAP_TARGETS, and left out when it is all of them. */
export function engageList(xs: readonly CapTarget[] | undefined): CapTarget[] | undefined {
  if (!xs) return undefined;
  const out = CAP_TARGETS.filter((x) => xs.includes(x));
  return out.length === CAP_TARGETS.length ? undefined : out;
}

/** "aircraft and drones", for the texts. */
export function engageText(xs: readonly CapTarget[] | undefined): string {
  const names: Record<CapTarget, string> = { aircraft: "aircraft", drone: "drones", cruise: "cruise missiles" };
  const list = (xs ?? CAP_TARGETS).map((x) => names[x]);
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)!}` : list[0] ?? "nothing";
}

// ------------------------------------------------------------------ what is stored

/** What a patrol flight remembers: its place, until when it stays, and the attackers it is meeting now. */
export interface CapDuty {
  /** The standing patrol it flies for. */
  area?: string;
  at: LatLon;
  untilS: number;
  chase?: CapChase;
}

export interface CapChase {
  /** The enemy flight it meets, the attack that flight belongs to, and when and where they meet. */
  target: string;
  raid: string;
  atS: number;
  pos: LatLon;
}

/** A standing patrol. */
export interface CapArea {
  id: string;
  side: Side;
  /** The base or group of ships it stays over (it moves along with ships), or null for a point. */
  base: string | null;
  at: LatLon;
  name: string;
  fighters: number;
  sinceS: number;
  /** The computer-run country that keeps it up; left out for a player's. */
  by?: string;
  /** Why no fighters can go now, in plain words; null when all is well. */
  problem: string | null;
  /** One squadron spread over a region, instead of any fighters over one place. */
  squadron?: SquadronDuty;
  /** The air-to-air missile its fighters take, by its id. Fighters that do not carry it take their usual one. Left out: the usual one. */
  weapon?: string;
  /** What its fighters go for by themselves. Left out: everything. */
  engage?: readonly CapTarget[];
}

/** A squadron on patrol: the unit it comes from, km from the middle of its region to the edge, and whether its flights take turns. */
export interface SquadronDuty {
  unit: string;
  radiusKm: number;
  turns?: boolean;
}

/** One fight between a patrol and attackers. The truth, told from the patrol's side. */
export interface AirFight {
  id: string;
  s: number;
  /** The side whose patrol it was. */
  side: Side;
  cap: string;
  /** What flew the patrol, and what it met first. */
  equipment: string;
  raid: string;
  pos: LatLon;
  from: LatLon;
  /** Missiles fired by the patrol; and by the escorts. */
  fired: number;
  back: number;
  /** Attackers shot down, by flight; and fighters of the patrol lost. */
  downed: { mission: string; equipment: string; count: number }[];
  met: { mission: string; equipment: string; count: number }[];
  lost: number;
  summary: string;
  lines: string[];
  /** The missile the patrol fired, by name, when its type has a list of them. */
  weapon?: string;
}

export interface CapState {
  areas: Readonly<Record<string, CapArea>>;
  fights: readonly AirFight[];
}

const NONE: CapState = { areas: {}, fights: [] };
export const capOf = (w: World): CapState => w.cap ?? NONE;

export function capAreas(w: World, side: Side): CapArea[] {
  return Object.values(capOf(w).areas).filter((a) => a.side === side).sort((a, b) => a.sinceS - b.sinceS || a.id.localeCompare(b.id));
}

/** Where a standing patrol is now: over its base or ships, or at its point. */
export function areaAt(w: World, a: CapArea, t = w.timeS): LatLon {
  const b = a.base ? w.deployment.bases[a.base] : undefined;
  return b ? basePosition(b, t) : a.at;
}

// ------------------------------------------------------------------ who is on patrol, and who attacks

/** A flight of fighters sent out to patrol: not an escort of a strike, not a search of the sea. */
export const isCap = (m: Mission): boolean =>
  m.kind === "flight" && m.task === "patrol" && !m.op && !m.oneWay && canScramble(eqOf(m.equipment));

/** The key under which a flight's air-to-air missiles are counted in World.defence. */
export const capKey = (m: Mission): string => `fighter:${m.unit}@${m.id}`;

/** Air-to-air missiles a fighter flight still has. */
export function capLeft(w: World, m: Mission): number {
  return Math.max(0, m.count * gearOf(m).per - (w.defence[capKey(m)]?.used ?? 0));
}

const useMissiles = (w: World, m: Mission, n: number, s: number): World =>
  n < 1 ? w : { ...w, defence: { ...w.defence, [capKey(m)]: { used: (w.defence[capKey(m)]?.used ?? 0) + n, sinceS: w.defence[capKey(m)]?.sinceS ?? s } } };

/** Patrols of a side in the air at a time that are not on their way home, and where they are. */
export function patrolsUp(w: World, side: Side, t: number): { m: Mission; pos: LatLon }[] {
  const out: { m: Mission; pos: LatLon }[] = [];
  for (const m of Object.values(w.missions)) {
    // One that was sent to attack a target on the ground does that first (armed.ts).
    if (m.side !== side || !isCap(m) || m.cancelled || m.attack || !airborne(m, t)) continue;
    const s = missionAt(m, t);
    if (s.status !== "returning") out.push({ m, pos: s.position });
  }
  return out;
}

/** A flight that takes part in an attack. */
const attacks = (m: Mission): boolean => m.kind === "flight" && !!m.op && !!m.role && !m.cancelled && !m.oneWay;

/** The attack a flight belongs to: the package and, in it, the target. */
const raidOf = (m: Mission): string => `${m.op}|${m.opTarget ?? m.aim?.targetId ?? ""}`;

/** Whether it still has its bombs or missiles on board at a time. */
const loaded = (m: Mission, t: number): boolean => !!m.aim && m.aim.weapons > 0 && t < m.arriveS[m.targetIndex]!;

/** Enemy aircraft on an attack, in the air now, that the side's radars see. Stealth aircraft are seen only close by. */
function attackersSeen(w: World, side: Side, sideOf: SideOf, t: number, theirs: readonly Mission[]): Set<string> {
  if (!theirs.length) return new Set();
  return new Set(airPicture(w, side, sideOf, t, CAP_RULES.stealthSeen).map((x) => x.id));
}

/** The base of a side nearest to a place, for the texts: "40 km from Al Udeid Air Base". */
function near(w: World, side: Side, p: LatLon, sideOf: SideOf): string {
  let best: { name: string; km: number } | null = null;
  for (const b of Object.values(w.deployment.bases)) {
    if (b.atSea || sideOf(w.deployment.countries[b.country]?.mapId ?? "") !== side) continue;
    const km = distanceM(b, p) / KM;
    if (!best || km < best.km) best = { name: b.name.replace(/ \(.*\)$/, ""), km };
  }
  return !best ? "over the sea" : best.km < 15 ? `over ${best.name}` : `${Math.round(best.km)} km from ${best.name}`;
}

// ------------------------------------------------------------------ meeting the attackers

interface Meeting { cap: Mission; pos: LatLon; target: Mission; atS: number; where: LatLon }

/** When and where a patrol can first have this flight within reach of its missiles, or null. */
function meeting(cap: Mission, pos: LatLon, home: LatLon, a: Mission, t: number): Meeting | null {
  const e = eqOf(cap.equipment);
  if (e?.kind !== "aircraft") return null;
  const speed = e.cruiseSpeedKmh.value / 3.6, reachKm = gearOf(cap).reachKm, reach = reachKm * KM;
  // Too far to be met in time at any speed.
  if (distanceM(home, missionAt(a, t).position) > (CAP_RULES.chaseKm + reachKm) * KM + CAP_RULES.aheadMin * 60 * 600) return null;
  for (let s = t; s <= t + CAP_RULES.aheadMin * 60; s += 60) {
    if (!airborne(a, s)) return null;
    const at = missionAt(a, s).position;
    const d = distanceM(pos, at);
    if (d - reach > speed * (s - t)) continue;
    if (distanceM(home, at) > (CAP_RULES.chaseKm + reachKm) * KM) return null;
    return { cap, pos, target: a, atS: s, where: at };
  }
  return null;
}

/** The place a patrol stays over, and until when. */
export const homeOf = (m: Mission): LatLon => m.cap?.at ?? m.waypoints[m.targetIndex]!;
export const untilOf = (m: Mission): number => m.cap?.untilS ?? m.leaveS[m.targetIndex]!;

/** Turns a patrol towards the attackers it is to meet. Null when its fuel or known air defence does not allow it. */
function send(w: World, x: Meeting, t: number): World | null {
  const now = { ...w, timeS: t };
  const d = distanceM(x.pos, x.where);
  const go = Math.max(0, d - gearOf(x.cap).reachKm * CAP_RULES.fireShare * KM);
  const chase: CapChase = { target: x.target.id, raid: raidOf(x.target), atS: x.atS, pos: x.where };
  const duty: CapDuty = { ...(x.cap.cap?.area ? { area: x.cap.cap.area } : {}), at: homeOf(x.cap), untilS: untilOf(x.cap), chase };
  // Near enough to fire from where it is.
  if (x.atS <= t) return { ...w, missions: { ...w.missions, [x.cap.id]: { ...x.cap, cap: duty } } };
  const r = planRetarget(now, { mission: x.cap.id, target: d > 0 ? intermediate(x.pos, x.where, go / d) : x.where, loiterH: 0.25 });
  if (!r.ok) return null;
  const m = r.value.missions[0]!;
  // A detour to its tanker first would make it too late.
  if (m.arriveS[m.targetIndex]! > x.atS + RECON_RULES.tickS || knownDanger(w, x.cap.side, m, t).risk > CAP_RULES.maxRisk) return null;
  const missions = { ...w.missions };
  for (const y of r.value.missions) missions[y.id] = y;
  missions[m.id] = { ...m, cap: duty };
  return { ...w, missions };
}

/** Sends the nearest patrols towards every attack the side sees. */
function engage(w: World, side: Side, sideOf: SideOf, t: number): World {
  const theirs = Object.values(w.missions).filter((m) => m.side === other(side) && attacks(m) && airborne(m, t));
  if (!theirs.length) return w;
  const all = patrolsUp(w, side, t);
  let free = all.filter((c) => !c.m.cap?.chase && capLeft(w, c.m) > 0 && engages(c.m, "aircraft"));
  if (!free.length) return w;
  const seen = attackersSeen(w, side, sideOf, t, theirs);
  const links = new Map<string, boolean>();
  const guided = (c: string) => { let l = links.get(c); if (l === undefined) { l = !linkOf(w, c, t).alone; links.set(c, l); } return l; };
  const sees = (c: { m: Mission; pos: LatLon }, a: Mission): boolean => {
    if (seen.has(a.id) && guided(c.m.country)) return true;
    const stealthy = eqOf(a.equipment)?.kind === "aircraft" && (eqOf(a.equipment) as { signature: string }).signature === "stealth";
    return distanceM(c.pos, missionAt(a, t).position) <= CAP_RULES.radarKm * (stealthy ? CAP_RULES.stealthSeen : 1) * KM;
  };
  const raids = new Map<string, Mission[]>();
  for (const a of theirs) raids.set(raidOf(a), [...(raids.get(raidOf(a)) ?? []), a]);
  // Those that still carry their weapons first, then those that arrive soonest.
  const due = (xs: Mission[]) => Math.min(...xs.map((m) => m.arriveS[m.targetIndex]!));
  const order = [...raids].sort((a, b) => Number(b[1].some((m) => loaded(m, t))) - Number(a[1].some((m) => loaded(m, t))) || due(a[1]) - due(b[1]) || a[0].localeCompare(b[0]));
  let world = w;
  for (const [raid, flights] of order) {
    const planes = flights.reduce((n, m) => n + m.count, 0);
    let sent = all.filter((c) => world.missions[c.m.id]!.cap?.chase?.raid === raid).reduce((n, c) => n + c.m.count, 0);
    const refused = new Set<string>();
    while (free.length && sent * CAP_RULES.perFighter < planes) {
      let best: Meeting | null = null;
      for (const c of free) {
        if (refused.has(c.m.id)) continue;
        for (const a of flights) {
          if (!sees(c, a)) continue;
          const x = meeting(c.m, c.pos, homeOf(c.m), a, t);
          if (x && (!best || x.atS < best.atS || (x.atS === best.atS && distanceM(x.pos, x.where) < distanceM(best.pos, best.where)))) best = x;
        }
      }
      if (!best) break;
      const next = send(world, best, t);
      if (!next) { refused.add(best.cap.id); continue; }
      world = next;
      const id = best.cap.id;
      sent += best.cap.count;
      free = free.filter((c) => c.m.id !== id);
      if (best.atS > t) {
        world = addNote(world, side, t, `${best.cap.count} × ${eqName(best.cap.equipment)} on patrol (${id}), the nearest, turn to meet ${plural(planes, "attacking aircraft", "attacking aircraft")} ${near(w, side, best.where, sideOf)}, at ${clockText(best.atS, w)}.`);
      }
    }
  }
  return world;
}

// ------------------------------------------------------------------ the fight

/** Takes aircraft that were shot down out of a flight: with their weapons, and with the missiles they had not released yet. */
function lose(w: World, id: string, whys: readonly string[], s: number): World {
  const m = w.missions[id]!;
  const n = Math.min(whys.length, m.count);
  if (n < 1) return w;
  const units = { ...w.deployment.units };
  const u = units[m.unit];
  if (u) units[u.id] = { ...u, count: Math.max(0, u.count - n) };
  const missions = { ...w.missions };
  const left = m.count - n;
  if (left < 1) {
    const { film: _film, ...rest } = m;
    missions[id] = { ...rest, lost: { s, pos: missionAt(m, s).position, why: whys.at(-1)! }, freeS: s };
  } else {
    const keep = (k: number) => Math.round((k * left) / m.count);
    missions[id] = {
      ...m, count: left, busyUnits: Math.max(0, m.busyUnits - n), aim: m.aim ? { ...m.aim, weapons: keep(m.aim.weapons) } : null,
      downed: [...(m.downed ?? []), ...whys.slice(0, n).map((why) => ({ s, why }))],
    };
    // Stand-off missiles that were still on board.
    for (const x of Object.values(w.missions)) {
      if (x.parent !== id || !x.aim || x.leaveS[0]! <= s) continue;
      missions[x.id] = { ...x, count: Math.max(1, keep(x.count)), aim: { ...x.aim, weapons: keep(x.aim.weapons) } };
    }
  }
  return { ...w, missions, deployment: { ...w.deployment, units } };
}

const PRIORITY: Record<string, number> = { strike: 0, standoff: 0, sead: 1, hunt: 1, jam: 2, decoy: 3, escort: 4 };

/** One pass of a patrol and the attackers it met: missiles, losses on both sides, and why. */
function fight(w: World, capId: string, at: number, sideOf: SideOf): World {
  const c = w.missions[capId]!;
  const chase = c.cap!.chase!;
  const side = c.side, foe = other(side);
  const here = missionAt(c, at).position;
  const target = w.missions[chase.target]!;
  const spot = missionAt(target, at).position;
  const raid = Object.values(w.missions)
    .filter((m) => m.side === foe && attacks(m) && airborne(m, at) && distanceM(missionAt(m, at).position, spot) <= CAP_RULES.raidKm * KM)
    .sort((a, b) => Number(loaded(b, at)) - Number(loaded(a, at)) || PRIORITY[a.role!]! - PRIORITY[b.role!]! || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const escorts = raid.filter((m) => m.role === "escort");
  const rest = raid.filter((m) => m.role !== "escort");
  const jam = jammerOver(w, foe, spot, at);
  const gear = gearOf(c);
  const shots = Math.min(c.count * Math.min(CAP_RULES.perFight, gear.per), capLeft(w, c));
  // Escorts that still have missiles each keep one fighter busy.
  const guards = escorts.map((m) => ({ m, n: Math.min(m.count, Math.ceil(capLeft(w, m) / CAP_RULES.perFight)) })).filter((x) => x.n > 0);
  const tied = Math.min(c.count, guards.reduce((n, x) => n + x.n, 0));
  const atEscorts = rest.length ? Math.min(shots, tied * CAP_RULES.perFight) : shots;
  const sig = (m: Mission) => { const e = eqOf(m.equipment); return e?.kind === "aircraft" ? e.signature : "conventional"; };
  // A heat-seeking missile does not care how small its target is on radar.
  const seen = (g: AirGear, m: Mission) => (g.seeker === "infrared" ? 1 : RECON_RULES.signatureFactor[sig(m)]);
  const chanceAt = (g: AirGear, m: Mission, jammed: boolean) => g.chance * seen(g, m) * (jammed ? CAP_RULES.jammed : 1);
  const chanceText = (g: AirGear, m: Mission, jammed: boolean) => `${pct(g.chance)} per missile${g.seeker === "infrared" ? " (it homes on heat, so the radar signature does not count)" : ` × ${pct(seen(g, m))} for a ${sig(m)} radar signature`}${jammed ? ` × ${pct(CAP_RULES.jammed)} because its radar and radio were jammed` : ""} = ${pct(chanceAt(g, m, jammed))}`;
  const when = clockText(at, w), where = near(w, side, spot, sideOf);
  const hits = new Map<string, string[]>();
  let world = w;

  /** Fires n missiles at a group of aircraft, one each, then a second round at those still flying. */
  const fire = (key: string, n: number, at_: readonly Mission[], by: string, jammed: boolean, g: AirGear) => {
    const planes = at_.flatMap((m) => Array.from({ length: m.count - (hits.get(m.id)?.length ?? 0) }, () => m));
    let i = 0, kills = 0;
    for (let k = 0; k < n && planes.length; k++) {
      i %= planes.length;
      const m = planes[i]!;
      const r = roll(w.seed, key, capId, at, k);
      if (r < chanceAt(g, m, jammed)) {
        hits.set(m.id, [...(hits.get(m.id) ?? []), `Shot down by ${by} at ${when}, ${where}. Chance ${chanceText(g, m, jammed)}. Roll ${Math.round(r * 100)}: hit.`]);
        planes.splice(i, 1);
        kills++;
      } else i++;
    }
    return kills;
  };
  const capName = `${c.count} × ${eqName(c.equipment)}`;
  const byCap = `${eqName(c.equipment)} fighters on patrol`;
  const free = shots - atEscorts;
  const killedE = fire("cap-esc", atEscorts, rest.length ? escorts : raid, byCap, !!jam, gear);
  const killedS = free > 0 ? fire("cap", free, rest, byCap, !!jam, gear) : 0;
  // The escorts fire at the same moment, also those that are hit.
  let back = 0, lost = 0;
  let backGear: AirGear | null = null;
  for (const g of guards) {
    const k = Math.min(g.n * CAP_RULES.perFight, capLeft(w, g.m), c.count * CAP_RULES.missiles - back);
    if (k < 1) continue;
    backGear ??= gearOf(g.m);
    lost += fire(`cap-back-${g.m.id}`, k, [c], `${eqName(g.m.equipment)} escorts`, false, gearOf(g.m));
    back += k;
    world = useMissiles(world, g.m, k, at);
  }
  world = useMissiles(world, c, shots, at);
  const downed: AirFight["downed"] = [];
  for (const [id, whys] of hits) {
    if (id !== capId) downed.push({ mission: id, equipment: w.missions[id]!.equipment, count: whys.length });
    world = lose(world, id, whys, at);
  }
  // The missiles of a fighter that was lost are gone with it.
  const used = world.defence[capKey(c)];
  if (lost && lost < c.count && used) world = { ...world, defence: { ...world.defence, [capKey(c)]: { ...used, used: Math.round((used.used * (c.count - lost)) / c.count) } } };

  const list = (xs: readonly { equipment: string; count: number }[]) => {
    const by = new Map<string, number>();
    for (const x of xs) by.set(x.equipment, (by.get(x.equipment) ?? 0) + x.count);
    return [...by].map(([e, n]) => `${n} × ${eqName(e)}`).join(", ");
  };
  const met = raid.map((m) => ({ mission: m.id, equipment: m.equipment, count: m.count }));
  const saved = raid.some((m) => hits.has(m.id) && loaded(m, at));
  const lines = [
    `${capName} (${c.id}) met ${list(met)} at ${when}, ${where}.`,
    gear.id ? `The patrol carried ${gear.name} missiles, ${gear.per} on each fighter, and fired from within ${gear.reachKm} km (${pct(CAP_RULES.rangeShare)} of their longest range of ${gear.rangeKm} km).` : "",
    escorts.length && rest.length ? (tied ? `The escorts kept ${tied === c.count ? (tied > 1 ? `all ${tied} fighters` : "the fighter") : `${tied} of the ${c.count} fighters`} busy.` : "The escorts had no missiles left to stop them.") : "",
    atEscorts > 0 && escorts.length ? `${plural(atEscorts, "missile")} fired at the escorts: ${killedE} shot down.` : "",
    (free > 0 && rest.length) || !escorts.length ? `${plural(free > 0 ? free : atEscorts, "missile")} fired at the attackers: ${free > 0 ? killedS : killedE} shot down.` : rest.length ? "None were left to fire at the attackers." : "",
    ...[...new Map(raid.map((m) => [m.equipment, m])).values()].map((m) => `Chance against ${eqName(m.equipment)}: ${chanceText(gear, m, !!jam)}.`),
    back && backGear ? `The escorts fired ${plural(back, backGear.id ? `${backGear.name} missile` : "missile")} back (${chanceText(backGear, c, false)}): ${lost ? `${lost} of the patrol shot down` : "all missed"}.` : "",
    saved ? "What was shot down before it reached its target took its weapons down with it." : "",
  ].filter(Boolean);
  const total = downed.reduce((n, x) => n + x.count, 0);
  const many = met.reduce((n, x) => n + x.count, 0);
  const summary = `${capName} on patrol met ${plural(many, "attacking aircraft", "attacking aircraft")} ${where}: ${total ? `${list(downed)} shot down` : many === 1 ? "it got past" : "all of them got past"}${lost ? `, ${lost} of the patrol lost` : ""}.`;
  const record: AirFight = { id: `${capId}@${at}`, s: at, side, cap: capId, equipment: c.equipment, raid: chase.raid, pos: spot, from: here, fired: shots, back, downed, met, lost, summary, lines, ...(gear.id ? { weapon: gear.name } : {}) };
  const cap = capOf(world);
  world = { ...world, cap: { ...cap, fights: [...cap.fights, record].slice(-CAP_RULES.keepFights) } };
  world = addNote(world, side, at, summary);
  const op = target.op ?? "The attack";
  return addNote(world, foe, at, `${op}: enemy ${eqName(c.equipment)} fighters on patrol attacked it ${where}. ${total ? `${list(downed)} lost` : "Nothing lost"}${lost ? `, ${lost} enemy ${lost === 1 ? "fighter" : "fighters"} shot down` : ""}.`);
}

/** After a fight, or when its target is gone: back to its place if missiles and fuel allow, else home. */
function resume(w: World, id: string, t: number): World {
  const m0 = w.missions[id]!;
  if (m0.lost || !m0.cap) return w;
  const { chase: _chase, ...duty } = m0.cap;
  let world: World = { ...w, missions: { ...w.missions, [id]: { ...m0, cap: duty } } };
  if (!airborne(m0, t) || m0.cancelled) return world;
  const now = () => ({ ...world, timeS: t });
  const s = missionAt(m0, t);
  const empty = capLeft(world, m0) < 1;
  const there = distanceM(m0.waypoints[m0.targetIndex]!, duty.at) < KM;
  // It fired from its place, or on its way there: it just goes on.
  if (!empty && there && s.status !== "returning") return world;
  const put = (ms: readonly Mission[], until: number): World => {
    const missions = { ...world.missions };
    for (const x of ms) missions[x.id] = x;
    missions[id] = { ...missions[id]!, cap: { ...duty, untilS: until } };
    return { ...world, missions };
  };
  const e = eqOf(m0.equipment);
  if (!empty && e?.kind === "aircraft" && retargetable(now(), id).ok) {
    const back = t + distanceM(s.position, duty.at) / (e.cruiseSpeedKmh.value / 3.6);
    const left = (duty.untilS - back) / H;
    for (const loiterH of [left, ...CAP_RULES.stayH, 0.5, 0.25]) {
      if (loiterH > left || loiterH < 0.25) continue;
      const r = planRetarget(now(), { mission: id, target: duty.at, loiterH });
      if (r.ok) return put(r.value.missions, r.value.missions[0]!.leaveS[r.value.missions[0]!.targetIndex]!);
    }
  }
  const r = planHome(now(), id, empty ? "All its air-to-air missiles are fired." : "Its time on patrol is over.");
  return r.ok ? put(r.value, t) : put([], t);
}

/** Every patrol at one tick: fights that are due, then new attackers, then standing patrols. Runs before strikes arrive (missions.ts). */
export function capTick(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  if (!beforeWar(w)) {
    const chasing = Object.values(w.missions).filter((m) => m.cap?.chase).sort((a, b) => a.cap!.chase!.atS - b.cap!.chase!.atS || Number(a.id.slice(1)) - Number(b.id.slice(1)));
    for (const m of chasing) world = follow(world, m.id, t, sideOf);
    for (const side of ["A", "B"] as const) {
      const before = world;
      world = engage(world, side, sideOf, t);
      // Attackers already within reach are fought at once.
      if (world !== before) for (const m of Object.values(world.missions)) if (m.side === side && m.cap?.chase && m.cap.chase.atS <= t && !m.lost) world = follow(world, m.id, t, sideOf);
    }
    world = forget(world, t);
  }
  if (t % (CAP_RULES.everyMin * 60) === 0) for (const id of Object.keys(capOf(world).areas).sort()) world = serve({ ...world, timeS: t }, id, sideOf);
  return world;
}

/** A patrol on its way to attackers: the fight when they meet, or back when they are gone. */
function follow(w: World, id: string, t: number, sideOf: SideOf): World {
  const m = w.missions[id]!, x = m.cap?.chase;
  if (!x) return w;
  if (m.lost || m.cancelled || !airborne(m, Math.min(t, x.atS))) return resume(w, id, t);
  const a = w.missions[x.target];
  if (!a || a.lost || a.cancelled) return resume(w, id, t);
  if (x.atS > t) return w;
  // Its target was sent another way since.
  if (!airborne(a, x.atS) || distanceM(missionAt(a, x.atS).position, x.pos) > gearOf(m).reachKm * KM) return resume(w, id, t);
  return resume(fight(w, id, x.atS, sideOf), id, t);
}

/** Forgets the missile count of flights that are over. */
function forget(w: World, t: number): World {
  const old = Object.keys(w.defence).filter((k) => { const id = k.split("@")[1]; const m = id ? w.missions[id] : undefined; return !!id && (!m || !!m.lost || t >= m.arriveS.at(-1)!); });
  if (!old.length) return w;
  const defence = { ...w.defence };
  for (const k of old) delete defence[k];
  return { ...w, defence };
}

// ------------------------------------------------------------------ standing patrols

/** Flights of a standing patrol that are there, on their way, or away to meet attackers. */
export function areaFlights(w: World, id: string, t = w.timeS): Mission[] {
  return Object.values(w.missions).filter((m) => m.cap?.area === id && !m.cancelled && !m.lost && m.cap.untilS > t)
    .sort((a, b) => a.cap!.untilS - b.cap!.untilS || Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

const withArea = (w: World, a: CapArea): World => ({ ...w, cap: { ...capOf(w), areas: { ...capOf(w).areas, [a.id]: a } } });
const withProblem = (w: World, a: CapArea, problem: string | null): World => (a.problem === problem ? w : withArea(w, { ...a, problem }));

/** Hours a fighter can stay over a place without a tanker. */
function stayH(u: DUnit, km: number): number {
  const e = eqOf(u.equipment);
  if (e?.kind !== "aircraft") return 0;
  const usable = fuelRangeKm(e) * (1 - MISSION_RULES.fuelReserve);
  return (usable - 2 * km) / (e.cruiseSpeedKmh.value * MISSION_RULES.loiterBurn);
}

/** Hours a squadron stays when a tanker refuels it on the way: not longer than a share of its own fuel lasts. */
function tankerStay(e: { fuel: number; cruise: number }): number {
  const most = (e.fuel * (1 - MISSION_RULES.fuelReserve) * CAP_RULES.tankerShare) / (e.cruise * MISSION_RULES.loiterBurn);
  return CAP_RULES.stayH.find((h) => h <= Math.min(CAP_RULES.tankerStayH, most)) ?? CAP_RULES.stayH.at(-1)!;
}

/** The one reason that passes by itself. */
const AWAY = "All fighters near enough are away or being prepared. The next ones free go.";
/** The same for a squadron. */
const RESTING = "Its aircraft are away, resting or moving to another base. They go when they are ready.";

/** The best fighters for a standing patrol: there soon, staying long, pure fighters first. Or why none can go. */
function bestFighters(w: World, a: CapArea, sideOf: SideOf, tot?: number): Plan | string {
  const at = areaAt(w, a);
  let any = false, away = false, reason: string | null = null;
  const options: { u: DUnit; stay: number; tanker: boolean; score: number }[] = [];
  for (const u of Object.values(w.deployment.units).sort((x, y) => x.id.localeCompare(y.id))) {
    const e = eqOf(u.equipment);
    const b = w.deployment.bases[u.base];
    if (e?.kind !== "aircraft" || !canScramble(e) || !b || sideOf(u.mapId) !== a.side || u.count < 1) continue;
    if (a.by ? u.country !== a.by : w.ai.includes(u.country)) continue;
    // A squadron that takes turns: only its own aircraft, from however far.
    if (a.squadron && u.id !== a.squadron.unit) continue;
    const km = distanceM(basePosition(b, w.timeS), at) / KM;
    if (km > CAP_RULES.fromKm && !a.squadron) continue;
    any = true;
    const free = u.count - busyCount(w, u.id);
    if (u.move || free < a.fighters) { away = true; continue; }
    const most = stayH(u, km);
    const stay = CAP_RULES.stayH.find((h) => h <= most);
    if (stay === undefined && !e.airRefuel) continue;
    const hours = stay ?? (a.squadron ? tankerStay({ fuel: fuelRangeKm(e), cruise: e.cruiseSpeedKmh.value }) : CAP_RULES.tankerStayH);
    // Without a tanker first; from the units with most aircraft at hand.
    // Fighters that carry the missile asked for go first.
    const score = Math.sqrt(hours) * (e.role === "fighter" ? CAP_RULES.fighterFirst : 1) * (e.signature === "stealth" ? CAP_RULES.keepStealth : 1)
      * (stay === undefined ? 0.4 : 1) * (0.5 + free / u.count / 2) / (1 + km / e.cruiseSpeedKmh.value)
      * (a.weapon && !airLoadsFor(e.id).some((l) => l.weapon === a.weapon) ? CAP_RULES.otherMissile : 1);
    options.push({ u, stay: hours, tanker: stay === undefined, score });
  }
  options.sort((x, y) => y.score - x.score || x.u.id.localeCompare(y.u.id));
  for (const o of options.slice(0, 6)) {
    const r = planFlight(w, { unit: o.u.id, count: a.fighters, task: "patrol", target: at, loiterH: o.stay, ...(tot !== undefined ? { tot } : {}) }, sideOf);
    if (!r.ok) { reason ??= r.reason; continue; }
    if (knownDanger(w, a.side, r.value.missions[0]!, undefined, sideOf).risk > CAP_RULES.maxRisk) { reason = "Air defence you know of would probably shoot the fighters down there."; continue; }
    return r.value;
  }
  return reason ?? (any ? (away ? (a.squadron ? RESTING : AWAY) : "No fighter can stay there long enough.") : `No fighters of your countries within ${CAP_RULES.fromKm} km.`);
}

/** When fighters of a standing patrol were shot down by air defence in the last hours: not in a fight with attackers. */
function shotAtPatrol(w: World, id: string, t: number): number[] {
  const from = t - CAP_RULES.lossH * H;
  const out: number[] = [];
  for (const m of Object.values(w.missions)) {
    if (m.cap?.area !== id || (!m.lost && !m.downed)) continue;
    const inFight = (s: number) => capOf(w).fights.some((f) => f.cap === m.id && f.s === s);
    for (const d of m.downed ?? []) if (d.s > from && !inFight(d.s)) out.push(d.s);
    if (m.lost && m.lost.s > from && !inFight(m.lost.s)) for (let i = 0; i < m.count; i++) out.push(m.lost.s);
  }
  return out;
}

/** Looks after one standing patrol: sends the next fighters when it is time. */
function serve(w: World, id: string, sideOf: SideOf): World {
  const a = capOf(w).areas[id]!;
  const t = w.timeS;
  const b = a.base ? w.deployment.bases[a.base] : undefined;
  if (a.base && (!b || b.fallen || sideOf(w.deployment.countries[b.country]?.mapId ?? "") !== a.side)) {
    const r = orderUncap(w, id);
    return r.ok ? addNote(r.value, a.side, t, `${r.why} The base is no longer yours.`) : w;
  }
  const shot = shotAtPatrol(w, id, t);
  const pausedTo = shot.length >= CAP_RULES.losses ? Math.max(...shot) + CAP_RULES.pauseH * H : 0;
  if (pausedTo > t) return withProblem(w, a, `Air defence shot down ${shot.length} fighters here in the last ${CAP_RULES.lossH} hours. No new ones go before ${clockText(pausedTo, w)}.`);
  if (a.squadron) {
    const u = w.deployment.units[a.squadron.unit];
    if (!u || u.count < CAP_RULES.fewest) {
      const r = orderUncap(w, id);
      return r.ok ? addNote(r.value, a.side, t, `${r.why} The squadron has too few aircraft left.`) : w;
    }
    if (!a.squadron.turns) return serveSquadron(w, a, u, sideOf);
  }
  const now = areaFlights(w, id);
  const until = now.length ? Math.max(...now.map((m) => m.cap!.untilS)) : null;
  // Nothing takes longer than this to get ready and fly there.
  if (until !== null && until - t > 3 * H) return withProblem(w, a, null);
  let plan = bestFighters(w, a, sideOf);
  if (typeof plan === "string") return withProblem(w, a, until !== null && until - t > 1.5 * H ? null : plan);
  if (until !== null) {
    const m = plan.missions.find((x) => x.kind === "flight")!;
    const tot = until - CAP_RULES.overlapMin * 60;
    // Leaving at the next look is early enough.
    if (m.arriveS[m.targetIndex]! + (CAP_RULES.everyMin + 1) * 60 <= tot) return withProblem(w, a, null);
    const later = bestFighters(w, a, sideOf, tot);
    if (typeof later !== "string") plan = later;
  }
  return withProblem(launch(w, onPatrol(plan, a)), a, null);
}

/** The flights of a plan with their duty: they fly for this standing patrol, with its missiles and its targets. */
const onPatrol = (plan: Plan, a: CapArea): Plan => ({
  ...plan,
  missions: plan.missions.map((m) => (m.kind === "flight"
    ? {
      ...m, name: m.name.replace(/^\w+/, "Air patrol"), cap: { area: a.id, at: m.waypoints[m.targetIndex]!, untilS: m.leaveS[m.targetIndex]! },
      ...(a.weapon && airLoadsFor(m.equipment).some((l) => l.weapon === a.weapon) ? { airWeapon: a.weapon } : {}),
      ...(a.engage ? { engage: [...a.engage] } : {}),
    }
    : m)),
});

// ------------------------------------------------------------------ a whole squadron over a region

/** So many aircraft in flights of four; nobody flies alone. */
export function flightsOf(n: number): number[] {
  const F = CAP_RULES.flight, out = Array.from({ length: Math.floor(n / F) }, () => F as number), rest = n % F;
  if (rest === 1 && out.length) out[out.length - 1]! += 1;
  else if (rest) out.push(rest);
  return out;
}

/** Where the flights of a squadron stay: evenly round the middle of the region, and with many of them one in the middle. */
export function stations(at: LatLon, radiusKm: number, flights: number): LatLon[] {
  if (flights <= 1) return [at];
  const middle = flights >= CAP_RULES.middleFrom, ring = flights - (middle ? 1 : 0), r = radiusKm * CAP_RULES.spread;
  const out: LatLon[] = middle ? [{ lat: at.lat, lon: at.lon }] : [];
  for (let i = 0; i < ring; i++) {
    const a = (2 * Math.PI * i) / ring;
    out.push({ lat: at.lat + (r * dsin(a)) / 111.2, lon: at.lon + (r * dcos(a)) / (111.2 * dcos((at.lat * Math.PI) / 180)) });
  }
  return out;
}

/** Earlier flights of a patrol that are on their way home, or resting after it. */
export const restingFlights = (w: World, id: string, t = w.timeS): Mission[] =>
  Object.values(w.missions).filter((m) => m.cap?.area === id && m.kind === "flight" && t < m.freeS && t >= m.cap.untilS);

/** Looks after a squadron that flies all together: when everybody has rested, it goes again. */
function serveSquadron(w: World, a: CapArea, u: DUnit, sideOf: SideOf): World {
  if (areaFlights(w, a.id).length) return withProblem(w, a, null);
  if (u.move) return withProblem(w, a, RESTING);
  if (restingFlights(w, a.id).length) return withProblem(w, a, null);
  const ready = Math.min(a.fighters, u.count - busyCount(w, u.id));
  if (ready < CAP_RULES.fewest) return withProblem(w, a, RESTING);
  const r = sendSquadron(w, a, u, ready, sideOf);
  return typeof r === "string" ? withProblem(w, a, r) : withProblem(r, a, null);
}

/** Sends so many aircraft of a squadron to its region, there at the same time. Or why none can go. */
function sendSquadron(w: World, a: CapArea, u: DUnit, count: number, sideOf: SideOf): World | string {
  const e = eqOf(u.equipment), b = w.deployment.bases[u.base];
  if (e?.kind !== "aircraft" || !b) return "This unit cannot fly a patrol.";
  const middle = areaAt(w, a), home = basePosition(b, w.timeS);
  const sizes = flightsOf(count), posts = stations(middle, a.squadron!.radiusKm, sizes.length);
  const most = stayH(u, Math.max(...posts.map((p) => distanceM(home, p) / KM)));
  const stay = CAP_RULES.stayH.find((h) => h <= most);
  if (stay === undefined && !e.airRefuel) return `Too far: ${e.name} could not stay there for an hour and still fly home.`;
  const loiterH = stay ?? tankerStay({ fuel: fuelRangeKm(e), cruise: e.cruiseSpeedKmh.value });
  let reason: string | null = null;
  const fly = (tot?: number) => {
    let world = w, sent = 0, last = 0;
    sizes.forEach((n, i) => {
      // Where known air defence is too near, that flight joins the one in the middle.
      for (const target of [posts[i]!, middle]) {
        const r = planFlight(world, { unit: u.id, count: n, task: "patrol", target, loiterH, ...(tot !== undefined ? { tot } : {}) }, sideOf);
        if (!r.ok) { reason ??= r.reason; continue; }
        const m = r.value.missions[0]!;
        if (knownDanger(world, a.side, m, undefined, sideOf).risk > CAP_RULES.maxRisk) { reason ??= "Air defence you know of would probably shoot the fighters down there."; continue; }
        world = launch(world, onPatrol(r.value, a));
        sent += n;
        last = Math.max(last, m.arriveS[m.targetIndex]!);
        return;
      }
    });
    return { world, sent, last };
  };
  const soonest = fly();
  if (!soonest.sent) return reason ?? "No aircraft can go there.";
  const together = fly(soonest.last);
  return (together.sent >= soonest.sent ? together : soonest).world;
}

export interface CapOrder {
  /** The base or group of ships to protect, or a point. */
  base?: string;
  at?: LatLon;
  name: string;
  fighters: number;
  /** Sends this squadron, spread over a region round the place. */
  squadron?: SquadronDuty;
  /** The air-to-air missile the fighters take, by its id; their usual one when left out. */
  weapon?: string;
  /** What they go for by themselves; everything when left out. */
  engage?: readonly CapTarget[];
}

/** Why a patrol cannot have these missiles or these targets, or null. */
function gearProblem(w: World, o: CapOrder): string | null {
  if (o.engage && (!o.engage.length || o.engage.some((x) => !CAP_TARGETS.includes(x)))) return "Choose at least one kind of target for the patrol: aircraft, drones or cruise missiles.";
  if (o.weapon === undefined) return null;
  const a = AIR_MISSILE_BY_ID.get(o.weapon);
  if (!a) return "That is no air-to-air missile of the game.";
  const u = o.squadron ? w.deployment.units[o.squadron.unit] : undefined;
  return u && !airLoadsFor(u.equipment).some((l) => l.weapon === o.weapon) ? `${eqName(u.equipment)} does not carry the ${a.name}.` : null;
}

/** Why this squadron cannot get such an order, or null. */
function squadronProblem(w: World, side: Side, o: CapOrder, sideOf: SideOf): string | null {
  const q = o.squadron!, u = w.deployment.units[q.unit];
  if (!u || sideOf(u.mapId) !== side || w.ai.includes(u.country)) return "That unit does not take your orders.";
  if (!canScramble(eqOf(u.equipment))) return `${u.name} has no fighters that can fly an air patrol.`;
  if (!CAP_RULES.regionKm.includes(q.radiusKm)) return `A region is ${CAP_RULES.regionKm.map((x) => 2 * x).join(", ")} km wide.`;
  if (u.count < CAP_RULES.fewest) return `${u.name} has too few aircraft left.`;
  if (!Number.isInteger(o.fighters) || o.fighters < CAP_RULES.fewest || o.fighters > CAP_RULES.squadron) return `Send ${CAP_RULES.fewest} to ${CAP_RULES.squadron} aircraft.`;
  return null;
}

/** Keeps fighters over a base, a group of ships or a point from now on; or changes how many. */
export function orderCap(w: World, side: Side, o: CapOrder, sideOf: SideOf, by?: string): Outcome<World> {
  const b = o.base ? w.deployment.bases[o.base] : undefined;
  if (o.base && (!b || sideOf(w.deployment.countries[b.country]?.mapId ?? "") !== side)) return { ok: false, reason: "Air patrols stay over bases and ships of your own side, or over a point on the map." };
  if (!b && !o.at) return { ok: false, reason: "Choose a base or a point on the map." };
  const q = o.squadron;
  const no = (q ? squadronProblem(w, side, o, sideOf) : null) ?? gearProblem(w, o);
  if (no) return { ok: false, reason: no };
  if (!q && !CAP_RULES.sizes.includes(o.fighters)) return { ok: false, reason: `A patrol has ${CAP_RULES.sizes.join(" or ")} fighters.` };
  const engage = engageList(o.engage);
  const gear = { ...(o.weapon ? { weapon: o.weapon } : {}), ...(engage ? { engage } : {}) };
  const mine = capAreas(w, side).filter((a) => a.by === by);
  const same = mine.find((a) => a.squadron?.unit === q?.unit && (o.base ? a.base === o.base : a.base === null && distanceM(a.at, o.at!) < 20 * KM));
  if (same && q) return { ok: false, reason: `That squadron already patrols ${same.base ? "over" : "round"} ${same.name}. Stop that patrol first to change it.` };
  if (same) {
    const sameGear = (same.weapon ?? "") === (o.weapon ?? "") && (same.engage ?? CAP_TARGETS).join() === (engage ?? CAP_TARGETS).join();
    if (same.fighters === o.fighters && sameGear) return { ok: false, reason: `There is already a patrol of ${o.fighters} fighters over ${same.name}.` };
    const { weapon: _weapon, engage: _engage, ...rest } = same;
    const why = sameGear
      ? `The patrol over ${same.name} has ${o.fighters} fighters from the next flight on.`
      : `From the next flight on, the patrol over ${same.name} takes ${o.weapon ? `${AIR_MISSILE_BY_ID.get(o.weapon)!.name} missiles where its fighters carry them` : "its usual missiles"} and goes for ${engageText(engage)}.`;
    return { ok: true, why, value: withArea(w, { ...rest, fighters: o.fighters, ...gear }) };
  }
  if (!by && mine.length >= CAP_RULES.maxAreas) return { ok: false, reason: `You already keep ${mine.length} air patrols up, the most your staff can handle. Stop one first.` };
  const id = `C${w.nextId}`;
  const at = b ? basePosition(b, w.timeS) : { lat: o.at!.lat, lon: o.at!.lon };
  // In turns one flight is there at a time.
  const fighters = q?.turns ? Math.min(CAP_RULES.flight, o.fighters) : o.fighters;
  const world = serve(withArea({ ...w, nextId: w.nextId + 1 }, { id, side, base: o.base ?? null, at, name: o.name, fighters, sinceS: w.timeS, problem: null, ...(by ? { by } : {}), ...(q ? { squadron: { ...q } } : {}), ...gear }), id, sideOf);
  const flights = areaFlights(world, id), first = flights[0], problem = capOf(world).areas[id]?.problem;
  // Refused where none of the player's fighters could ever stay; when all are only busy now, it starts later.
  if (!by && !first && problem && problem !== AWAY && problem !== RESTING) return { ok: false, reason: problem };
  const there = Math.max(...flights.map((m) => m.arriveS[m.targetIndex]!)), planes = flights.reduce((n, m) => n + m.count, 0);
  const why = q && first
    ? `${planes} × ${eqName(first.equipment)} fly to the region round ${o.name}: there at ${clockText(there, w)}. ${q.turns ? "Others of the squadron take over before they leave." : `They stay ${hours(Math.min(...flights.map((m) => m.cap!.untilS)) - there)}, fly home to rest, and come again.`}`
    : first
    ? `Air patrol over ${o.name}: ${first.count} × ${eqName(first.equipment)} are there at ${clockText(first.arriveS[first.targetIndex]!, w)}, and the next ones take over before they leave.`
    : `Air patrol over ${o.name}. ${problem ?? ""}`.trim();
  return { ok: true, value: by && !first ? world : addNote(world, side, w.timeS, why), why };
}

const hours = (s: number): string => { const h = Math.round(s / 360) / 10; return h === 1 ? "1 hour" : `${h} hours`; };

/** Ends a standing patrol: its fighters fly home, except those that are meeting attackers right now. */
export function orderUncap(w: World, id: string): Outcome<World> {
  const cap = capOf(w);
  const a = cap.areas[id];
  if (!a) return { ok: false, reason: "That patrol has already ended." };
  const { [id]: _gone, ...areas } = cap.areas;
  const missions = { ...w.missions };
  let home = 0;
  for (const m of areaFlights(w, id)) {
    if (m.cap!.chase) { missions[m.id] = { ...m, cap: { ...m.cap!, untilS: w.timeS } }; continue; }
    const r = planHome({ ...w, missions }, m.id, `The patrol over ${a.name} ended.`);
    if (!r.ok) continue;
    for (const h of r.value) missions[h.id] = h;
    home += m.count;
  }
  const why = `The air patrol over ${a.name} ended.${home ? ` ${plural(home, "fighter goes", "fighters go")} home.` : ""}`;
  return { ok: true, why, value: { ...w, missions, cap: { ...cap, areas } } };
}

// ------------------------------------------------------------------ the computer

/** Bases of a country that need a patrol most: the kinds it guards first, those struck lately, those near enemy air bases. */
function basesToGuard(w: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): string[] {
  const enemyAir = Object.values(w.deployment.bases).filter((b) => b.kind === "air" && !b.atSea && sideOf(w.deployment.countries[b.country]?.mapId ?? "") === other(side));
  if (!enemyAir.length) return [];
  const struck = new Set<string>();
  for (const m of Object.values(w.missions)) if (m.side === other(side) && m.report?.baseId && m.arriveS[m.targetIndex]! > t - 24 * H) struck.add(m.report.baseId);
  const mine = new Set(capAreas(w, side).filter((a) => a.by === iso).map((a) => a.base));
  const out: { id: string; at: LatLon; value: number }[] = [];
  for (const b of Object.values(w.deployment.bases)) {
    if (b.country !== iso || b.fallen || b.atSea || b.kind === "front") continue;
    const rank = p.guards.findIndex((k) => k === b.kind);
    const km = Math.min(...enemyAir.map((x) => distanceM(x, b) / KM));
    if (rank < 0 && !struck.has(b.id)) continue;
    if (km > CAP_RULES.threatKm) continue;
    out.push({ id: b.id, at: b, value: (struck.has(b.id) ? CAP_RULES.struckValue : 1) * (mine.has(b.id) ? CAP_RULES.stays : 1) / (1 + Math.max(0, rank) * 0.5) / (1 + km / 1000) });
  }
  out.sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  const theirs = capAreas(w, side).filter((a) => a.by !== iso).map((a) => areaAt(w, a));
  const picked: typeof out = [];
  for (const x of out) if ([...theirs, ...picked.map((y) => y.at)].every((y) => distanceM(x.at, y) >= CAP_RULES.apartKm * KM)) picked.push(x);
  return picked.map((x) => x.id);
}

/** A computer-run country keeps patrols over the bases that need them most (playbook patrols). */
export function patrolOrders(w: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  const c = p.patrols;
  const mind = mindOf(w, iso);
  if (!c || (mind.capS !== undefined && t - mind.capS < CAP_RULES.thinkH * H)) return w;
  let world: World = { ...w, timeS: t };
  const end = (id: string) => { const r = orderUncap(world, id); if (r.ok) world = r.value; };
  const kept = new Set<string>();
  for (const base of basesToGuard(w, iso, side, p, sideOf, t).slice(0, CAP_RULES.tries)) {
    if (kept.size >= c.areas) break;
    const find = () => capAreas(world, side).find((a) => a.by === iso && a.base === base);
    if (!find()) {
      const r = orderCap(world, side, { base, name: w.deployment.bases[base]!.name.replace(/ \(.*\)$/, ""), fighters: c.fighters }, sideOf, iso);
      if (r.ok) world = r.value;
    }
    const a = find();
    if (!a) continue;
    // Nobody can fly there, or air defence shoots them down: the next base.
    if (a.problem && !areaFlights(world, a.id).length) end(a.id);
    else kept.add(a.id);
  }
  for (const a of capAreas(world, side)) if (a.by === iso && !kept.has(a.id)) end(a.id);
  return { ...remember(world, iso, { capS: t }), timeS: w.timeS };
}

// ------------------------------------------------------------------ for the screen

/** One squadron that could go to a region: how many aircraft, and when they are there and leave; or why it cannot. */
export interface SquadronChoice {
  unit: DUnit;
  base: string;
  /** Aircraft of the squadron, and those that would go now. */
  size: number;
  go: number;
  atS: number;
  untilS: number;
  tankers: number;
  why: string | null;
}

/** The fighter squadrons of the side's people-run countries, for one region: those that are there soon and stay long first. */
export function squadronChoices(w: World, side: Side, o: Omit<CapOrder, "fighters" | "squadron"> & { radiusKm: number; turns: boolean }, sideOf: SideOf): SquadronChoice[] {
  const out: SquadronChoice[] = [];
  for (const u of Object.values(w.deployment.units)) {
    const b = w.deployment.bases[u.base];
    if (!b || u.count < CAP_RULES.fewest || w.ai.includes(u.country) || sideOf(u.mapId) !== side || !canScramble(eqOf(u.equipment))) continue;
    const size = Math.min(CAP_RULES.squadron, u.count);
    const r = orderCap(w, side, { ...(o.base ? { base: o.base } : {}), ...(o.at ? { at: o.at } : {}), name: o.name, fighters: size, squadron: { unit: u.id, radiusKm: o.radiusKm, ...(o.turns ? { turns: true } : {}) } }, sideOf);
    const row = { unit: u, base: b.name.replace(/ \(.*\)$/, ""), size };
    if (!r.ok) { out.push({ ...row, go: 0, atS: Infinity, untilS: Infinity, tankers: 0, why: r.reason }); continue; }
    const fresh = Object.values(r.value.missions).filter((m) => !w.missions[m.id]);
    const flights = fresh.filter((m) => m.cap);
    const count = (ms: readonly Mission[]) => ms.reduce((n, m) => n + m.count, 0);
    if (!flights.length) { out.push({ ...row, go: 0, atS: Infinity, untilS: Infinity, tankers: 0, why: RESTING }); continue; }
    out.push({ ...row, go: count(flights), atS: Math.max(...flights.map((m) => m.arriveS[m.targetIndex]!)), untilS: Math.min(...flights.map((m) => m.cap!.untilS)), tankers: count(fresh.filter((m) => m.kind === "tanker")), why: null });
  }
  // An hour longer there is worth coming half an hour later.
  const cost = (x: SquadronChoice) => (x.why ? 0 : x.atS - (x.untilS - x.atS) / 2);
  return out.sort((x, y) => Number(!!x.why) - Number(!!y.why) || cost(x) - cost(y) || y.go - x.go || x.unit.id.localeCompare(y.unit.id));
}

/** Bases of the side's people-run countries worth a patrol, most needed first. */
export function suggestCaps(w: World, side: Side, sideOf: SideOf, count = 4): { base: string; name: string; why: string }[] {
  const out: { base: string; name: string; why: string; value: number }[] = [];
  const have = capAreas(w, side).filter((a) => !a.by).map((a) => areaAt(w, a));
  const enemyAir = Object.values(w.deployment.bases).filter((b) => b.kind === "air" && !b.atSea && sideOf(w.deployment.countries[b.country]?.mapId ?? "") === other(side));
  const struck = new Map<string, number>();
  for (const m of Object.values(w.missions)) if (m.side === other(side) && m.report?.baseId && m.arriveS[m.targetIndex]! > w.timeS - 24 * H) struck.set(m.report.baseId, (struck.get(m.report.baseId) ?? 0) + 1);
  const planes = new Map<string, number>();
  for (const u of Object.values(w.deployment.units)) if (u.cls === "aircraft" && !u.move) planes.set(u.base, (planes.get(u.base) ?? 0) + u.count);
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || w.ai.includes(b.country) || b.fallen || b.kind === "front" || sideOf(c.mapId) !== side) continue;
    const at = basePosition(b, w.timeS), n = planes.get(b.id) ?? 0, hit = struck.get(b.id) ?? 0;
    if (have.some((x) => distanceM(x, at) < CAP_RULES.apartKm * KM / 2) || (!n && !hit)) continue;
    const km = Math.min(Infinity, ...enemyAir.map((x) => distanceM(x, at) / KM));
    if (km > CAP_RULES.threatKm) continue;
    const why = hit ? `struck ${hit === 1 ? "once" : `${hit} times`} in the last day` : `${n} aircraft there, ${Math.round(km).toLocaleString("en-GB")} km from the nearest enemy air base`;
    out.push({ base: b.id, name: b.name.replace(/ \(.*\)$/, ""), why, value: (hit ? 3 : 1) * (1 + Math.min(1, n / 40)) / (1 + km / 1000) });
  }
  return out.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)).slice(0, count).map(({ value: _v, ...x }) => x);
}

/** What a patrol is doing now, in a few words, or null when it is no patrol. */
export function capText(w: World, m: Mission, t: number): string | null {
  if (!isCap(m) || !airborne(m, t)) return null;
  if (m.cap?.chase) return `Going for attackers, meets them at ${clockText(m.cap.chase.atS, w)}`;
  const left = capLeft(w, m);
  return `${plural(left, "air-to-air missile")} left`;
}
