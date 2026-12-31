/**
 * Reconnaissance. Step 6.
 *
 * Truth and belief are separate (CLAUDE.md rule 2). The truth is where every base, launcher group
 * and air defence battery really is. Each side's belief is its list of contacts: what its sensors
 * have seen, where, when, and how sure it is. The screen shows only the belief.
 *
 * - Fixed bases built before the war are public: both sides know where they are, not what is in them.
 * - Missile launchers and air defence batteries leave their base and hide in the country around it.
 *   They move to a new hiding place every few hours, so what you saw gets old.
 * - Sensors look every five minutes of game time: drones and spy planes see what is under them,
 *   signals aircraft hear air defence radars far away, flying radars see what flies.
 * - Satellites take photos only when they pass over, and optical ones see nothing at night or
 *   through cloud.
 * - Enemy air defence can shoot down reconnaissance aircraft and drones that fly within its range.
 *
 * What the side does with these sensors (standing watches, checks of what one sensor heard, launches
 * seen from space, checks of strike results) is in isr.ts.
 *
 * Everything is worked out at fixed ticks of game time with rolls keyed by the seed, the tick and
 * the names of what is involved, so the result never depends on how the clock was stepped.
 * Chances and times are game rules in RECON_RULES; sensor ranges come from the catalogue.
 */
import { EQUIPMENT_BY_ID, cloudChance, countryAt, heldAt, regionOf, skyOver, type Equipment, type HeldLand } from "../data";
import { DEG, dcos, dsin, distanceM } from "./detmath";
import { isFlotilla, isSubGroup, occupiedBases, progress, type DBase, type DUnit, type Deployment, type LatLon, type Side, type SideOf } from "./deployment";
import { missionAt, type Mission, type World } from "./missions";
import { DECOY_RULES, decoyNear, decoysUp } from "./decoys";
import { roll } from "./random";
import { alongRoute } from "./searoute";
import { jamFactor, jamReason } from "./defence";
import { EW_RULES } from "./ew";
import { WEASEL_RULES, fixText, htsFix, selfJamOf, weaselKit } from "./weasel";
import { COVER_RULES, coverAt, decoysOf, movesOf } from "./cover";
import { ISR_RULES, damageText } from "./isr";
import { repairsSeen, type Repairs } from "./repair";
import { HIGH_RULES, clearFor, dodgeOf, filmReadyS, fittedOn, heightKm, hiddenBy, highEnough, samReachKm, type FilmFrame } from "./highflight";
import { SEA_RULES, landSight, listeningOf, seaLook } from "./seapatrol";
import { BOATS_SEEN, BOAT_RULES, isBoatGroup } from "./boats";
import { isTorpedo } from "./undersea";
import { beforeWar, clockText, landOf } from "./prewar";

export const RECON_RULES = {
  /** Sensors look, and air defence fires, at multiples of this many game seconds. */
  tickS: 300,
  /** Launchers per hidden group, and air defence batteries per group. */
  groupSize: { launcher: 12, "air-defence": 1 },
  /** Most groups one unit splits into (until step 10 also 6 for launchers, which put 34 rocket launchers in one place). */
  maxGroupsPerUnit: { launcher: 20, "air-defence": 6 },
  /** How far from their base groups hide, km. */
  hideRadiusKm: { launcher: 40, "air-defence": 60 },
  /** Hours a group stays in one hiding place before moving on. */
  relocateH: { launcher: 8, "air-defence": 12 },
  /** Radius of one satellite photo, km: sharp optical, radar, and coarse (worse than 2 m) cameras. */
  satFrameKm: { fine: 10, radar: 15, coarse: 30 },
  /** Photos a satellite fleet can take on one pass over the region. */
  framesPerPass: 3,
  /** Chance a satellite photo finds a hidden group inside the frame. */
  satFind: { fine: 0.6, radar: 0.5, coarse: 0.25 },
  /** Chance per five-minute look that a drone or spy plane finds a hidden group within sensor range. */
  imagingFind: 0.25,
  /** Drones and spy planes see worse under cloud (radar and infrared instead of cameras). */
  imagingCloudFactor: 0.5,
  /** Chance per look that a signals aircraft locates an air defence radar within range. */
  sigintFind: 0.3,
  /** How far off a radar fix from signals alone can be, km. */
  sigintErrorKm: 5,
  /** How far off a coarse satellite photo can be, km. */
  coarseErrorKm: 3,
  /** Where an air defence battery that fired at you might be, km. */
  firedErrorKm: 20,
  /** An air defence battery gets one shot at a reconnaissance aircraft or drone this often, minutes, while it is in range. */
  engageEveryMin: 30,
  /** Share of shots that are actually taken (the radar must find it, and the crew must be ready). */
  engageShare: 0.5,
  /** How much harder each radar signature is to hit. */
  signatureFactor: { stealth: 0.1, reduced: 0.4, conventional: 0.8, large: 1 },
  /** Daylight, in local sun time (late December near 30° north: about 10 hours 15 minutes of day). Until 20 Dec 2026 this was late February, 6.5 to 17.5. */
  daylight: [6.9, 17.1] as const,
  /** The game clock shows UTC plus this many hours (Saudi Arabia, Qatar, Kuwait, Iraq). */
  clockUtcOffsetH: 3,
  /** Weather changes every this many hours. */
  weatherBlockH: 6,
  /** Every hour, ships at sea are seen by the other side's coast radars and patrol boats this close to one of its bases, km. */
  coastWatchKm: 250,
  /** A radar that sees an aircraft or missile within this many minutes of its launch shows where it came from. */
  launchSeenMin: 5,
  /** How far off such a sighting can be, km. */
  seaErrorKm: 5,
  /** Messages kept in each side's intelligence log. */
  logLength: 120,
} as const;

const H = 3600;
const KM = 1000;

// ------------------------------------------------------------------ belief

export type Level = "suspected" | "located" | "identified";

/** What was special about a sighting: seen firing from space, seen driving, or followed as it moved. */
export type SeenHow = "launch" | "moving" | "followed";

/** One step in how a contact became known. */
export interface Sighted { s: number; by: string; level: Level; errorKm: number; how?: SeenHow }

/** The damage a look at a base showed: when, by what, the share of the base hit, and the work left on each part. */
export interface DamageSeen { s: number; by: string; share: number; repairs: Repairs }
const LEVELS: readonly Level[] = ["suspected", "located", "identified"];

export interface Contact {
  /** Same id as the target it is about. */
  id: string;
  kind: "base" | "group";
  /** Owner, ISO alpha-3. */
  country: string;
  /** What we think it is. */
  name: string;
  /** Catalogue id, once known. */
  equipment: string | null;
  /** Launchers or batteries seen, once known. */
  count: number | null;
  /** Where we saw it (with signals only, roughly). */
  lat: number;
  lon: number;
  errorKm: number;
  firstS: number;
  /** When it was last seen. */
  seenS: number;
  /** Sensor that last saw it. */
  by: string;
  /** Country of that sensor, when it was one of ours that looks (aircraft, drone, satellite): its network can send the place to weapons in flight. */
  byCountry?: string;
  level: Level;
  /** For bases: what was there when last looked at. */
  contents: { name: string; equipment: string; count: number }[] | null;
  /** A later look found the place empty: it has moved. */
  goneS: number | null;
  /** For hidden groups: launchers or air defence (they move at different rates). */
  cls: GroupClass | null;
  /** Last strike on it, as reported by the crews (step 7). */
  struck: string | null;
  /**
   * When the crews reported it destroyed: a hidden group with nothing left in it, or a group of ships
   * at sea whose last ship was put out of action. It is no longer drawn on the map or offered as a target.
   */
  destroyedS: number | null;
  /** How it became known, oldest first: the last few steps that added something. */
  history?: readonly Sighted[];
  /** For bases: the damage at the last look sharp enough to show it. */
  damage?: DamageSeen;
  /** For launchers: when a satellite last saw them fire. Launchers that fired often move on soon after. */
  firedS?: number;
  /** Found out to be dummy launchers (then destroyedS is set too: nothing there to strike). */
  decoy?: true;
}

export interface PhotoRequest {
  id: string;
  /** Satellite unit. */
  unit: string;
  point: LatLon;
  madeS: number;
  state: "waiting" | "done";
  /** What happened on the last pass. */
  note: string;
  doneS: number | null;
  /** Asked for by a standing watch (isr.ts), by its id. */
  watch?: string;
  /** Asked for to check the result of a strike on this base. */
  check?: string;
}

export interface LogEntry { s: number; text: string }

export interface SideIntel {
  contacts: Readonly<Record<string, Contact>>;
  requests: readonly PhotoRequest[];
  log: readonly LogEntry[];
}

export const EMPTY_INTEL: SideIntel = { contacts: {}, requests: [], log: [] };

// ------------------------------------------------------------------ sensors

export type SensorKind = "imaging" | "sigint" | "air" | "satellite";

export interface Sensor {
  kind: SensorKind;
  rangeKm: number;
}

