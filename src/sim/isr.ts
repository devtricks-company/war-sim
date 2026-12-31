/**
 * ISR: intelligence, surveillance and reconnaissance working together.
 *
 * recon.ts says what one sensor sees at one moment. This file is what a side does with its sensors:
 *
 * - Surveillance: a standing watch over an area. The side keeps one drone or spy plane over it, sends
 *   the next one so that it arrives before the last one leaves, and photographs the area from space on
 *   every pass. It stays as far back as its sensors allow, does not fly where the air defence the side
 *   knows of would probably shoot it down, and pauses when too many were lost.
 * - Missile launches seen from space: missile-warning satellites see the heat of every ballistic
 *   missile launch and mark the launchers that fired, roughly.
 * - Checking tips: when one sensor finds something rough (a launch seen from space, a radio heard,
 *   vehicles seen driving), a flight on watch nearby goes to look, and drones already there know where
 *   to look. Another aircraft takes over the watch.
 * - Checking strikes: after a strike on a base, the next satellite that can see it takes a photo of the
 *   damage. What the side believes about the base starts from that photo.
 *
 * Launcher groups that drive to a new place can be followed (recon.ts, follow). The same rules hold for
 * both sides. The computer's scouts check tips too; standing watches are for countries a person commands.
 * Everything here is worked out at ticks, from what the side knows, so a war still replays exactly.
 * All numbers are game values; the sensors' figures come from the catalogue.
 */
import { EQUIPMENT_BY_ID, type SeaPatrol } from "../data";
import { distanceM, intermediate, DEG, dcos, dsin } from "./detmath";
import type { DUnit, LatLon, Outcome, Side, SideOf } from "./deployment";
import { busyCount, launch, missionAt, planFlight, planHome, planRetarget, type Mission, type Plan, type World } from "./missions";
import { movesOf } from "./cover";
import { roll } from "./random";
import {
  Book, RECON_RULES, airborne, baseNameOf, blur, enemyTargets, flightSensor, isTip, knownDanger, looksLive, missionEndS, nextPasses, requestPhoto, samOf, satClass, satellitesOf, see, sensorOf,
  type Contact, type DamageSeen, type Danger, type PhotoRequest, type Target,
} from "./recon";
import { stateOfSeen } from "./repair";
import { cruiseKm, hiddenAs, samReachKm } from "./highflight";
import { SEA_RULES, crewedSeaPatrol, listeningOf, overSea, seaPatrolOf, seaSpots, watchLimitH } from "./seapatrol";
import { clockText, type WarClock } from "./prewar";

export const ISR_RULES = {
  /** Radius of a standing watch, km: launchers hide up to 40 km from their base. */
  watchKm: 45,
  /** Watches are looked after this often, minutes. */
  everyMin: 15,
  /** The next aircraft arrives this long before the last one leaves, minutes. */
  overlapMin: 10,
  /** Hours over the area that are tried for a watch, longest first. More than 12 only at sea, for the drones made for it (watchLimitH). */
  stayH: [24, 20, 16, 12, 10, 9, 8, 6, 4, 2] as readonly number[],
  /** How much more a flight that also hears radars and radios is worth, when a watch picks its aircraft. */
  listens: 1.25,
  /** Highest chance of being shot down by air defence the side knows of, for one watch flight. */
  maxRisk: 0.4,
  /** Watch flights keep this far from a place where an aircraft of the side was shot down in the last hours, and pass known air defence with this much room to spare, km. */
  lostKm: 90,
  lostH: 24,
  clearKm: 10,
  /** So many watch flights lost within these hours, and the watch pauses for some hours. */
  losses: 2,
  lossH: 12,
  pauseH: 6,
  /** Most standing watches a side can have. */
  maxWatches: 8,
  /** Areas farther than this from every base of the side are not suggested, km. */
  ideaKm: 1500,
  /** Old photos of a watch are forgotten after this many hours. */
  keepPhotosH: 24,

  /** A rough fix is a tip worth checking for this long, minutes. */
  tipMin: 30,
  /** A flight on watch goes to check a tip this close to its watch, km, if it can be there within this many minutes. */
  tipKm: 150,
  tipReachMin: 45,
  /** Hours it stays over the place, the longest that fuel allows. */
  tipStayH: [3, 2, 1] as readonly number[],
  /** The same tip is checked once in this many hours. */
  tipAgainH: 2,
  /** Told where to look, a drone or spy plane finds a hidden group this many times as fast, and sees more often through its cover. */
  cuedFind: 2,
  cuedCover: 0.7,

  /** A group is followed when it moves only if it was in sight within this many minutes. */
  followFreshMin: 30,
  /** Chance to keep a moving group in sight, with cameras and with a radar that sees moving vehicles. */
  followCamera: 0.6,
  followRadar: 0.85,
  /** How far past its sensor's range the flight can still follow, by shifting its orbit, km. */
  followKm: 20,
  /** Chance that such a radar notices a group it did not know of as it drives, and how closely it places it, km. */
  noticeMoving: 0.5,
  movingErrorKm: 2,

  /** Seen firing from space and not seen again after launchers that hide would have moved: this chance that they are still there. */
  scootStay: 0.4,
  /** Steps kept in the history of a contact. */
  historyLength: 6,
} as const;

const H = 3600;
const KM = 1000;