/** What a piece of equipment can sense, or null. */
export function sensorOf(e: Equipment | undefined): Sensor | null {
  if (!e) return null;
  if (e.kind === "aircraft" && e.sensorRangeKm) {
    if (e.role === "awacs") return { kind: "air", rangeKm: e.sensorRangeKm.value };
    if (e.role === "sigint" || e.role === "electronic-attack" || e.wildWeasel) return { kind: "sigint", rangeKm: e.sensorRangeKm.value };
    if (e.role === "isr" || e.role === "maritime") return { kind: "imaging", rangeKm: e.sensorRangeKm.value };
  }
  if (e.kind === "drone" && e.role !== "one-way-attack" && e.sensorRangeKm) return { kind: "imaging", rangeKm: e.sensorRangeKm.value };
  if (e.kind === "satellite") return { kind: "satellite", rangeKm: satFrameKm(e) };
  return null;
}

/** What a flight looks at the ground with, listens or searches the air with: the reach of the sensor fitted for this flight when its type can swap them. */
export function flightSensor(m: Mission): Sensor | null {
  const s = sensorOf(EQUIPMENT_BY_ID.get(m.equipment));
  const x = s ? fittedOn(m) : undefined;
  return s && x ? { ...s, rangeKm: x.rangeKm.value } : s;
}

/** Whether a flight sends pictures of the ground as it takes them: with film on board it brings them home instead. */
export const looksLive = (m: Mission): boolean => flightSensor(m)?.kind === "imaging" && fittedOn(m)?.id !== "film";

export type SatClass = "fine" | "radar" | "coarse";
export function satClass(e: Equipment): SatClass {
  if (e.kind !== "satellite") return "coarse";
  if (e.sensor === "radar") return "radar";
  return e.resolutionM.value <= 2 ? "fine" : "coarse";
}
function satFrameKm(e: Equipment): number {
  return RECON_RULES.satFrameKm[satClass(e)];
}

// ------------------------------------------------------------------ the truth: targets

export interface Target {
  id: string;
  kind: "base" | "group";
  country: string;
  baseId: string;
  unitId: string | null;
  equipment: string | null;
  count: number;
  name: string;
  pos: LatLon;
  /** Air defence radars are switched on: signals aircraft can hear them. */
  emits: boolean;
  /** Can shoot at aircraft: range, ceiling and chance per shot from the catalogue. */
  sam: { rangeKm: number; maxAltKm: number; pk: number; name: string; /** How far off it hits attack drones, and others as small, km. */ droneKm?: number } | null;
  /** A real base built before the war: its position is public. */
  publicSite: boolean;
  cls: GroupClass | null;
  /** Launchers under cover: harder to find (step 10). */
  covered?: boolean;
  /** Dummy launchers. The other side does not know until a closer look or a strike tells. */
  decoy?: boolean;
  /** Where it was one look earlier, when it has just moved (only when asked for). */
  from?: LatLon;
}

export type GroupClass = "launcher" | "air-defence";

/** Units that leave their base and hide: ground launchers and ground air defence. */
function groupClassOf(u: DUnit): GroupClass | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (!e) return null;
  if (u.cls === "launcher" && (e.kind === "missile" || e.kind === "drone" || e.kind === "launcher")) return "launcher";
  if (u.cls === "air-defence" && e.kind === "air-defence" && e.platform === "ground") return "air-defence";
  return null;
}

/**
 * Group sizes for a unit: as even as possible, from its strength before any were destroyed (so the
 * groups keep their places), minus what strikes destroyed in each group (step 7).
 */
export function groupSizes(u: DUnit, losses: Readonly<Record<string, number>> = {}): number[] {
  const cls = groupClassOf(u);
  if (!cls) return [];
  let lost = 0;
  for (let g = 0; g < RECON_RULES.maxGroupsPerUnit[cls]; g++) lost += losses[`grp:${u.id}#${g}`] ?? 0;
  const total = u.count + lost;
  if (total < 1) return [];
  const n = Math.min(RECON_RULES.maxGroupsPerUnit[cls], Math.ceil(total / RECON_RULES.groupSize[cls]));
  const out: number[] = [];
  for (let g = 0; g < n; g++) out.push(Math.max(0, Math.floor(total / n) + (g < total % n ? 1 : 0) - (losses[`grp:${u.id}#${g}`] ?? 0)));
  return out;
}

export function basePosition(b: DBase, t: number): LatLon {
  if (!b.move) return { lat: b.lat, lon: b.lon };
  return alongRoute(b.move.route, progress(b.move, t)).at;
}

const siteCache = new Map<string, LatLon>();

/** Which hiding place a group is in at a time (changes every relocateH hours, at a different moment for each group). */
export function siteIndex(seed: number, unitId: string, g: number, cls: GroupClass, t: number): number {
  const period = RECON_RULES.relocateH[cls] * H;
  const phase = roll(seed, "phase", unitId, g) * period;
  return Math.floor((t + phase) / period);
}

/** Where a hiding place is: a random point on land in the host country, within the hide radius of the base and on its side of a front line. */
function sitePos(seed: number, unitId: string, g: number, k: number, b: DBase, cls: GroupClass, held: readonly HeldLand[] | undefined): LatLon {
  const key = `${seed}|${unitId}|${g}|${k}|${b.id}|${b.lat}|${b.lon}|${held?.length ?? 0}`;
  const hit = siteCache.get(key);
  if (hit) return hit;
  const R = RECON_RULES.hideRadiusKm[cls];
  let out: LatLon = { lat: b.lat, lon: b.lon };
  for (let i = 0; i < 8; i++) {
    const r = R * Math.sqrt(roll(seed, "site-r", unitId, g, k, i));
    const a = roll(seed, "site-a", unitId, g, k, i) * 2 * Math.PI;
    const lat = b.lat + (r * dsin(a)) / 111.2;
    const lon = b.lon + (r * dcos(a)) / (111.2 * dcos(b.lat * DEG));
    if (countryAt(lat, lon)?.id === b.hostMapId && !!heldAt(held, lat, lon) === !!b.occupied) { out = { lat, lon }; break; }
  }
  if (siteCache.size > 50_000) siteCache.clear();
  siteCache.set(key, out);
  return out;
}

export function samOf(e: Equipment | undefined): Target["sam"] {
  if (e?.kind !== "air-defence") return null;
  const env = e.envelopes.find((v) => v.threat === "aircraft");
  const drone = e.envelopes.find((v) => v.threat === "drone");
  return env ? { rangeKm: env.rangeKm.value, maxAltKm: e.maxAltitudeKm.value, pk: env.pk.value, name: e.name, ...(drone ? { droneKm: drone.rangeKm.value } : {}) } : null;
}

const other = (s: Side): Side => (s === "A" ? "B" : "A");

/** Not a group whose last ship has left, and not a submarine under water: only those who hunt it can find it (asw.ts). */
const canBeThere = (d: Deployment, b: DBase, occupied: ReadonlySet<string>): boolean => !b.atSea ? !b.fallen : (occupied.has(b.id) && !isSubGroup(d, b.id));

const baseTarget = (d: Deployment, b: DBase, t: number): Target => ({
  id: `base:${b.id}`, kind: "base", country: b.country, baseId: b.id, unitId: null, equipment: null, count: 0,
  name: isBoatGroup(d, b.id) ? BOATS_SEEN : b.name, pos: basePosition(b, t), emits: false, sam: null, publicSite: !b.built && !b.atSea, cls: null,
});

/** The part of enemyTargets that is ships at sea, for those who look for nothing else. Truth, like that. */
export function enemyShips(w: World, side: Side, sideOf: SideOf, t: number): Target[] {
  const d = w.deployment, occupied = occupiedBases(d);
  return Object.values(d.bases).filter((b) => b.atSea && sideOf(d.countries[b.country]?.mapId ?? "") === other(side) && canBeThere(d, b, occupied)).map((b) => baseTarget(d, b, t));
}

/**
 * Everything of the side's enemies that can be found, where it really is at time t. Truth: never send
 * this to the screen. With `moves`, groups that moved since the look before say where they came from.
 */