const eqOf = (id: string) => EQUIPMENT_BY_ID.get(id);
const eqName = (id: string) => eqOf(id)?.name ?? id;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** A standing order to keep an area in sight. */
export interface Watch {
  id: string;
  side: Side;
  at: LatLon;
  name: string;
  sinceS: number;
  /** Why no aircraft can go now, in plain words; null when all is well. */
  problem: string | null;
}

/** The standing ISR orders of both sides. */
export interface IsrState {
  watches: Readonly<Record<string, Watch>>;
  /** Sides that do not want photos of what their strikes did. */
  noChecks?: Readonly<Partial<Record<Side, true>>>;
  /** Tips a flight was sent to check, or that were already in view, and when: "A|grp:...". */
  tips?: Readonly<Record<string, number>>;
}

const NONE: IsrState = { watches: {} };
const isrOf = (w: World): IsrState => w.isr ?? NONE;

export function watchesOf(w: World, side: Side): Watch[] {
  return Object.values(isrOf(w).watches).filter((x) => x.side === side).sort((a, b) => a.sinceS - b.sinceS || a.id.localeCompare(b.id));
}

export const checksOn = (w: World, side: Side): boolean => !isrOf(w).noChecks?.[side];

/** Adds a line to a side's log. */
function say(w: World, side: Side, text: string): World {
  const book = new Book(w.intel[side]);
  book.note(w.timeS, text);
  return { ...w, intel: { ...w.intel, [side]: book.done() } };
}

// ------------------------------------------------------------------ who can look

/** Whether a flight carries cameras or radar that look at the ground and send what they see. */
const looks = (m: Mission) => looksLive(m);

/** Where a scout stays: as far back towards its base as its sensor still lets it see the whole area. */
export function standOff(target: LatLon, base: LatLon, sensorKm: number, seeRoundKm: number): LatLon {
  const D = distanceM(base, target);
  const back = Math.max(0, sensorKm - seeRoundKm) * KM;
  return back > 0 && D > 0 ? intermediate(target, base, Math.min(0.95, back / D)) : target;
}

/** A point some way from another, in a direction. */
function offset(p: LatLon, km: number, turn: number): LatLon {
  const a = turn * 2 * Math.PI;
  return { lat: p.lat + (km * dsin(a)) / 111.2, lon: p.lon + (km * dcos(a)) / (111.2 * dcos(p.lat * DEG)) };
}

/** A drone or spy plane whose sensor is smaller than the area looks at another part of it each time: the middle first, then around it. */
function partOf(at: LatLon, sensorKm: number, n: number): LatLon {
  const free = ISR_RULES.watchKm - sensorKm;
  const k = n % 4;
  return free <= 0 || k === 0 ? at : offset(at, free, (k - 1) / 3);
}

/** The aircraft that can look at a place soonest, where it would stay and for how long; or why none can go. For planning a single look. */
export function bestLooker(w: World, side: Side, at: LatLon, sideOf: SideOf): { unit: string; target: LatLon; loiterH: number } | string {
  let best: { unit: string; target: LatLon; loiterH: number; s: number } | null = null;
  let reason = "None of your drones or spy planes is ready now.";
  for (const u of Object.values(w.deployment.units).sort((a, b) => a.id.localeCompare(b.id))) {
    const s = sensorOf(eqOf(u.equipment));
    const b = w.deployment.bases[u.base];
    if (s?.kind !== "imaging" || !b || sideOf(u.mapId) !== side || w.ai.includes(u.country) || u.move || u.count - busyCount(w, u.id) < 1) continue;
    // A large aircraft with a crew that patrols the sea is not sent over enemy land.
    if (crewedSeaPatrol(u.equipment) && !overSea(at)) continue;
    const target = standOff(at, b, s.rangeKm, Math.max(5, s.rangeKm * 0.3));
    for (const loiterH of ISR_RULES.tipStayH) {
      const r = planFlight(w, { unit: u.id, count: 1, task: "recon", target, loiterH }, sideOf);
      if (!r.ok) { reason = r.reason; continue; }
      const m = r.value.missions[0]!;
      const there = m.arriveS[m.targetIndex]!;
      if (knownDanger(w, side, m, undefined, sideOf).risk > ISR_RULES.maxRisk) { reason = "Air defence you know of would probably shoot the aircraft down there."; continue; }
      if (!best || there < best.s) best = { unit: u.id, target, loiterH, s: there };
      break;
    }
  }
  return best ? { unit: best.unit, target: best.target, loiterH: best.loiterH } : reason;
}

/** A circle that watch flights go round: the reach of air defence the side knows of, or the surroundings of a place where an aircraft was shot down. */
interface Hazard { at: LatLon; km: number }

const recentLosses = (w: World, side: Side): LatLon[] =>
  Object.values(w.missions).filter((m) => m.side === side && m.kind === "flight" && m.lost && m.lost.s > w.timeS - ISR_RULES.lostH * H).map((m) => m.lost!.pos);

/** The chance of losing a watch flight, from what the side knows: the batteries it found, and the places where aircraft were shot down. */
function flightDanger(w: World, side: Side, m: Mission, losses: readonly LatLon[], sideOf: SideOf): Danger {
  const d = knownDanger(w, side, m, undefined, sideOf);
  const near = losses.some((p) => m.waypoints.some((to, i) => i > 0 && passKm(m.waypoints[i - 1]!, to, p) < ISR_RULES.lostKm));
  return near ? { risk: 1, threats: d.threats.length ? d.threats : ["the air defence that shot one down before"] } : d;
}

/** How close a straight leg comes to a point, km. Good enough within a theatre. */
function passKm(from: LatLon, to: LatLon, p: LatLon): number {
  const kx = 111.2 * dcos(p.lat * DEG), ky = 111.2;
  const ax = (from.lon - p.lon) * kx, ay = (from.lat - p.lat) * ky, dx = (to.lon - from.lon) * kx, dy = (to.lat - from.lat) * ky;
  const len = dx * dx + dy * dy;
  const f = len > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len)) : 0;
  return Math.sqrt((ax + f * dx) ** 2 + (ay + f * dy) ** 2);
}

/** Turning points that lead round what makes the straight way dangerous: on either side of each circle the line crosses, the nearest first. */
function waysRound(w: World, side: Side, country: string, equipment: string, from: LatLon, to: LatLon, losses: readonly LatLon[]): LatLon[] {
  const hidden = hiddenAs(w, country, equipment);
  const hazards: Hazard[] = losses.map((at) => ({ at, km: ISR_RULES.lostKm }));
  for (const c of Object.values(w.intel[side].contacts)) {
    if (c.kind !== "group" || c.cls !== "air-defence" || c.goneS !== null || c.destroyedS !== null || !c.equipment) continue;
    const sam = samOf(eqOf(c.equipment));
    const km = sam ? samReachKm(sam, cruiseKm(equipment), hidden) : 0;
    if (km > 0) hazards.push({ at: { lat: c.lat, lon: c.lon }, km });
  }
  const mid = { lat: (from.lat + to.lat) / 2, lon: (from.lon + to.lon) / 2 };
  const kx = 111.2 * dcos(mid.lat * DEG), ky = 111.2;
  const dx = (to.lon - from.lon) * kx, dy = (to.lat - from.lat) * ky, len = Math.sqrt(dx * dx + dy * dy);
  if (len <= 0) return [];
  return hazards.filter((h) => passKm(from, to, h.at) < h.km).flatMap((h) => [1, -1].map((s) => {
    // Past the circle at right angles to the line, with room for the legs that cut the corner.
    const off = s * (h.km + ISR_RULES.clearKm) * 1.25;
    return { lat: h.at.lat + (off * dx) / len / ky, lon: h.at.lon - (off * dy) / len / kx };
  })).sort((a, b) => distanceM(from, a) + distanceM(a, to) - distanceM(from, b) - distanceM(b, to));
}

/** How far around its middle a watch sees, km: over land ISR_RULES.watchKm, at sea as far as the best sea patrol type finds ships. */
export function watchRadiusKm(x: Watch): number {
  if (!overSea(x.at)) return ISR_RULES.watchKm;
  return Math.max(ISR_RULES.watchKm, ...[...EQUIPMENT_BY_ID.keys()].map((id) => seaPatrolOf(id)?.radar.shipKm.value ?? 0));
}

interface Pick { plan: Plan; flight: Mission; score: number }

/** The best aircraft for a watch: sees most of the area, stays longest, is there soonest. Or why none can go. */
function bestFlight(w: World, x: Watch, turn: number, sideOf: SideOf): Pick | string {
  let best: Pick | null = null;
  let risky: string[] | null = null;
  let short: string | null = null;
  const losses = recentLosses(w, x.side);
  let any = false, free = false;
  const atSea = overSea(x.at);
  for (const u of Object.values(w.deployment.units).sort((a, b) => a.id.localeCompare(b.id))) {
    const e = eqOf(u.equipment);
    const s = sensorOf(e);
    const b = w.deployment.bases[u.base];
    if (s?.kind !== "imaging" || !b || (e?.kind !== "aircraft" && e?.kind !== "drone")) continue;
    if (sideOf(u.mapId) !== x.side || w.ai.includes(u.country) || u.count < 1) continue;
    // Drones and aircraft that patrol the sea keep watches at sea, and only those: over land the others see more.
    if (atSea !== !!seaPatrolOf(u.equipment)) continue;
    any = true;
    if (u.move || u.count - busyCount(w, u.id) < 1) continue;
    free = true;
    const target = atSea ? x.at : standOff(partOf(x.at, s.rangeKm, turn), b, s.rangeKm, ISR_RULES.watchKm);
    for (const loiterH of ISR_RULES.stayH) {
      if (loiterH > watchLimitH(u.equipment)) continue;
      const order = { unit: u.id, count: 1, task: "recon" as const, target, loiterH };
      let r = planFlight(w, order, sideOf);
      if (!r.ok) { short ??= r.reason; continue; }
      let d = flightDanger(w, x.side, r.value.missions[0]!, losses, sideOf);
      if (d.risk > ISR_RULES.maxRisk) {
        // Not straight there: round the air defence, if the fuel allows.
        for (const via of waysRound(w, x.side, u.country, u.equipment, b, target, losses)) {
          const round = planFlight(w, { ...order, via }, sideOf);
          const danger = round.ok ? flightDanger(w, x.side, round.value.missions[0]!, losses, sideOf) : d;
          if (round.ok && danger.risk <= ISR_RULES.maxRisk) { r = round; d = danger; break; }
        }
      }
      if (d.risk > ISR_RULES.maxRisk) { risky ??= d.threats; continue; }
      const m = r.value.missions[0]!;
      const seen = Math.min(1, s.rangeKm / ISR_RULES.watchKm) ** 2;
      // An aircraft that also listens finds radars nobody knew of, for the flights after it.
      const score = (seen * (listeningOf(u.equipment) ? ISR_RULES.listens : 1) * (1 - d.risk) * Math.sqrt(loiterH)) / (1 + (m.arriveS[m.targetIndex]! - w.timeS) / H);
      if (!best || score > best.score) best = { plan: r.value, flight: m, score };
      break;
    }
  }
  if (best) return best;
  if (!any) return atSea ? "Your countries have no drones or aircraft that patrol the sea." : "Your countries have no drones or spy planes with cameras.";
  if (risky) return `Too dangerous: ${list(risky)} would probably shoot the aircraft down. Strike the air defence first.`;
  return free && short ? short : "All drones and spy planes are away or being prepared. The next one free goes.";
}