export function enemyTargets(w: World, side: Side, sideOf: SideOf, t: number, moves = false): Target[] {
  const enemy = other(side);
  const d = w.deployment;
  const held = regionOf(w).held;
  const out: Target[] = [];
  const isEnemy = (country: string) => {
    const c = d.countries[country];
    return !!c && sideOf(c.mapId) === enemy;
  };
  const cover = coverAt(w, t);
  // Which hiding place a group is in: the regular moves, plus the times its unit moved because it hides.
  const siteOf = (unitId: string, g: number, cls: GroupClass, at = t, c = cover) => siteIndex(w.seed, unitId, g, cls, at) + 100_000 * movesOf(w.seed, c.get(unitId), unitId, g);
  const before = t - RECON_RULES.tickS;
  const coverBefore = moves ? coverAt(w, before) : null;
  const cameFrom = (unitId: string, g: number, k: number, b: DBase, cls: GroupClass): { from?: LatLon } => {
    const was = coverBefore ? siteOf(unitId, g, cls, before, coverBefore) : k;
    return was === k ? {} : { from: sitePos(w.seed, unitId, g, was, b, cls, held) };
  };
  const occupied = occupiedBases(d);
  for (const b of Object.values(d.bases)) if (isEnemy(b.country) && canBeThere(d, b, occupied)) out.push(baseTarget(d, b, t));
  for (const u of Object.values(d.units)) {
    if (u.move || !isEnemy(u.country)) continue;
    const cls = groupClassOf(u);
    if (!cls) continue;
    const b = d.bases[u.base];
    if (!b || b.atSea || b.move) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const sizes = groupSizes(u, w.losses);
    sizes.forEach((count, g) => {
      if (count < 1) return;
      const k = siteOf(u.id, g, cls);
      const id = `grp:${u.id}#${g}`;
      // A battery that switched its radar off to escape anti-radar missiles neither emits nor fires.
      const on = cls === "air-defence" && !((w.quiet?.[id] ?? 0) > t);
      out.push({
        id, kind: "group", country: u.country, baseId: b.id, unitId: u.id, equipment: u.equipment, count,
        name: `${e?.name ?? u.equipment} ${cls === "launcher" ? "launchers" : "battery"}`,
        pos: sitePos(w.seed, u.id, g, k, b, cls, held), emits: on, sam: on ? samOf(e) : null, publicSite: false, cls,
        ...(cover.get(u.id)?.covered ? { covered: true } : {}), ...cameFrom(u.id, g, k, b, cls),
      });
    });
  }
  // Dummy launchers, set out around the same bases and moved about like the real ones.
  for (const country of Object.keys(d.countries).sort()) {
    if (!isEnemy(country)) continue;
    for (const { unit, g } of decoysOf(w, country)) {
      const id = `grp:${unit}#${g}`;
      const u = d.units[unit];
      const b = u ? d.bases[u.base] : undefined;
      if (!u || !b || u.move || w.decoysHit?.[id]) continue;
      const count = Math.max(1, groupSizes(u, w.losses).find((n) => n > 0) ?? 1);
      const k = siteOf(u.id, g, "launcher");
      out.push({
        id, kind: "group", country, baseId: b.id, unitId: u.id, equipment: u.equipment, count,
        name: `${EQUIPMENT_BY_ID.get(u.equipment)?.name ?? u.equipment} launchers`,
        pos: sitePos(w.seed, u.id, g, k, b, "launcher", held), emits: false, sam: null, publicSite: false, cls: "launcher", decoy: true,
        ...(cover.get(u.id)?.covered ? { covered: true } : {}), ...cameFrom(u.id, g, k, b, "launcher"),
      });
    }
  }
  return out;
}

/** What is at a base that a photo shows: aircraft, ships, radars. Hidden groups are counted separately. */
function baseContents(w: World, baseId: string): Contact["contents"] {
  const list: NonNullable<Contact["contents"]> = [];
  for (const u of Object.values(w.deployment.units)) {
    if (u.base !== baseId || u.move || u.count < 1 || u.cls === "space") continue;
    if (groupClassOf(u) && !w.deployment.bases[baseId]?.atSea) continue;
    // Nobody can tell from outside which flotilla a few small boats belong to.
    list.push({ name: isFlotilla(u) ? eqName(u.equipment) : u.name, equipment: u.equipment, count: u.count });
  }
  return list;
}

// ------------------------------------------------------------------ weather and daylight

/** Hour of the day on the game clock (0-24). */
export function clockHour(t: number): number {
  return ((t / H) % 24 + 24) % 24;
}

/** Local sun time at a longitude. */
export function solarHour(t: number, lon: number): number {
  return (((clockHour(t) - RECON_RULES.clockUtcOffsetH + lon / 15) % 24) + 24) % 24;
}

export function isDaylight(t: number, lon: number, w: Pick<World, "region"> = {}, lat = 0): boolean {
  const h = solarHour(t, lon);
  const [rise, set] = skyOver(w, lat, lon).daylight ?? RECON_RULES.daylight;
  return h >= rise && h < set;
}

/** Share of a sum 0.6·U + 0.4·V of two uniform numbers that lies below x: turns the blend back into a uniform number. */
function blendCdf(x: number): number {
  const a = 0.6, b = 0.4;
  if (x <= 0) return 0;
  if (x < b) return (x * x) / (2 * a * b);
  if (x < a) return (x - b / 2) / a;
  if (x < 1) return 1 - ((1 - x) * (1 - x)) / (2 * a * b);
  return 1;
}

/**
 * Whether a place is under cloud at a time. Large patches (3 degrees) blended with small ones
 * (1 degree), new every few hours, with the chance of cloud for the latitude from the region's data file.
 */
export function isCloudy(w: Pick<World, "seed" | "region">, lat: number, lon: number, t: number): boolean {
  const seed = w.seed;
  const block = Math.floor(t / (RECON_RULES.weatherBlockH * H));
  const fi = Math.floor(lat), fj = Math.floor(lon);
  const ci = Math.floor(fi / 3), cj = Math.floor(fj / 3);
  const v = 0.6 * roll(seed, "cloud3", block, ci, cj) + 0.4 * roll(seed, "cloud1", block, fi, fj);
  return blendCdf(v) < cloudChance(fi + 0.5, skyOver(w, fi + 0.5, fj + 0.5).clouds);
}

/** Cloudy one-degree squares inside a box, for the map. Weather is public: both sides see it. */
export function cloudCells(w: Pick<World, "seed" | "region">, t: number, box: { s: number; n: number; w: number; e: number }): LatLon[] {
  const out: LatLon[] = [];
  for (let lat = Math.floor(box.s); lat < box.n; lat++) {
    for (let lon = Math.floor(box.w); lon < box.e; lon++) {
      if (isCloudy(w, lat + 0.5, lon + 0.5, t)) out.push({ lat: lat + 0.5, lon: lon + 0.5 });
    }
  }
  return out;
}

// ------------------------------------------------------------------ satellites

/** Pass times of a satellite unit: one every revisitH hours, at a different moment for each fleet. */
export function satellitePasses(w: World, unitId: string, from: number, count: number): number[] {
  const u = w.deployment.units[unitId];
  const e = u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined;
  if (e?.kind !== "satellite") return [];
  const period = Math.round(e.revisitH.value * H);
  const phase = Math.floor(roll(w.seed, "pass", unitId) * period);
  let k = Math.ceil((from - phase) / period);
  const out: number[] = [];
  while (out.length < count) {
    const p = phase + k * period;
    // Passes happen at tick times, so photos are taken at the same moment however the clock is stepped.
    const q = Math.ceil(p / RECON_RULES.tickS) * RECON_RULES.tickS;
    if (q > from) out.push(q);
    k++;
  }
  return out;
}

export interface PassInfo { s: number; daylight: boolean; usable: boolean }

/** The next passes of a satellite over a point, and whether each can take a picture (optical needs daylight). */
export function nextPasses(w: World, unitId: string, point: LatLon, count = 4): PassInfo[] {
  const e = EQUIPMENT_BY_ID.get(w.deployment.units[unitId]?.equipment ?? "");
  const optical = e?.kind === "satellite" && e.blockedByCloud;
  return satellitePasses(w, unitId, w.timeS, count).map((s) => {
    const daylight = isDaylight(s, point.lon, w, point.lat);
    return { s, daylight, usable: !optical || daylight };
  });
}