/** The flights of a watch that are over the area or on their way to it. */
export function watchFlights(w: World, id: string): Mission[] {
  return Object.values(w.missions)
    .filter((m) => m.watch === id && !m.checking && !m.cancelled && !m.lost && m.leaveS[m.targetIndex]! > w.timeS)
    .sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]!);
}

/** Changes a watch's `problem`, if it is news. */
function withProblem(w: World, x: Watch, problem: string | null): World {
  if (x.problem === problem) return w;
  const isr = isrOf(w);
  return { ...w, isr: { ...isr, watches: { ...isr.watches, [x.id]: { ...x, problem } } } };
}

/** Looks after one watch: sends the next aircraft when it is time, and asks for photos from space. */
function serve(w0: World, id: string, sideOf: SideOf): World {
  const x = isrOf(w0).watches[id]!;
  const w = askPhotos(w0, x, sideOf);
  const t = w.timeS;
  const all = Object.values(w.missions).filter((m) => m.watch === id);
  const lost = all.filter((m) => m.lost && m.lost.s > t - ISR_RULES.lossH * H).map((m) => m.lost!.s);
  const pausedTo = lost.length >= ISR_RULES.losses ? Math.max(...lost) + ISR_RULES.pauseH * H : 0;
  if (pausedTo > t) return withProblem(w, x, `${lost.length} aircraft were shot down here in the last ${ISR_RULES.lossH} hours. No new ones go before ${clockText(pausedTo, w)}.`);
  const now = watchFlights(w, id);
  const coveredTo = now.length ? Math.max(...now.map((m) => m.leaveS[m.targetIndex]!)) : null;
  // Nothing takes longer than this to get ready and fly there.
  if (coveredTo !== null && coveredTo - t > 8 * H) return withProblem(w, x, null);
  const pick = bestFlight(w, x, all.length, sideOf);
  if (typeof pick === "string") return withProblem(w, x, coveredTo !== null && coveredTo - t > 2 * H ? null : pick);
  let plan = pick.plan;
  if (coveredTo !== null) {
    const tot = coveredTo - ISR_RULES.overlapMin * 60;
    // Leaving at the next look at this watch is early enough.
    if (pick.flight.arriveS[pick.flight.targetIndex]! + (ISR_RULES.everyMin + 1) * 60 <= tot) return withProblem(w, x, null);
    const m = pick.flight;
    const via = !m.tanker && m.targetIndex === 2 ? { via: m.waypoints[1]! } : {};
    const r = planFlight(w, { unit: m.unit, count: 1, task: "recon", target: m.waypoints[m.targetIndex]!, loiterH: (m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!) / H, tot, ...via }, sideOf);
    if (r.ok) plan = r.value;
  }
  const missions = plan.missions.map((m) => (m.kind === "flight" ? { ...m, watch: id, name: m.name.replace(/^\w+/, "Watch") } : m));
  return withProblem(launch(w, { ...plan, missions }), x, null);
}

/** Asks every satellite of the side's people-run countries for a photo of the area on its next pass. */
function askPhotos(w: World, x: Watch, sideOf: SideOf): World {
  const intel = w.intel[x.side];
  const old = w.timeS - ISR_RULES.keepPhotosH * H;
  let requests: readonly PhotoRequest[] = intel.requests.filter((r) => r.watch !== x.id || r.state === "waiting" || (r.doneS ?? 0) > old);
  let nextId = w.nextId;
  for (const u of satellitesOf(w, x.side, sideOf)) {
    if (w.ai.includes(u.country) || requests.some((r) => r.watch === x.id && r.unit === u.id && r.state === "waiting")) continue;
    const point = photoPoint(w, x, requests, u.id);
    requests = [...requests, { id: `P${nextId++}`, unit: u.id, point, madeS: w.timeS, state: "waiting", note: `${eqName(u.equipment)}: on its next pass, for the watch over ${x.name}.`, doneS: null, watch: x.id }];
  }
  if (nextId === w.nextId && requests.length === intel.requests.length) return w;
  return { ...w, nextId, intel: { ...w.intel, [x.side]: { ...intel, requests } } };
}

/** Where in the area a photo is worth most: a rough contact not photographed yet, else the middle first and then all round it. */
function photoPoint(w: World, x: Watch, requests: readonly PhotoRequest[], unit: string): LatLon {
  const mine = requests.filter((r) => r.watch === x.id);
  const rough = Object.values(w.intel[x.side].contacts)
    .filter((c) => c.kind === "group" && c.goneS === null && c.destroyedS === null && c.errorKm > 1 && distanceM(c, x.at) <= ISR_RULES.watchKm * KM && !mine.some((r) => distanceM(r.point, c) < 5 * KM))
    .sort((a, b) => b.seenS - a.seenS || a.id.localeCompare(b.id))[0];
  if (rough) return { lat: rough.lat, lon: rough.lon };
  if (!mine.length) return x.at;
  return offset(x.at, ISR_RULES.watchKm * 0.8 * Math.sqrt(roll(w.seed, "aim-r", x.id, unit, w.timeS)), roll(w.seed, "aim-a", x.id, unit, w.timeS));
}

// ------------------------------------------------------------------ orders

export interface WatchOrder { at: LatLon; name: string }

/** "an MQ-4C Triton", "a U-2S". */
const anA = (name: string) => `${/^([AEFHILMNORSX](?![a-z])|[AEIO][a-z])/.test(name) ? "an" : "a"} ${name}`;

/** Starts a standing watch. The first aircraft gets ready at once. */
export function orderWatch(w: World, side: Side, o: WatchOrder, sideOf: SideOf): Outcome<World> {
  const mine = watchesOf(w, side);
  if (mine.length >= ISR_RULES.maxWatches) return { ok: false, reason: `You already watch ${mine.length} areas, the most your staff can handle. Stop one first.` };
  const near = mine.find((x) => distanceM(x.at, o.at) < (ISR_RULES.watchKm / 2) * KM);
  if (near) return { ok: false, reason: `Your watch over ${near.name} already covers this place.` };
  const id = `W${w.nextId}`;
  const isr = isrOf(w);
  const x: Watch = { id, side, at: { lat: o.at.lat, lon: o.at.lon }, name: o.name, sinceS: w.timeS, problem: null };
  const world = serve({ ...w, nextId: w.nextId + 1, isr: { ...isr, watches: { ...isr.watches, [id]: x } } }, id, sideOf);
  const first = watchFlights(world, id)[0];
  const why = first
    ? `Watching ${o.name}: ${anA(eqName(first.equipment))} is there at ${clockText(first.arriveS[first.targetIndex]!, w)}, and the next one takes over before it leaves.`
    : `Watching ${o.name}. ${isrOf(world).watches[id]!.problem ?? ""}`.trim();
  return { ok: true, value: say(world, side, why), why };
}

/** Ends a standing watch: its aircraft fly home, and photos not taken yet are called off. */
export function orderUnwatch(w: World, id: string): Outcome<World> {
  const isr = isrOf(w);
  const x = isr.watches[id];
  if (!x) return { ok: false, reason: "That watch has already ended." };
  const { [id]: _gone, ...watches } = isr.watches;
  const missions = { ...w.missions };
  let home = 0;
  for (const m of Object.values(w.missions)) {
    if (m.watch !== id) continue;
    const r = m.cancelled ? null : planHome({ ...w, missions }, m.id, `The watch over ${x.name} ended.`);
    if (!r?.ok) continue;
    for (const h of r.value) missions[h.id] = h;
    home++;
  }
  const intel = w.intel[x.side];
  const requests = intel.requests.filter((r) => r.watch !== id || r.state === "done");
  const why = `The watch over ${x.name} ended.${home ? ` ${home} aircraft ${home === 1 ? "goes" : "go"} home.` : ""}`;
  return { ok: true, why, value: { ...w, missions, isr: { ...isr, watches }, intel: { ...w.intel, [x.side]: { ...intel, requests } } } };
}

/** Whether satellites photograph what the side's strikes did, on their own. */
export function orderChecks(w: World, side: Side, on: boolean): Outcome<World> {
  if (checksOn(w, side) === on) return { ok: false, reason: on ? "Satellites already check your strikes." : "Satellites already leave that to you." };
  const isr = isrOf(w);
  const { [side]: _off, ...rest } = isr.noChecks ?? {};
  const why = on ? "After each strike on a base, the next satellite that can see it takes a photo of the damage." : "Satellites no longer check your strikes on their own.";
  return { ok: true, why, value: { ...w, isr: { ...isr, noChecks: on ? rest : { ...rest, [side]: true } } } };
}

/** A flight the player gave other orders no longer serves its watch or standing patrol. */
export function leaveWatch(w: World, missionId: string): World {
  const m = w.missions[missionId];
  if (!m?.watch && !m?.cap) return w;
  const { watch: _w, checking: _c, cap: _p, ...rest } = m;
  return { ...w, missions: { ...w.missions, [m.id]: rest } };
}

// ------------------------------------------------------------------ launches seen from space

/** The side's missile-warning satellites, if it has any. */
export function warningSatellite(w: World, side: Side, sideOf: SideOf): DUnit | undefined {
  return Object.values(w.deployment.units)
    .filter((u) => u.cls === "space" && u.count > 0 && sideOf(u.mapId) === side && eqOf(u.equipment)?.kind === "warning-satellite")
    .sort((a, b) => a.id.localeCompare(b.id))[0];
}