/** Satellite units the side may use. */
export function satellitesOf(w: World, side: Side, sideOf: SideOf): DUnit[] {
  return Object.values(w.deployment.units)
    .filter((u) => u.cls === "space" && sideOf(u.mapId) === side && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "satellite")
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Asks a satellite for a photo of a point on its next pass that can see it. */
export function requestPhoto(w: World, unitId: string, point: LatLon, sideOf: SideOf): import("./deployment").Outcome<World> {
  const u = w.deployment.units[unitId];
  const e = u ? EQUIPMENT_BY_ID.get(u.equipment) : undefined;
  if (!u || e?.kind !== "satellite") return { ok: false, reason: "Not a satellite." };
  const side = sideOf(u.mapId);
  if (!side) return { ok: false, reason: "That country is not in the war." };
  const intel = w.intel[side];
  const waiting = intel.requests.filter((r) => r.unit === unitId && r.state === "waiting").length;
  const passes = nextPasses(w, unitId, point, 8);
  const first = passes.find((p) => p.usable);
  const id = `P${w.nextId}`;
  const why = first
    ? `${e.name}: next pass that can see it is ${clockText(first.s, w)}${waiting ? ` (${waiting} photo${waiting > 1 ? "s" : ""} queued before it)` : ""}.${e.blockedByCloud ? " Optical: cloud there at that moment spoils the photo." : " Radar: sees through cloud and at night."}`
    : `${e.name}: no daylight pass soon.`;
  const req: PhotoRequest = { id, unit: unitId, point, madeS: w.timeS, state: "waiting", note: why, doneS: null };
  const next = { ...intel, requests: [...intel.requests, req] };
  return { ok: true, why, value: { ...w, nextId: w.nextId + 1, intel: { ...w.intel, [side]: next } } };
}

// ------------------------------------------------------------------ the tick

export function missionEndS(m: Mission): number {
  return m.lost ? Math.min(m.lost.s, m.arriveS[m.arriveS.length - 1]!) : m.arriveS[m.arriveS.length - 1]!;
}

export function airborne(m: Mission, t: number): boolean {
  return m.kind === "flight" && t >= m.leaveS[0]! && t < missionEndS(m);
}

/** A working copy of one side's intelligence, changed during a tick. */
export class Book {
  contacts: Record<string, Contact>;
  log: LogEntry[];
  requests: PhotoRequest[];
  changed = false;
  constructor(i: SideIntel) {
    this.contacts = { ...i.contacts };
    this.log = [...i.log];
    this.requests = [...i.requests];
  }
  note(s: number, text: string) {
    this.log.push({ s, text });
    if (this.log.length > RECON_RULES.logLength) this.log.splice(0, this.log.length - RECON_RULES.logLength);
    this.changed = true;
  }
  done(): SideIntel {
    return { contacts: this.contacts, requests: this.requests, log: this.log };
  }
}

/** Adds a line to a side's intelligence log. */
export function addNote(w: World, side: Side, t: number, text: string): World {
  const book = new Book(w.intel[side]);
  book.note(t, text);
  return { ...w, intel: { ...w.intel, [side]: book.done() } };
}

export interface Sighting {
  level: Level;
  pos: LatLon;
  errorKm: number;
  by: string;
  byCountry?: string;
  how?: SeenHow;
  /** Too coarse to show damage at a base. */
  coarse?: boolean;
  /** Ships followed on radar since the last look: what is known about them still holds. */
  tracked?: true;
  /** What to call it while nobody knows what it is. */
  unnamed?: string;
  /** Seen on film: what was at a base, and its damage, when the picture was taken. */
  asOf?: Pick<FilmFrame, "contents" | "damage">;
}

/** Adds a sighting to how a contact became known, unless it adds nothing (seen again, no better than before). */
function withStep(old: Contact | undefined, x: Sighted, moved: boolean): readonly Sighted[] {
  const list = old?.history ?? [];
  const last = list.at(-1);
  // Two aircraft that saw the same thing at the same moment are one step.
  if (last && last.s === x.s && last.how === x.how && last.errorKm <= x.errorKm) return list;
  if (last && !moved && !x.how && LEVELS.indexOf(x.level) <= LEVELS.indexOf(last.level) && last.errorKm <= x.errorKm) return list;
  return [...list, x].slice(-ISR_RULES.historyLength);
}

const eqName = (id: string | null) => (id ? EQUIPMENT_BY_ID.get(id)?.name ?? id : "");

/** The damage a sharp look at a base shows at time t. */
const damageNow = (w: World, baseId: string, by: string, t: number): DamageSeen => ({ s: t, by, share: w.damage[baseId] ?? 0, repairs: repairsSeen(w, baseId, t) });

/** Records a sighting. Returns "new", "updated" or null when nothing changed. */
export function see(book: Book, w: World, tg: Target, s: Sighting, t: number): "new" | "updated" {
  const old = book.contacts[tg.id];
  const moved = old && !s.tracked ? distanceM(old, s.pos) > (old.errorKm + s.errorKm) * KM + 1000 : false;
  const keep = old && !moved && !old.goneS ? LEVELS.indexOf(old.level) : -1;
  const level = LEVELS[Math.max(keep, LEVELS.indexOf(s.level))]!;
  let name: string;
  if (tg.kind === "base") name = s.unnamed ?? tg.name;
  else if (level === "identified") name = `${tg.name} (${tg.count})`;
  else if (level === "located" && tg.emits) name = `${eqName(tg.equipment)} radar`;
  else if (level === "located" && tg.cls === "launcher") name = tg.name;
  else name = tg.cls === "air-defence" ? "Possible air defence site" : "Possible launcher group";
  const sharper = !old || moved || s.tracked || old.goneS !== null || s.errorKm <= old.errorKm;
  const c: Contact = {
    id: tg.id, kind: tg.kind, country: tg.country, name,
    equipment: level === "suspected" ? old?.equipment ?? null : tg.equipment,
    count: level === "identified" ? tg.count : old?.count ?? null,
    lat: sharper ? s.pos.lat : old!.lat, lon: sharper ? s.pos.lon : old!.lon, errorKm: sharper ? s.errorKm : old!.errorKm,
    firstS: old?.firstS ?? t, seenS: t, by: s.by, ...(s.byCountry ? { byCountry: s.byCountry } : {}), level,
    contents: tg.kind === "base" && s.level === "identified" ? (s.asOf ? s.asOf.contents : baseContents(w, tg.baseId)) : old?.contents ?? null,
    goneS: null, cls: tg.cls, struck: old?.struck ?? null, destroyedS: null,
    history: withStep(old, { s: t, by: s.by, level: s.level, errorKm: s.errorKm, ...(s.how ? { how: s.how } : {}) }, moved || !!old?.goneS),
  };
  const damage = s.asOf ? s.asOf.damage : tg.kind === "base" && s.level === "identified" && !s.coarse ? damageNow(w, tg.baseId, s.by, t) : null;
  if (damage) c.damage = damage;
  else if (old?.damage) c.damage = old.damage;
  const firedS = s.how === "launch" ? t : old?.firedS;
  if (firedS !== undefined) c.firedS = firedS;
  book.contacts[tg.id] = c;
  book.changed = true;
  return old ? "updated" : "new";
}

/** A position near the truth, off by up to errorKm, the same every time for this look. */
export function blur(seed: number, p: LatLon, errorKm: number, ...key: (string | number)[]): LatLon {
  const r = errorKm * Math.sqrt(roll(seed, "blur-r", ...key));
  const a = roll(seed, "blur-a", ...key) * 2 * Math.PI;
  return { lat: p.lat + (r * dsin(a)) / 111.2, lon: p.lon + (r * dcos(a)) / (111.2 * dcos(p.lat * DEG)) };
}

/**
 * Whether this flight or photo sees that a launcher group it just found is a dummy (one roll for each
 * flight or photo). If so, the contact is marked and leaves the map: there is nothing to strike.
 */
function seenThrough(book: Book, w: World, tg: Target, looker: string, t: number, who: string | null, chance: number = COVER_RULES.seeThrough): boolean {
  if (!tg.decoy || roll(w.seed, "dummy", looker, tg.id) >= chance) return false;
  book.contacts[tg.id] = { ...book.contacts[tg.id]!, name: "Dummy launchers", decoy: true, destroyedS: t };
  if (who) book.note(t, `${who} saw that launchers near ${baseName(w, tg)} are dummies. Taken off the map.`);
  return true;
}

/** A look at an area found nothing where we believed a group was: it has moved. `clear` says whether the sensor sees a place at all. */
function checkGone(book: Book, w: World, targets: Target[], center: LatLon, radiusKm: number, t: number, by: string, clear: (p: LatLon) => boolean = () => true) {
  for (const c of Object.values(book.contacts)) {
    if (c.kind !== "group" || c.goneS !== null || c.destroyedS !== null || c.seenS >= t) continue;
    if (distanceM(c, center) > radiusKm * KM || !clear(c)) continue;
    const tg = targets.find((x) => x.id === c.id);
    if (tg && distanceM(tg.pos, c) <= (c.errorKm + 1) * KM) continue;
    book.contacts[c.id] = { ...c, goneS: t };
    book.note(t, `${by}: ${c.name} is no longer where it was seen at ${clockText(c.seenS, w)}. It has moved.`);
  }
}

/**
 * One look by an aircraft or drone. An aircraft with a film camera learns nothing now: what it
 * photographed goes on `film`, by target, until the film is developed.
 */
function look(book: Book, w: World, m: Mission, t: number, targets: Target[], film: (f: FilmFrame) => void) {
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  const sensor = flightSensor(m);
  if (!e || !sensor || (sensor.kind !== "imaging" && sensor.kind !== "sigint") || !highEnough(m, t)) return;
  const pos = missionAt(m, t).position;
  const fitted = fittedOn(m);
  // Receivers that fly along with the cameras or radar (the U-2's signals pods, the Triton's).
  const hearsKm = listeningOf(m.equipment)?.rangeKm.value ?? 0;
  const by = fitted ? `${e.name} (${fitted.short.toLowerCase()})` : e.name;
  for (const tg of targets) {
    const d = distanceM(pos, tg.pos) / KM;
    if (sensor.kind === "sigint") {
      if (d <= sensor.rangeKm) hear(book, w, m, e, tg, t);
      continue;
    }
    if (hearsKm && d <= hearsKm && tg.kind === "group") hear(book, w, m, e, tg, t);
    if (tg.from && fitted?.id !== "film" && follow(book, w, m, e, sensor.rangeKm, pos, tg, t)) continue;
    if (d > sensor.rangeKm) continue;
    // Sea patrol drones look at ships in their own way (seaLook), and at land by radar, or by camera from low down.
    const sea = landSight(m, t, d);
    if (sea && w.deployment.bases[tg.baseId]?.atSea) continue;
    const before = book.contacts[tg.id];
    // Told roughly where to look by another sensor (a launch seen from space, a radio heard): it finds the group sooner.
    const cued = isTip(before, t);
    // Each of the sensors that can be swapped sees in its own way; others see worse under cloud.
    const sight = sea ? (sea === "camera" ? SEA_RULES.lowFind : HIGH_RULES.find.radar) : fitted ? HIGH_RULES.find[fitted.id] * (clearFor(w, fitted.id, tg.pos, t) ? 1 : 0) : isCloudy(w, tg.pos.lat, tg.pos.lon, t) ? RECON_RULES.imagingCloudFactor : 1;
    const p = tg.kind === "base" ? Math.min(1, sight) : RECON_RULES.imagingFind * (cued ? ISR_RULES.cuedFind : 1) * sight;
    if (before?.decoy || roll(w.seed, "look", m.id, tg.id, t) >= p) continue;
    // Under cover: this flight either can make it out in this hiding place, or it cannot, however long it looks.
    const through = Math.max(sea ? (sea === "camera" ? SEA_RULES.lowCover : HIGH_RULES.cover.radar) : fitted ? HIGH_RULES.cover[fitted.id] : COVER_RULES.find, cued ? ISR_RULES.cuedCover : 0);
    if (tg.covered && roll(w.seed, "cover", m.id, tg.id, tg.pos.lat.toFixed(3), tg.pos.lon.toFixed(3)) >= through) continue;
    if (fitted?.id === "film") {
      const base = tg.kind === "base";
      film({ s: t, tg, contents: base ? baseContents(w, tg.baseId) : null, damage: base ? damageNow(w, tg.baseId, by, t) : null });
      continue;
    }
    see(book, w, tg, { level: "identified", pos: tg.pos, errorKm: 0.2, by: sea ? `${e.name} (${sea})` : by, byCountry: m.country }, t);
    if (seenThrough(book, w, tg, sea === "camera" ? `${m.id}-low` : m.id, t, `${e.name} (${m.id})`, sea ? (sea === "camera" ? SEA_RULES.lowDummy : HIGH_RULES.dummy.radar) : fitted ? HIGH_RULES.dummy[fitted.id] : COVER_RULES.seeThrough)) continue;
    const news = describeNews(w, tg, before, book.contacts[tg.id]!);
    if (news) book.note(t, `${e.name} (${m.id}) ${news}`);
  }
  if (sensor.kind === "imaging" && fitted?.id !== "film") checkGone(book, w, targets, pos, sensor.rangeKm, t, e.name, fitted ? (p) => clearFor(w, fitted.id, p, t) : undefined);
}

/** One look by an aircraft's signals receivers at something in their reach: the radars of air defence, and for some the radios of launcher crews. */
function hear(book: Book, w: World, m: Mission, e: Equipment, tg: Target, t: number) {
  const by = e.name;
  const known = book.contacts[tg.id];
  const fresh = known && known.goneS === null && known.seenS > t - H;
  const fromBase = `${Math.round(distanceM(tg.pos, w.deployment.bases[tg.baseId] ?? tg.pos) / KM)} km from ${baseName(w, tg)}`;
  const ew = e.kind === "aircraft" ? e.electronicWarfare : undefined;
  if (weaselKit(m.equipment)) { hts(book, w, m, tg, t, by, fromBase); return; }
  if (tg.kind === "group" && tg.cls === "launcher") {
    // The receivers of jamming aircraft, the U-2 and the Triton also hear launcher crews' radios: a rough position only, worth a closer look by a drone.
    const radios = !!ew || !!listeningOf(m.equipment);
    if (!radios || known || tg.covered || tg.decoy || roll(w.seed, "radio", m.id, tg.id, t) >= EW_RULES.radioFind) return;
    see(book, w, tg, { level: "suspected", pos: blur(w.seed, tg.pos, EW_RULES.radioErrorKm, "radio", m.id, tg.id, t), errorKm: EW_RULES.radioErrorKm, by }, t);
    book.note(t, `${by} (${m.id}) heard radio traffic like a missile launcher crew's about ${fromBase} (within ${EW_RULES.radioErrorKm} km). Send a drone to look.`);
    return;
  }
  if (!tg.emits) return;
  // Jamming aircraft fix radars more closely than signals aircraft, to aim anti-radar missiles.
  const fixKm = ew ? ew.fixKm.value : RECON_RULES.sigintErrorKm;
  if (fresh && distanceM(known, tg.pos) <= known.errorKm * KM && known.errorKm <= fixKm) return;
  const find = ew ? EW_RULES.listenFind : RECON_RULES.sigintFind;
  if (roll(w.seed, "sigint", m.id, tg.id, t) >= find) return;
  const r = see(book, w, tg, { level: "located", pos: blur(w.seed, tg.pos, fixKm, m.id, tg.id, t), errorKm: fixKm, by }, t);
  const danger = tg.sam ? ` It can fire at aircraft up to ${Math.round(tg.sam.rangeKm)} km away.` : "";
  if (r === "new" || known?.goneS || (known && known.errorKm > fixKm)) book.note(t, `${by} (${m.id}) heard a ${eqName(tg.equipment)} radar ${fromBase} (within ${fixKm} km).${danger}`);
}

const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** The film of a flight is developed: what was on it counts from when it was taken, unless something newer is known. */
function develop(book: Book, w: World, m: Mission, t: number) {
  const e = EQUIPMENT_BY_ID.get(m.equipment)!;
  const by = `${e.name} (film)`;
  const frames = Object.values(m.film ?? {}).sort((a, b) => a.s - b.s || a.tg.id.localeCompare(b.tg.id));
  const bases: string[] = [];
  let groups = 0, dummies = 0;
  for (const f of frames) {
    const old = book.contacts[f.tg.id];
    const newer = !!old && Math.max(old.seenS, old.goneS ?? 0, old.destroyedS ?? 0) >= f.s;
    if (!newer) see(book, w, f.tg, { level: "identified", pos: f.tg.pos, errorKm: 0.2, by, byCountry: m.country, asOf: f }, f.s);
    // A dummy stays a dummy, wherever it has been moved since.
    if (f.tg.decoy && !old?.decoy) { if (seenThrough(book, w, f.tg, m.id, t, null, HIGH_RULES.dummy.film)) dummies++; continue; }
    if (newer) continue;
    if (f.tg.kind === "base") bases.push(`${f.tg.name}${f.damage?.share ? ` (${Math.round(f.damage.share * 100)}% hit)` : ""}`);
    else groups++;
  }
  const found = [
    ...(bases.length ? [`what stood at ${list(bases)}`] : []),
    ...(groups ? [`${groups} launcher or air defence ${groups === 1 ? "group" : "groups"} (most will have moved since)`] : []),
    ...(dummies ? [`${dummies} dummy launcher ${dummies === 1 ? "group" : "groups"}, taken off the map`] : []),
  ];
  const span = frames.length ? ` taken ${clockText(frames[0]!.s, w)} to ${clockText(frames.at(-1)!.s, w)}` : "";
  book.note(t, `The film of ${e.name} (${m.id})${span} is developed. ${found.length ? `It shows ${list(found)}.` : "Nothing new on it."}`);
}

/** A fresh, rough fix of a hidden launcher group, worth a closer look: heard on the radio, seen firing from space, or seen driving. */
export function isTip(c: Contact | undefined, t: number): boolean {
  return !!c && c.kind === "group" && c.cls === "launcher" && c.goneS === null && c.destroyedS === null && c.errorKm > 1 && t - c.seenS <= ISR_RULES.tipMin * 60;
}

/**
 * A group has just moved. A drone or spy plane that had it in sight may follow it to its new place,
 * more surely with a radar that sees moving vehicles. Such a radar can also notice a group it did not
 * know of while it drives. Returns whether it did either.
 */
function follow(book: Book, w: World, m: Mission, e: Equipment, rangeKm: number, pos: LatLon, tg: Target, t: number): boolean {
  const from = tg.from!;
  const c = book.contacts[tg.id];
  if (c?.decoy) return false;
  // Another aircraft of the side has just followed it.
  if (c && c.seenS === t && c.goneS === null && c.errorKm <= 1 && distanceM(c, tg.pos) <= (c.errorKm + 1) * KM) return true;
  const fitted = fittedOn(m);
  // An aircraft that swaps its sensors follows vehicles by radar only when the radar is the one on board.
  const radar = (e.kind === "drone" || e.kind === "aircraft") && !!e.movingTargetRadar && (!fitted || fitted.id === "radar");
  const at = `near ${baseName(w, tg)}`;
  const inSight = !!c && c.goneS === null && c.destroyedS === null && c.errorKm <= 1 && t - c.seenS <= ISR_RULES.followFreshMin * 60
    && distanceM(c, from) <= (c.errorKm + 1) * KM && distanceM(pos, from) <= rangeKm * KM;
  if (inSight) {
    if (distanceM(pos, tg.pos) > (rangeKm + ISR_RULES.followKm) * KM) return false;
    // A sea patrol drone sees through cloud by radar; low down, its camera keeps hold of what it has in view.
    const sea = landSight(m, t, distanceM(pos, from) / KM);
    const p = radar || sea === "camera" ? ISR_RULES.followRadar : sea ? ISR_RULES.followCamera : ISR_RULES.followCamera * (isCloudy(w, from.lat, from.lon, t) ? (fitted ? 0 : RECON_RULES.imagingCloudFactor) : 1);
    if (roll(w.seed, "follow", m.id, tg.id, t) >= p) return false;
    see(book, w, tg, { level: c.level, pos: tg.pos, errorKm: 0.2, by: e.name, byCountry: m.country, how: "followed" }, t);
    book.note(t, `${e.name} (${m.id}) followed ${c.name} ${at} ${Math.max(1, Math.round(distanceM(from, tg.pos) / KM))} km to a new place.`);
    return true;
  }
  if (!radar || Math.min(distanceM(pos, from), distanceM(pos, tg.pos)) > rangeKm * KM || roll(w.seed, "moving", m.id, tg.id, t) >= ISR_RULES.noticeMoving) return false;
  const errorKm = ISR_RULES.movingErrorKm;
  const r = see(book, w, tg, { level: "suspected", pos: blur(w.seed, tg.pos, errorKm, "moving", m.id, tg.id, t), errorKm, by: e.name, byCountry: m.country, how: "moving" }, t);
  const what = tg.cls === "air-defence" ? "an air defence battery" : "missile launchers";
  if (r === "new" || c?.goneS || (c && t - c.seenS > H)) book.note(t, `${e.name} (${m.id}) saw vehicles driving ${at} on its radar, perhaps ${what}.`);
  return true;
}

/**
 * One look by a Wild Weasel's HTS pod (weasel.ts): it hears air defence radars that are on and fixes
 * them, roughly at first when alone, closer with every new bearing, at once to weapon grade with a
 * second aircraft sharing bearings over Link 16.
 */
function hts(book: Book, w: World, m: Mission, tg: Target, t: number, by: string, fromBase: string) {
  if (tg.kind !== "group" || tg.cls !== "air-defence" || !tg.emits) return;
  const known = book.contacts[tg.id];
  const fix = htsFix(w, m, tg, t, known);
  if (!fix || roll(w.seed, "hts", m.id, tg.id, t) >= WEASEL_RULES.hear) return;
  // Heard again with nothing closer: the fix is kept fresh, nothing to tell.
  if (fix.before !== null && fix.errorKm >= fix.before) {
    book.contacts[tg.id] = { ...known!, seenS: t };
    book.changed = true;
    return;
  }
  see(book, w, tg, { level: "located", pos: blur(w.seed, tg.pos, fix.errorKm, "hts", m.id, tg.id, t), errorKm: fix.errorKm, by, byCountry: m.country }, t);
  const radar = `${eqName(tg.equipment)} radar`;
  const grade = WEASEL_RULES.weaponGradeKm;
  const good = ` Close enough to aim HARMs and GPS bombs at it even if it switches off.`;
  const danger = tg.sam ? ` It can fire at aircraft up to ${Math.round(tg.sam.rangeKm)} km away.` : "";
  const who = fix.partner ? `${by} ${m.id} and ${fix.partner.id} shared bearings over Link 16` : `the ${m.count} aircraft shared bearings over Link 16`;
  if (fix.team) {
    book.note(t, `${by} (${m.id}) heard a ${radar} ${fromBase}: ${who} and fixed it ${fixText(fix.errorKm)}.${good}${fix.before === null ? danger : ""}`);
  } else if (fix.before === null) {
    book.note(t, `${by} (${m.id}) heard a ${radar} ${fromBase}. One aircraft alone: first fix ${fixText(fix.errorKm)}. Each new bearing as it flies on makes it closer; a second aircraft would fix it at once.${danger}`);
  } else if (fix.before > grade && fix.errorKm <= grade) {
    // The steps in between show on the contact (its circle shrinks); the log says when it is good enough.
    book.note(t, `${by} (${m.id}) took more bearings on the ${radar} ${fromBase} as it flew on: fix now ${fixText(fix.errorKm)}.${good}`);
  }
}

/** What is worth telling the player about a sighting: a first look inside a base, or a group found (or found again after it moved). */
function describeNews(w: World, tg: Target, before: Contact | undefined, after: Contact): string | null {
  if (tg.kind === "base") {
    // Struck since the last look: how bad it is now.
    if (after.damage && after.damage.share !== (before?.damage?.share ?? 0)) return `checked the damage at ${tg.name}: ${damageText(after.damage, w)}`;
    if (before?.contents) return null;
    const list = after.contents ?? [];
    return list.length
      ? `looked into ${tg.name}: ${list.map((c) => `${c.count} × ${eqName(c.equipment)}`).join(", ")}.`
      : `looked into ${tg.name}: nothing in the open${w.deployment.bases[tg.baseId]?.kind === "missile" ? "; its launchers have left to hide nearby" : ""}.`;
  }
  if (before && before.goneS === null && before.level === after.level) return null;
  const km = Math.round(distanceM(tg.pos, w.deployment.bases[tg.baseId] ?? tg.pos) / KM);
  return `found ${tg.count} ${tg.name.replace(/ (launchers|battery)$/, (x) => x)} ${km} km from ${baseName(w, tg)}${before?.goneS ? " (it had moved)" : ""}.`;
}

/** A base's name without what stands in brackets behind it. */
export function baseNameOf(w: World, baseId: string): string {
  return w.deployment.bases[baseId]?.name.replace(/ \(.*\)$/, "") ?? baseId;
}

export const baseName = (w: World, tg: Target): string => baseNameOf(w, tg.baseId);

/** Satellite passes in this tick: takes the queued photos it can. */
function passes(book: Book, w: World, side: Side, sideOf: SideOf, t: number, targets: () => Target[]) {
  for (const u of satellitesOf(w, side, sideOf)) {
    const pass = satellitePasses(w, u.id, t - RECON_RULES.tickS, 1)[0];
    if (pass !== t) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment)!;
    if (e.kind !== "satellite") continue;
    const cls = satClass(e);
    let frames = RECON_RULES.framesPerPass;
    // Photos somebody asked for come first, then checks of strikes, then the standing watches.
    const rank = (r: PhotoRequest) => (r.watch ? 2 : r.check ? 1 : 0);
    const queue = book.requests.filter((r) => r.unit === u.id && r.state === "waiting").sort((a, b) => rank(a) - rank(b));
    const taken = new Map<string, PhotoRequest>();
    for (const r of queue) if (frames > 0) taken.set(r.id, shoot(r));
    book.requests = book.requests.map((r) => taken.get(r.id) ?? r);
    function shoot(r: PhotoRequest): PhotoRequest {
      if (e.kind !== "satellite") return r;
      if (e.blockedByCloud && !isDaylight(t, r.point.lon, w, r.point.lat)) {
        return { ...r, note: `Night at the point on the ${clockText(t, w)} pass. Waiting for a daylight pass.` };
      }
      frames--;
      if (e.blockedByCloud && isCloudy(w, r.point.lat, r.point.lon, t)) {
        if (!r.watch) book.note(t, `${e.name} photo${r.check ? ` to check the damage at ${baseNameOf(w, r.check)}` : ""} spoiled by cloud (${clockText(t, w)}). It will try again on the next pass.`);
        return { ...r, note: `Cloud over the point on the ${clockText(t, w)} pass. Trying again on the next pass.` };
      }
      const radius = RECON_RULES.satFrameKm[cls];
      const all = targets();
      const found: string[] = [];
      // For a standing watch only what was not known before is news.
      let news = false;
      for (const tg of all) {
        if (distanceM(r.point, tg.pos) > radius * KM) continue;
        const old = book.contacts[tg.id];
        if (book.contacts[tg.id]?.decoy) continue;
        if (tg.kind === "group" && roll(w.seed, "sat", r.id, tg.id, t) >= RECON_RULES.satFind[cls] * (tg.covered ? COVER_RULES.find : 1)) continue;
        const coarse = cls === "coarse" && tg.kind === "group";
        const res = see(book, w, tg, coarse
          ? { level: "suspected", pos: blur(w.seed, tg.pos, RECON_RULES.coarseErrorKm, r.id, tg.id), errorKm: RECON_RULES.coarseErrorKm, by: e.name }
          : { level: "identified", pos: tg.pos, errorKm: 0.2, by: e.name, byCountry: u.country, ...(cls === "coarse" ? { coarse: true } : {}) }, t);
        const c = book.contacts[tg.id]!;
        if (!coarse && seenThrough(book, w, tg, r.id, t, null)) { found.push("dummy launchers, not real ones"); news = true; continue; }
        const hit = c.damage && c.damage.s === t && c.damage.share > 0 ? `; damage: ${damageText(c.damage, w)}` : "";
        news ||= tg.kind === "base" ? !old?.contents || (!!hit && old.damage?.share !== c.damage!.share) : res === "new" || old!.goneS !== null || old!.level !== c.level || distanceM(old!, c) > (old!.errorKm + 1) * KM;
        found.push(tg.kind === "base" ? `${c.name} (${c.contents?.length ? c.contents.map((x) => `${x.count} × ${eqName(x.equipment)}`).join(", ") : "nothing in the open"}${hit})` : `${c.name}${res === "new" ? ", new" : ""}`);
      }
      checkGone(book, w, all, r.point, radius, t, e.name);
      const text = found.length ? `Photo taken ${clockText(t, w)}: ${found.join(", ")}.` : `Photo taken ${clockText(t, w)}: nothing found within ${radius} km.`;
      if (!r.watch || news) book.note(t, `${e.name}: ${text}`);
      return { ...r, state: "done" as const, doneS: t, note: text };
    }
  }
}