/** The groups of a unit that took part in a launch: the same ones that move to new places afterwards when the unit hides (cover.ts). At least one. */
function groupsThatFired(w: World, m: Mission, groups: readonly Target[]): Target[] {
  const share = m.unitShare ?? 1;
  const g = (x: Target) => Number(x.id.split("#")[1]);
  const at = (x: Target) => roll(w.seed, "moved", m.unit, g(x), m.id);
  const fired = groups.filter((x) => movesOf(w.seed, { covered: false, moves: 0, launches: [{ id: m.id, share }] }, m.unit, g(x)) > 0);
  return fired.length ? fired : [...groups].sort((a, b) => at(a) - at(b)).slice(0, 1);
}

/** Missile-warning satellites see the heat of ballistic missiles launched since the last tick, and mark the launchers that fired. */
function launchesFromSpace(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  const from = t - RECON_RULES.tickS;
  for (const side of ["A", "B"] as const) {
    const fired = Object.values(w.missions).filter((m) => {
      if (m.side !== other(side) || m.kind !== "missile" || m.parent || m.cancelled || m.leaveS[0]! < from || m.leaveS[0]! >= t) return false;
      const e = eqOf(m.equipment);
      return e?.kind === "missile" && (e.threat === "ballistic" || e.threat === "hypersonic") && w.deployment.units[m.unit]?.cls === "launcher";
    });
    const sat = fired.length ? warningSatellite(w, side, sideOf) : undefined;
    const e = sat ? eqOf(sat.equipment) : undefined;
    if (!sat || e?.kind !== "warning-satellite") continue;
    const errorKm = e.launchFixKm.value;
    const targets = enemyTargets(world, side, sideOf, t).filter((x) => x.kind === "group" && x.cls === "launcher" && !x.decoy);
    const book = new Book(world.intel[side]);
    const byBase = new Map<string, { missiles: Map<string, number>; groups: Set<string> }>();
    for (const m of fired) {
      const baseId = w.deployment.units[m.unit]!.base;
      const entry = byBase.get(baseId) ?? { missiles: new Map<string, number>(), groups: new Set<string>() };
      entry.missiles.set(m.equipment, (entry.missiles.get(m.equipment) ?? 0) + m.count);
      for (const tg of groupsThatFired(w, m, targets.filter((x) => x.unitId === m.unit))) {
        if (entry.groups.has(tg.id)) continue;
        see(book, w, tg, { level: "located", pos: blur(w.seed, tg.pos, errorKm, "heat", m.id, tg.id), errorKm, by: e.name, byCountry: sat.country, how: "launch" }, t);
        entry.groups.add(tg.id);
      }
      byBase.set(baseId, entry);
    }
    for (const [baseId, x] of byBase) {
      const n = x.groups.size;
      book.note(t, `Launch seen from space near ${baseNameOf(w, baseId)}: ${list([...x.missiles].map(([id, c]) => `${c} × ${eqName(id)}`))}. ${n} launcher ${n === 1 ? "group" : "groups"} marked, within ${errorKm} km. They often move on within half an hour.`);
    }
    const none = { A: {}, B: {} };
    world = {
      ...world, intel: { ...world.intel, [side]: book.done() },
      sources: { ...none, ...world.sources, [side]: { ...world.sources?.[side], ...Object.fromEntries([...byBase.keys()].map((id) => [id, t])) } },
    };
  }
  return world;
}

// ------------------------------------------------------------------ checking strikes

/** What a look at a struck base showed, in words. */
export function damageText(d: DamageSeen, w: WarClock): string {
  const share = Math.round(d.share * 100);
  if (share <= 0) return "no damage seen.";
  const s = stateOfSeen(d.repairs, d.s);
  const work = s.parts.length
    ? s.closedUntilS !== null
      ? ` Closed: ${list(s.parts.filter((p) => p.closedUntilS !== null).map((p) => p.name.toLowerCase()))}, perhaps until ${clockText(s.closedUntilS, w)}.`
      : ` Open, but still repairing: ${list(s.parts.map((p) => p.name.toLowerCase()))}.`
    : " Everything it needs works again.";
  return `about ${share}% of the base hit.${work}`;
}

/** After a strike on a base, asks the satellite that can see it soonest for a photo of the damage. */
function checkStrikes(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  const hit = new Map<string, { side: Side; baseId: string }>();
  for (const m of Object.values(w.missions)) {
    const at = m.arriveS[m.targetIndex]!;
    if (at > t || at <= t - RECON_RULES.tickS || !m.report?.baseId || !m.report.parts.length || m.report.hits < 1) continue;
    hit.set(`${m.side}|${m.report.baseId}`, { side: m.side, baseId: m.report.baseId });
  }
  for (const { side, baseId } of hit.values()) {
    const b = w.deployment.bases[baseId];
    if (!b || b.atSea || !checksOn(w, side) || world.intel[side].requests.some((r) => r.check === baseId && r.state === "waiting")) continue;
    const point = { lat: b.lat, lon: b.lon };
    const sat = satellitesOf(world, side, sideOf).flatMap((u) => {
      if (satClass(eqOf(u.equipment)!) === "coarse") return [];
      const pass = nextPasses(world, u.id, point, 8).find((p) => p.usable);
      return pass ? [{ u, s: pass.s }] : [];
    }).sort((x, y) => x.s - y.s || x.u.id.localeCompare(y.u.id))[0];
    const r = sat ? requestPhoto(world, sat.u.id, point, sideOf) : null;
    if (!r?.ok) continue;
    const intel = r.value.intel[side];
    const requests = intel.requests.map((q, i) => (i === intel.requests.length - 1 ? { ...q, check: baseId } : q));
    world = { ...r.value, intel: { ...r.value.intel, [side]: { ...intel, requests } } };
  }
  return world;
}