/**
 * Follows the other side's launches back to where they came from: when a radar sees an aircraft or a
 * missile soon after it left, the side knows that base (or ship) is in use (World.sources). Ships at
 * sea are found this way too, and every hour by the coast watch when they are close to its shore.
 * Ships that stay far out and quiet are not found.
 */
export function watchLaunches(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  const sideOfBase = (b: DBase | undefined) => (b ? sideOf(w.deployment.countries[b.country]?.mapId ?? "") : undefined);
  const groups = Object.values(w.deployment.bases).filter((b) => b.atSea);
  const starting = Object.values(w.missions).filter((m) => !m.parent && !m.firedBy && !isTorpedo(m) && t >= m.leaveS[0]! && t < missionEndS(m) && t - m.leaveS[0]! <= RECON_RULES.launchSeenMin * 60);
  const hourly = t % H === 0;
  if (!starting.length && !(hourly && groups.length)) return w;
  for (const side of ["A", "B"] as const) {
    // 1. Launches seen on radar.
    const theirs = starting.filter((m) => m.side === other(side));
    const tracks = theirs.length ? new Set(airPicture(w, side, sideOf, t).map((x) => x.id)) : new Set<string>();
    const seen = new Map<string, Mission>();
    for (const m of theirs) {
      const base = w.deployment.units[m.unit]?.base;
      if (base && tracks.has(m.id) && !seen.has(base)) seen.set(base, m);
    }
    if (seen.size) {
      const none = { A: {}, B: {} };
      world = { ...world, sources: { ...none, ...world.sources, [side]: { ...world.sources?.[side], ...Object.fromEntries([...seen.keys()].map((id) => [id, t])) } } };
    }
    // 2. Ships at sea.
    const own = hourly ? Object.values(w.deployment.bases).filter((b) => !b.atSea && sideOfBase(b) === side) : [];
    const book = new Book(world.intel[side]);
    let targets: Map<string, Target> | null = null;
    for (const g of groups) {
      if (sideOfBase(g) !== other(side)) continue;
      const pos = basePosition(g, t);
      const near = own.map((b) => ({ b, km: distanceM(b, pos) / KM })).filter((x) => x.km <= (isBoatGroup(w.deployment, g.id) ? BOAT_RULES.coastWatchKm : RECON_RULES.coastWatchKm)).sort((x, y) => x.km - y.km)[0];
      const from = seen.get(g.id);
      if (!near && !from) continue;
      targets ??= new Map(enemyTargets(world, side, sideOf, t).map((x) => [x.id, x]));
      const tg = targets.get(`base:${g.id}`);
      if (!tg) continue; // no ship left there
      const old = book.contacts[tg.id];
      const errorKm = RECON_RULES.seaErrorKm;
      // Something with a closer look has them in sight: nothing new.
      if (old && old.goneS === null && old.errorKm < errorKm && t - old.seenS <= SEA_RULES.trackMin * 60) continue;
      see(book, w, tg, { level: "located", pos: blur(w.seed, pos, errorKm, "sea", side, g.id, t), errorKm, by: near ? "Coast watch" : "Radar" }, t);
      if (!old || t - old.seenS > 12 * H) {
        book.note(t, near ? `Coast watch saw ${tg.name} ${Math.round(near.km)} km from ${near.b.name}.` : `Radar followed ${eqName(from!.equipment)} back to ${tg.name} at sea.`);
      }
    }
    if (book.changed) world = { ...world, intel: { ...world.intel, [side]: book.done() } };
  }
  return world;
}

export interface Shot { missionId: string; why: string; target: Target }

/** Enemy air defence fires at the side's reconnaissance flights in range. */
function shots(w: World, side: Side, t: number, targets: Target[], sideOf: SideOf): Shot[] {
  if (t % (RECON_RULES.engageEveryMin * 60) !== 0) return [];
  const out: Shot[] = [];
  // The side's decoys in the air: a battery that tracks them as well has less chance against the real aircraft.
  const lures = decoysUp(w, side, t);
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "flight" || !airborne(m, t)) continue;
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    if (!e || (e.kind !== "aircraft" && e.kind !== "drone")) continue;
    const pos = missionAt(m, t).position;
    const sig = RECON_RULES.signatureFactor[e.signature];
    const height = heightKm(m, t);
    const dodge = dodgeOf(m, height);
    const hidden = hiddenBy(w, m);
    for (const tg of targets) {
      if (!tg.sam || distanceM(pos, tg.pos) >= samReachKm(tg.sam, height, hidden) * KM) continue;
      const jam = jamFactor(w, m, pos, t);
      const lured = decoyNear(lures, tg.pos, tg.sam.rangeKm) ? DECOY_RULES.vsAircraft : 1;
      const p = tg.sam.pk * sig * RECON_RULES.engageShare * jam * lured * dodge;
      const r = roll(w.seed, "shot", m.id, tg.id, t);
      if (r >= p) continue;
      // Before the war air defence fires only at aircraft over its own side's land (prewar.ts).
      if (beforeWar(w) && landOf(w, pos, sideOf) !== other(side)) break;
      out.push({
        missionId: m.id, target: tg,
        why: `Shot down by ${tg.sam.name} near ${baseName(w, tg)} at ${clockText(t, w)}. Chance ${pct(tg.sam.pk)} per missile × ${pct(sig)} for a ${e.signature} radar signature${hidden === "low" ? ` (it flew low, and was seen ${Math.round(distanceM(pos, tg.pos) / KM)} km off)` : ""} × ${pct(RECON_RULES.engageShare)} that a shot is taken${jam < 1 ? ` × ${pct(jam)} for ${jamReason(w, m, pos, t)}` : ""}${lured < 1 ? ` × ${pct(lured)} for the decoys it was also tracking` : ""}${dodge > 1 ? ` × ${pct(dodge)} because it cannot dodge at ${height!.toFixed(1)} km, a few knots from its stall` : ""} = ${pct(p)}. Roll ${Math.round(r * 100)}: hit.`,
      });
      break;
    }
  }
  return out;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Everything that happens at one tick: looks, satellite passes, air defence. */