// ------------------------------------------------------------------ checking tips

/** Fresh, rough fixes of launchers that a closer look would settle, newest first. */
export function tipsOf(w: World, side: Side, t = w.timeS): Contact[] {
  return Object.values(w.intel[side].contacts).filter((c) => isTip(c, t)).sort((a, b) => b.seenS - a.seenS || a.id.localeCompare(b.id));
}

/** A flight that is free to leave its place and look at a tip: on a standing watch over land, or a scout of the computer. Never one the player sent. */
const canCheck = (w: World, m: Mission, t: number) =>
  !m.checking && !m.cancelled && !seaPatrolOf(m.equipment) && m.task === "recon" && looks(m) && airborne(m, t) && missionAt(m, t).status !== "returning" && (!!m.watch || w.ai.includes(m.country));

/** Worth leaving a watch for: launchers seen firing, or heard on the radio. Vehicles seen driving are already in view of a radar. */
const worthLeaving = (c: Contact) => c.history?.at(-1)?.how !== "moving";

/** Sends flights on watch to look at tips nearby that no one has in view. */
function checkTips(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  for (const side of ["A", "B"] as const) {
    const done = isrOf(world).tips ?? {};
    const fresh = tipsOf(world, side, t).filter((c) => worthLeaving(c) && (done[`${side}|${c.id}`] ?? -Infinity) <= t - ISR_RULES.tipAgainH * H);
    if (!fresh.length) continue;
    const looking = Object.values(world.missions).filter((m) => m.side === side && m.kind === "flight" && looks(m) && airborne(m, t));
    if (!looking.length) continue;
    const marks: Record<string, number> = {};
    for (const c of fresh) {
      const key = `${side}|${c.id}`;
      const range = (m: Mission) => flightSensor(m)!.rangeKm;
      if (looking.some((m) => distanceM(missionAt(m, t).position, c) <= range(m) * KM)) { marks[key] = t; continue; }
      const options = looking.filter((m) => canCheck(world, world.missions[m.id]!, t)).flatMap((m) => {
        const e = eqOf(m.equipment);
        const pos = missionAt(m, t).position;
        const d = distanceM(pos, c);
        if (d > (ISR_RULES.tipKm + ISR_RULES.watchKm) * KM || (e?.kind !== "aircraft" && e?.kind !== "drone")) return [];
        if (m.watch && Object.values(world.missions).some((x) => x.watch === m.watch && x.checking && t < missionEndS(x))) return [];
        // Close enough to see all of the area the fix leaves open.
        const to = standOff(c, pos, range(m), Math.max(c.errorKm + 2, range(m) * 0.3));
        const min = distanceM(pos, to) / KM / (e.cruiseSpeedKmh.value / 60);
        return min <= ISR_RULES.tipReachMin ? [{ m, to, min }] : [];
      }).sort((a, b) => a.min - b.min || a.m.id.localeCompare(b.m.id));
      for (const { m, to, min } of options) {
        const plan = ISR_RULES.tipStayH.map((loiterH) => planRetarget(world, { mission: m.id, target: to, loiterH })).find((r) => r.ok);
        if (!plan?.ok || knownDanger(world, side, plan.value.missions[0]!, t, sideOf).risk > ISR_RULES.maxRisk) continue;
        const missions = { ...world.missions };
        for (const x of plan.value.missions) missions[x.id] = x.id === m.id ? { ...x, checking: c.id } : x;
        world = { ...world, missions };
        const x = m.watch ? isrOf(world).watches[m.watch] : undefined;
        world = say(world, side, `${eqName(m.equipment)} (${m.id}) ${x ? `leaves its watch over ${x.name}` : "changes course"} to look at ${c.name.toLowerCase() === "possible launcher group" ? "a possible launcher group" : c.name} ${Math.round(distanceM(missionAt(m, t).position, c) / KM)} km away, there in about ${Math.max(1, Math.round(min))} min.${x ? " Another aircraft takes over the watch." : ""}`);
        if (m.watch && isrOf(world).watches[m.watch]) world = serve(world, m.watch, sideOf);
        marks[key] = t;
        break;
      }
    }
    if (Object.keys(marks).length) world = { ...world, isr: { ...isrOf(world), tips: { ...isrOf(world).tips, ...marks } } };
  }
  return world;
}

// ------------------------------------------------------------------ every tick

/** Launches seen from space, photos of what strikes did, tips checked, and watches kept going. */
export function isrTick(w: World, t: number, sideOf: SideOf): World {
  let world = launchesFromSpace(w, t, sideOf);
  world = checkStrikes(world, t, sideOf);
  world = checkTips(world, t, sideOf);
  if (t % (ISR_RULES.everyMin * 60) === 0) {
    for (const id of Object.keys(isrOf(world).watches).sort()) world = serve(world, id, sideOf);
  }
  return world;
}