export function intelTick(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  for (const side of ["A", "B"] as const) {
    const platforms = Object.values(world.missions).filter((m) => m.side === side && airborne(m, t) && sensorOf(EQUIPMENT_BY_ID.get(m.equipment)));
    const sats = satellitesOf(world, side, sideOf).some((u) => satellitePasses(world, u.id, t - RECON_RULES.tickS, 1)[0] === t)
      && world.intel[side].requests.some((r) => r.state === "waiting");
    const reconUp = t % (RECON_RULES.engageEveryMin * 60) === 0 && Object.values(world.missions).some((m) => m.side === side && m.kind === "flight" && airborne(m, t));
    // Film of flights that landed long enough ago.
    const films = Object.values(world.missions).filter((m) => m.side === side && m.film && t >= (filmReadyS(m) ?? Infinity));
    if (!platforms.length && !sats && !reconUp && !films.length) continue;
    let cache: Target[] | null = null;
    const targets = () => (cache ??= enemyTargets(world, side, sideOf, t, platforms.length > 0));
    const book = new Book(world.intel[side]);
    let missions = world.missions;
    for (const m of platforms) {
      const shot: Record<string, FilmFrame> = {};
      look(book, world, m, t, targets(), (f) => { shot[f.tg.id] = f; });
      seaLook(book, world, m, t, targets());
      if (Object.keys(shot).length || (!m.film && fittedOn(m)?.id === "film")) missions = { ...missions, [m.id]: { ...m, film: { ...m.film, ...shot } } };
    }
    if (sats) passes(book, world, side, sideOf, t, targets);
    for (const m of films) {
      develop(book, world, m, t);
      const { film: _film, ...rest } = missions[m.id]!;
      missions = { ...missions, [m.id]: { ...rest, filmDone: t } };
    }
    let units = world.deployment.units;
    let enemyBook: Book | null = null;
    if (reconUp) {
      for (const s of shots(world, side, t, targets(), sideOf)) {
        const m = missions[s.missionId]!;
        const pos = missionAt(m, t).position;
        const u = units[m.unit];
        if (m.count > 1) {
          // One aircraft of the flight is lost; the rest fly on with fewer weapons.
          const e = EQUIPMENT_BY_ID.get(m.equipment);
          const per = m.aim ? Math.round(m.aim.weapons / m.count) : 0;
          const aim = m.aim ? { ...m.aim, weapons: m.aim.weapons - per } : null;
          missions = { ...missions, [m.id]: { ...m, count: m.count - 1, busyUnits: Math.max(0, m.busyUnits - 1), aim, downed: [...(m.downed ?? []), { s: t, why: s.why }] } };
          // A released stand-off salvo already left; only bombs still on board are lost.
          if (u) units = { ...units, [u.id]: { ...u, count: Math.max(0, u.count - 1) } };
          book.note(t, `${m.name}: one ${e?.name ?? "aircraft"} lost. ${s.why}`);
        } else {
          const { film, ...rest } = m;
          missions = { ...missions, [m.id]: { ...rest, lost: { s: t, pos, why: s.why }, freeS: t } };
          if (u) units = { ...units, [u.id]: { ...u, count: Math.max(0, u.count - m.count) } };
          book.note(t, `${m.name} lost${film ? ", and its film with it" : ""}. ${s.why}`);
        }
        // Firing gives the battery away, roughly.
        if (!book.contacts[s.target.id] || book.contacts[s.target.id]!.goneS !== null) {
          see(book, world, s.target, { level: "suspected", pos: blur(world.seed, s.target.pos, RECON_RULES.firedErrorKm, "fired", m.id), errorKm: RECON_RULES.firedErrorKm, by: "Missile launch seen" }, t);
        }
        enemyBook ??= new Book(world.intel[other(side)]);
        enemyBook.note(t, `${s.target.name} near ${baseName(world, s.target)} shot down an enemy ${eqName(m.equipment)}.`);
      }
    }
    if (book.changed || missions !== world.missions || enemyBook) {
      world = {
        ...world, missions, deployment: units === world.deployment.units ? world.deployment : { ...world.deployment, units },
        intel: { ...world.intel, [side]: book.done(), ...(enemyBook ? { [other(side)]: enemyBook.done() } : {}) },
      };
    }
  }
  return world;
}