// ------------------------------------------------------------------ for the screen

export interface WatchIdea { baseId: string; name: string; at: LatLon; why: string }

/** Places worth a standing watch, from what the side knows: where launches were seen, then missile bases, then other bases. */
export function suggestWatches(w: World, side: Side, sideOf: SideOf, count = 5): WatchIdea[] {
  const mine = watchesOf(w, side);
  const t = w.timeS;
  const want: Record<string, number> = { missile: 3, air: 1.4, naval: 1.2, "air-defence": 1 };
  // The enemy country with the most bases matters most.
  const bases: Record<string, number> = {};
  for (const b of Object.values(w.deployment.bases)) if (!b.atSea && !b.built && sideOf(w.deployment.countries[b.country]?.mapId ?? "") === other(side)) bases[b.country] = (bases[b.country] ?? 0) + 1;
  const most = Math.max(1, ...Object.values(bases));
  const own = Object.values(w.deployment.bases).filter((b) => !b.atSea && sideOf(w.deployment.countries[b.country]?.mapId ?? "") === side);
  const out: (WatchIdea & { value: number })[] = [];
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || b.atSea || b.built || sideOf(c.mapId) !== other(side) || mine.some((x) => distanceM(x.at, b) < ISR_RULES.watchKm * KM)) continue;
    // Near enough for drones and spy planes, and the nearer the better.
    const farKm = Math.min(Infinity, ...own.map((o) => distanceM(o, b) / KM));
    if (farKm > ISR_RULES.ideaKm) continue;
    const seen = w.sources?.[side][b.id];
    const ago = seen === undefined ? Infinity : t - seen;
    const value = (want[b.kind] ?? 0) * (ago < 6 * H ? 3 : ago < 24 * H ? 2 : 1) * (1 + bases[b.country]! / most) / (1 + farKm / ISR_RULES.ideaKm);
    if (value <= 0) continue;
    const why = ago < 24 * H ? `launches seen from here ${ago < H ? `${Math.max(1, Math.round(ago / 60))} min` : `${Math.round(ago / H)} h`} ago`
      : b.kind === "missile" ? "missile base: launchers hide around it"
      : b.kind === "air" ? "air base: see what takes off and lands" : b.kind === "naval" ? "naval base: see ships and coast missiles come and go" : "air defence site";
    out.push({ baseId: b.id, name: baseNameOf(w, b.id), at: { lat: b.lat, lon: b.lon }, why, value });
  }
  return out.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)).slice(0, count).map(({ value: _v, ...x }) => x);
}

/** A place at sea worth a standing watch, for sides with drones or aircraft that patrol the sea and people who command them. */
export function suggestSeaWatch(w: World, side: Side, sideOf: SideOf): WatchIdea | null {
  const types = [...new Set(Object.values(w.deployment.units).filter((u) => sideOf(u.mapId) === side && !w.ai.includes(u.country) && u.count > 0 && seaPatrolOf(u.equipment)).map((u) => u.equipment))].sort();
  if (!types.length) return null;
  const watched = watchesOf(w, side).filter((x) => overSea(x.at));
  const spot = seaSpots(w, side, sideOf).find((x) => !watched.some((o) => distanceM(o.at, x.at) < SEA_RULES.apartKm * KM));
  // What even the lesser of them does.
  const least = (f: (sp: SeaPatrol) => number) => Math.min(...types.map((id) => f(seaPatrolOf(id)!)));
  return spot ? {
    baseId: spot.baseId, name: `the sea off ${baseNameOf(w, spot.baseId)}`, at: spot.at,
    why: `${types.map((id) => anA(eqName(id))).join(" or ")} finds every ship within ${least((x) => x.radar.shipKm.value)} km, for up to ${least((x) => x.maxWatchH.value)} hours at a time${types.length > 1 ? " or longer" : ""}`,
  } : null;
}

/** One area the side's cameras and radars saw, and when last. */
export interface Seen { at: LatLon; radiusKm: number; s: number }

/** Everything the side's drones, spy planes and satellites looked at in the last hours, for the coverage map. */
export function seenAreas(w: World, side: Side, hours: number): Seen[] {
  const t = w.timeS, from = t - hours * H;
  const out: Seen[] = [];
  const every = 10 * 60;
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "flight" || m.leaveS[0]! > t || missionEndS(m) < from) continue;
    const s = flightSensor(m);
    if (s?.kind !== "imaging") continue;
    const end = Math.min(t, missionEndS(m));
    const start = Math.max(from, m.leaveS[0]!);
    let last: Seen | null = null;
    for (let x = end; x >= start; x -= every) {
      const at = missionAt(m, Math.min(x, missionEndS(m) - 1)).position;
      // Holding over one place: one area, seen last at the end.
      if (last && distanceM(last.at, at) < 5 * KM) continue;
      last = { at, radiusKm: s.rangeKm, s: x };
      out.push(last);
    }
  }
  for (const r of w.intel[side].requests) {
    const u = w.deployment.units[r.unit];
    const s = u ? sensorOf(eqOf(u.equipment)) : null;
    if (s && r.state === "done" && r.doneS !== null && r.doneS >= from) out.push({ at: r.point, radiusKm: s.rangeKm, s: r.doneS });
  }
  return out;
}