// ------------------------------------------------------------------ what the screen may show

/** Fixed enemy bases known before the war, plus everything found since. */
export interface KnownBase { baseId: string; contact: Contact | null }

export function knownEnemyBases(w: World, side: Side, sideOf: SideOf): KnownBase[] {
  const out: KnownBase[] = [];
  const intel = w.intel[side];
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || b.fallen || sideOf(c.mapId) !== other(side)) continue; // a base your side has taken is no target
    const contact = intel.contacts[`base:${b.id}`] ?? null;
    if (!b.built && !b.atSea) out.push({ baseId: b.id, contact });
    else if (contact && contact.destroyedS === null && contact.goneS === null) out.push({ baseId: b.id, contact }); // a group of ships we sank is gone
  }
  return out;
}

/** Chance a hidden group is still where it was seen, from how long ago that was. Groups move every relocateH hours at random moments. */
export function stillThere(c: Contact, t: number): number {
  if (c.destroyedS !== null || c.goneS !== null) return 0;
  if (c.kind === "base") return 1;
  // Seen firing, and not seen again since launchers that hide would have moved on.
  const moveOnS = c.firedS === undefined ? null : c.firedS + COVER_RULES.backMin * 60;
  const scoot = moveOnS !== null && t >= moveOnS && c.seenS < moveOnS ? ISR_RULES.scootStay : 1;
  return scoot * Math.max(0, 1 - (t - c.seenS) / (RECON_RULES.relocateH[c.cls ?? "launcher"] * H));
}

/** Something of the enemy's in the air that a radar sees now: what it is, how many fly together, and where it is heading. */
export interface AirTrack {
  id: string;
  pos: LatLon;
  /** Where it will be two minutes later: its course. */
  next: LatLon;
  kind: Mission["kind"];
  /** Catalogue id. Radars tell the type; the warning of each wave names its weapons too. */
  equipment: string;
  count: number;
  /** The radar that sees it. */
  by: string;
}

/**
 * Enemy flights and missiles the side can see now: flying radars see everything in the air in range; ground radars too.
 * `stealthSeen`: the share of the range at which stealth aircraft are seen (for guiding fighters, cap.ts).
 */
export function airPicture(w: World, side: Side, sideOf: SideOf, t: number, stealthSeen = 1): AirTrack[] {
  const eyes: { pos: LatLon; rangeKm: number; ballistic: boolean; by: string }[] = [];
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || !airborne(m, t)) continue;
    const s = sensorOf(EQUIPMENT_BY_ID.get(m.equipment));
    if (s?.kind === "air") eyes.push({ pos: missionAt(m, t).position, rangeKm: s.rangeKm, ballistic: false, by: eqName(m.equipment) });
  }
  for (const u of Object.values(w.deployment.units)) {
    if (u.move || sideOf(u.mapId) !== side) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (!b) continue;
    if (e?.kind === "radar") eyes.push({ pos: basePosition(b, t), rangeKm: e.rangeKm.value, ballistic: true, by: e.name });
    if (e?.kind === "air-defence") eyes.push({ pos: basePosition(b, t), rangeKm: e.radarRangeKm.value, ballistic: true, by: e.name });
  }
  if (!eyes.length) return [];
  const out: AirTrack[] = [];
  for (const m of Object.values(w.missions)) {
    if (m.side === side || t <= m.leaveS[0]! || t >= missionEndS(m) || isTorpedo(m)) continue; // what leaves this very moment is not seen yet, and torpedoes never are
    const pos = missionAt(m, t).position;
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    const ballistic = e?.kind === "missile" && (e.threat === "ballistic" || e.threat === "hypersonic");
    const share = stealthSeen < 1 && e?.kind === "aircraft" && e.signature === "stealth" ? stealthSeen : 1;
    const eye = eyes.find((y) => (!ballistic || y.ballistic) && distanceM(y.pos, pos) <= y.rangeKm * share * KM);
    if (eye) out.push({ id: m.id, pos, next: missionAt(m, Math.min(t + 120, missionEndS(m) - 1)).position, kind: m.kind, equipment: m.equipment, count: m.count, by: eye.by });
  }
  return out;
}

export interface Danger { risk: number; threats: string[] }

/**
 * How likely a planned reconnaissance flight is to be shot down by the enemy air defence the side
 * KNOWS about (its contacts, not the truth), with the same rules as the real thing. With `fromS`,
 * only the part of the route from then on counts (a flight given new orders in the air).
 */
export function knownDanger(w: World, side: Side, m: Mission, fromS = m.leaveS[0]!, sideOf?: SideOf): Danger {
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!e || (e.kind !== "aircraft" && e.kind !== "drone") || m.kind !== "flight") return { risk: 0, threats: [] };
  const sig = RECON_RULES.signatureFactor[e.signature];
  const hidden = hiddenBy(w, m);
  const sams: { c: Contact; sam: NonNullable<Target["sam"]>; p: number; name: string }[] = [];
  for (const c of Object.values(w.intel[side].contacts)) {
    if (c.kind !== "group" || c.goneS !== null || c.destroyedS !== null || !c.equipment) continue;
    const s = samOf(EQUIPMENT_BY_ID.get(c.equipment));
    if (s) sams.push({ c, sam: s, p: s.pk * sig * RECON_RULES.engageShare * selfJamOf(m) * stillThere(c, w.timeS), name: s.name });
  }
  let survive = 1;
  const names = new Set<string>();
  const every = RECON_RULES.engageEveryMin * 60;
  // Before the war nobody fires at an aircraft outside the borders (prewar.ts).
  const safe = beforeWar(w) ? sideOf : undefined;
  for (let t = Math.ceil(Math.max(m.leaveS[0]!, fromS) / every) * every; t < m.arriveS[m.arriveS.length - 1]!; t += every) {
    const pos = missionAt(m, t).position;
    if (safe && landOf(w, pos, safe) !== other(side)) continue;
    const height = heightKm(m, t);
    for (const s of sams) {
      if (distanceM(pos, s.c) >= samReachKm(s.sam, height, hidden) * KM) continue;
      survive *= 1 - Math.min(1, s.p * dodgeOf(m, height));
      names.add(s.name);
    }
  }
  return { risk: 1 - survive, threats: [...names] };
}
