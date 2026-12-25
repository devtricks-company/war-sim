/**
 * Drones and aircraft that search the sea from far up and go down for a close look: the MQ-4C Triton
 * and the P-8A Poseidon. Jay asked for both on 25 Dec 2026.
 *
 * What the catalogue says about such a type (`seaPatrol`, `listening`) does this in the game:
 *
 * - Height. The Triton works at 16 km and the P-8A at 12.5 km, above the reach of short-ranged air
 *   defence (Tor).
 * - Radar. It finds groups of ships at sea all around it, as far as the horizon at its height, in any
 *   weather. Ships that send no AIS signal stand out from the merchant ships and are marked. Nearer, the
 *   radar draws a picture of them that tells their class (ISAR). Once found, they are tracked as they sail.
 * - Listening. Its receivers hear air defence radars on land like those of the U-2 (recon.ts), and tell
 *   ships by their radars.
 * - Close look. Told to, it goes down over its point (3 km, or 1 km for the P-8A), below the clouds. Its camera
 *   then finds hidden groups sooner, sees dummies for what they are and keeps moving launchers in view, and the
 *   Triton's laser measures their place for bombers. But down there every kind of air defence reaches it, the horizon is nearer and it burns more fuel.
 * - Route. It cannot fight or hide, so it flies round enemy countries on its way when it can.
 * - Watch. The Triton's crew sits on the ground and changes shifts, so it can stay for up to 24 hours. The
 *   P-8A has its crew on board and stays for up to 10. What its Harpoon missiles do is in seahunt.ts.
 *
 * Its figures come from the catalogue. How much each thing matters is a game value in SEA_RULES.
 */
import { EQUIPMENT_BY_ID, countryAt, type SeaPatrol } from "../data";
import { DEG, dcos, distanceM, dsin, intermediate } from "./detmath";
import type { LatLon, Side, SideOf } from "./deployment";
import { MISSION_RULES, missionAt, type Mission, type World } from "./missions";
import { linked } from "./network";
import { roll } from "./random";
import { isLand } from "./searoute";
import { BOATS_SEEN, BOATS_UNKNOWN, isBoatGroup } from "./boats";
import { airborne, blur, clockText, missionEndS, see, type Book, type Contact, type Target } from "./recon";

export const SEA_RULES = {
  /** Chance per five-minute look that the radar picks a group of ships out from the traffic, once it is above the horizon. */
  find: 0.5,
  /** Chance per look that the radar picture tells the class of the ships, and that their own radars give them away. */
  classify: 0.35,
  hearClass: 0.15,
  /** Small, fast boats give a weak echo between the waves: found and told from fishing boats only this near, km, and with this chance per look. */
  boatKm: 150,
  boatClassKm: 80,
  boatFind: 0.35,
  /** How closely the radar places ships, km. */
  fixKm: 1,
  /** Ships seen this many minutes ago or less are still being tracked: what is known of them is kept. */
  trackMin: 20,
  /** Height of a warship above the water, m: it shows above the horizon before the water does. */
  mastM: 20,
  /** The camera from low down: chance to find a hidden group, as times RECON_RULES.imagingFind; through cover; and to tell a dummy. */
  lowFind: 1.8,
  lowCover: 0.8,
  lowDummy: 0.95,
  /** Fuel used per hour low over the point, as times what the same hour takes at its working height. */
  lowBurn: 1.5,
  /** Bombers go to a group marked by laser wherever it drove, up to this far from the old aim point, km. */
  laserFollowKm: 40,
  /** Watches at sea are suggested this far off an enemy naval base (near enough to tell what leaves port, out of reach of most air defence), not nearer to each other than this, km. */
  offKm: 190,
  apartKm: 300,
  /** Its route keeps out of enemy countries, and this far from their bases, if a turn over a base of its own side makes that possible, km. */
  keepOffKm: 150,
  /** Such a turn may make the way at most this many times as long. */
  detour: 1.5,
  /** With new orders in flight, it takes the same turn again when that makes the leg at most this many times as long. */
  turnAgain: 1.25,
  /** The computer keeps one such drone or aircraft out there: the next one goes when the last one leaves within this many hours, and tries these times over the point. */
  computerNextH: 6,
  computerStayH: [20, 16, 12, 8, 4] as readonly number[],
} as const;

const H = 3600;
const KM = 1000;

/** The catalogue's figures for a drone or aircraft that patrols the sea, or undefined for all others. */
export function seaPatrolOf(equipment: string): SeaPatrol | undefined {
  const e = EQUIPMENT_BY_ID.get(equipment);
  return e?.kind === "drone" || e?.kind === "aircraft" ? e.seaPatrol : undefined;
}

/** Whether people are on board such an aircraft: the game then does not send it over land on its own. */
export const crewedSeaPatrol = (equipment: string): boolean => !!seaPatrolOf(equipment)?.crew;

/** The signals receivers that an aircraft or drone carries beside its cameras or radar, if any. */
export function listeningOf(equipment: string) {
  const e = EQUIPMENT_BY_ID.get(equipment);
  return e?.kind === "aircraft" || e?.kind === "drone" ? e.listening : undefined;
}

/** The longest time this type stays over a point, hours. */
export const watchLimitH = (equipment: string): number => seaPatrolOf(equipment)?.maxWatchH.value ?? MISSION_RULES.maxLoiterH;

// ------------------------------------------------------------------ height

/** A time that a flight spends low down. */
export interface LowSpell { fromS: number; toS: number }

/** Whether it is down at its low height for a close look. */
export const isLow = (m: Mission, t: number): boolean => !!seaPatrolOf(m.equipment) && !!m.low?.some((x) => t >= x.fromS && t < x.toS);

/** The low spells that are left of a flight's when it gets new orders at time t. */
export function lowUntil(m: Mission, t: number): LowSpell[] {
  return (m.low ?? []).filter((x) => x.fromS < t).map((x) => ({ fromS: x.fromS, toS: Math.min(x.toS, t) }));
}

/** How high it is at time t, km: climbing, at its working height, low over its point, or coming down. Null for other types. */
export function seaHeightKm(m: Mission, t: number): number | null {
  const sp = seaPatrolOf(m.equipment);
  if (!sp) return null;
  const top = sp.heightKm.value, low = sp.camera.lowKm.value;
  const up = (t - m.leaveS[0]!) / 60, down = (m.arriveS[m.arriveS.length - 1]! - t) / 60;
  if (up <= 0 || down <= 0 || t >= missionEndS(m)) return 0;
  const climb = top / sp.climbMin.value, sink = top / sp.descendMin.value;
  let h = Math.min(top, up * climb, down * sink);
  for (const x of m.low ?? []) {
    h = Math.min(h, low + Math.max(0, (x.fromS - t) / 60) * sink + Math.max(0, (t - x.toS) / 60) * climb);
  }
  return h;
}

// ------------------------------------------------------------------ what it sees

/** Distance to the radar horizon for a ship, from a height, km. */
export function shipHorizonKm(heightKm: number): number {
  return 4.12 * (Math.sqrt(Math.max(0, heightKm) * KM) + Math.sqrt(SEA_RULES.mastM));
}

/** How far its radar finds ships now, km: the catalogue's figure, or the horizon when it is lower. 0 for other types. */
export function shipReachKm(m: Mission, t: number): number {
  const sp = seaPatrolOf(m.equipment);
  return sp ? Math.min(sp.radar.shipKm.value, shipHorizonKm(seaHeightKm(m, t) ?? 0)) : 0;
}

/** How it looks at something on land at this distance: with the camera when it is low and near, else by radar. Undefined for other types. */
export function landSight(m: Mission, t: number, km: number): "camera" | "radar" | undefined {
  const sp = seaPatrolOf(m.equipment);
  return sp ? (isLow(m, t) && km <= sp.camera.rangeKm.value ? "camera" : "radar") : undefined;
}

/** Whether ships of this group have air defence radars, which give them away to receivers. */
const shipsEmit = (w: World, baseId: string): boolean => Object.values(w.deployment.units).some((u) => {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  return u.base === baseId && !u.move && u.count > 0 && e?.kind === "ship" && e.airDefence.length > 0;
});

/** One look at the sea around it: finds groups of ships, tracks those it has, and tells their class when near enough. */
export function seaLook(book: Book, w: World, m: Mission, t: number, targets: readonly Target[]): void {
  const sp = seaPatrolOf(m.equipment);
  if (!sp || !airborne(m, t)) return;
  const pos = missionAt(m, t).position;
  const reach = shipReachKm(m, t);
  const hears = listeningOf(m.equipment)?.rangeKm.value ?? 0;
  const name = EQUIPMENT_BY_ID.get(m.equipment)!.name;
  for (const tg of targets) {
    if (tg.kind !== "base" || !w.deployment.bases[tg.baseId]?.atSea) continue;
    const km = distanceM(pos, tg.pos) / KM;
    const boats = isBoatGroup(w.deployment, tg.baseId);
    if (km > (boats ? Math.min(reach, SEA_RULES.boatKm) : reach)) continue;
    const old = book.contacts[tg.id];
    const tracked = !!old && old.goneS === null && old.destroyedS === null && t - old.seenS <= SEA_RULES.trackMin * 60;
    if (!tracked && roll(w.seed, "ship", m.id, tg.id, t) >= (boats ? SEA_RULES.boatFind : SEA_RULES.find)) continue;
    const camera = landSight(m, t, km) === "camera";
    const picture = camera ? 1 : km <= (boats ? SEA_RULES.boatClassKm : sp.radar.classKm.value) ? SEA_RULES.classify : 0;
    const heard = km <= hears && shipsEmit(w, tg.baseId) ? SEA_RULES.hearClass : 0;
    const told = roll(w.seed, "ship-class", m.id, tg.id, t) < 1 - (1 - picture) * (1 - heard);
    const knew = tracked && old.level === "identified";
    const errorKm = camera ? 0.2 : SEA_RULES.fixKm;
    see(book, w, tg, {
      level: told ? "identified" : "suspected", pos: camera ? tg.pos : blur(w.seed, tg.pos, errorKm, "ship", m.id, tg.id, t), errorKm, by: name, byCountry: m.country,
      ...(tracked ? { tracked: true } : {}), ...(told || knew ? {} : { unnamed: boats ? BOATS_UNKNOWN : SHIPS_UNKNOWN }), ...(told && !camera ? { coarse: true } : {}),
    }, t);
    if (told && !knew) {
      const ships = (book.contacts[tg.id]!.contents ?? []).filter((x) => EQUIPMENT_BY_ID.get(x.equipment)?.kind === "ship");
      const how = camera ? "went down and saw the ships with its camera" : picture > 0 ? "drew a radar picture of the ships" : "knew the ships by their radars";
      book.note(t, `${name} (${m.id}) ${how} ${Math.round(km)} km away: ${tg.name}, ${ships.map((x) => `${x.count} × ${EQUIPMENT_BY_ID.get(x.equipment)!.name}`).join(", ") || "no warships"}.`);
    } else if (!told && !tracked && (!old || t - old.seenS > 6 * H)) {
      book.note(t, `${name} (${m.id}) found ${boats ? "small boats" : "ships at sea"} on its radar, ${Math.round(km)} km away. They send no AIS signal, so they are not ${boats ? "fishing boats" : "merchant ships"}. It tracks them; within ${Math.round(boats ? SEA_RULES.boatClassKm : sp.radar.classKm.value)} km it can tell what they are.`);
    }
  }
}

/** What a group of ships is called until its class is known. */
export const SHIPS_UNKNOWN = "Ships without an AIS signal";

/** The name the side knows an enemy group of ships by: not the real one while they are only a mark on the radar. */
export function seenShipsName(name: string, c: Contact | undefined | null): string {
  return c?.kind === "base" && (c.level === "suspected" || c.name === BOATS_SEEN) ? c.name : name;
}

// ------------------------------------------------------------------ where to patrol

/** Whether a place is over the sea. */
export const overSea = (p: LatLon): boolean => !isLand(p);

/** Places at sea from which to see the enemy's ships leave port: off each of its naval bases, the one nearest to the side's own bases first. */
export function seaSpots(w: World, side: Side, sideOf: SideOf): { baseId: string; at: LatLon; km: number }[] {
  const owner = (b: { country: string }) => sideOf(w.deployment.countries[b.country]?.mapId ?? "");
  const bases = Object.values(w.deployment.bases).filter((b) => !b.atSea && !b.built);
  const own = bases.filter((b) => owner(b) === side);
  const enemy: Side = side === "A" ? "B" : "A";
  return bases.filter((b) => b.kind === "naval" && owner(b) === enemy).flatMap((b) => {
    const spots = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * 2 * Math.PI;
      const at = { lat: b.lat + (SEA_RULES.offKm * dsin(a)) / 111.2, lon: b.lon + (SEA_RULES.offKm * dcos(a)) / (111.2 * dcos(b.lat * DEG)) };
      return { baseId: b.id, at, km: Math.min(Infinity, ...own.map((o) => distanceM(o, at) / KM)) };
    }).filter((x) => overSea(x.at)).sort((x, y) => x.km - y.km);
    return spots.slice(0, 1);
  }).sort((x, y) => x.km - y.km || x.baseId.localeCompare(y.baseId));
}

const CELL = 0.25;
const landOf = new Map<number, string>();
/** Whose land this is, to a quarter of a degree; "" at sea. */
function landId(p: LatLon): string {
  const y = Math.floor(p.lat / CELL), x = Math.floor(p.lon / CELL), key = y * 10_000 + x;
  let id = landOf.get(key);
  if (id === undefined) landOf.set(key, id = countryAt((y + 0.5) * CELL, (x + 0.5) * CELL)?.id ?? "");
  return id;
}

/** Ways round already worked out, by who fights whom, where from and where to: a plan is tried many times with other hours over the point. */
const ways = new Map<string, LatLon | null>();

/** The turning point that keeps such a drone out of enemy countries on its way to a point: over a base of its own side. Undefined when the straight way is as good. */
export function wayRound(w: World, side: Side, from: LatLon, to: LatLon, sideOf: SideOf): LatLon | undefined {
  const who = Object.values(w.deployment.countries).map((c) => `${c.mapId}${sideOf(c.mapId) ?? "-"}`).join("");
  const key = [side, who, from.lat, from.lon, to.lat, to.lon].join("|");
  const known = ways.get(key);
  if (known !== undefined) return known ?? undefined;
  if (ways.size > 2000) ways.clear();
  const via = findWay(w, side, from, to, sideOf);
  ways.set(key, via ?? null);
  return via;
}

function findWay(w: World, side: Side, from: LatLon, to: LatLon, sideOf: SideOf): LatLon | undefined {
  const owner = (b: { country: string }) => sideOf(w.deployment.countries[b.country]?.mapId ?? "");
  const bases = Object.values(w.deployment.bases).filter((b) => !b.atSea && !b.built).sort((a, b) => a.id.localeCompare(b.id));
  // A port does not reach a drone this high; airfields and air defence sites may.
  const theirs = bases.filter((b) => { const o = owner(b); return !!o && o !== side && b.kind !== "naval"; });
  /** How much of a leg is over enemy land or near an enemy base, in steps of about 50 km. */
  const danger = (a: LatLon, b: LatLon) => {
    const steps = Math.max(1, Math.round(distanceM(a, b) / (50 * KM)));
    let n = 0;
    for (let i = 0; i < steps; i++) {
      const p = intermediate(a, b, i / steps);
      const o = sideOf(landId(p));
      if ((o && o !== side) || theirs.some((x) => distanceM(x, p) < SEA_RULES.keepOffKm * KM)) n++;
    }
    return n;
  };
  let best = { via: undefined as LatLon | undefined, danger: danger(from, to), m: distanceM(from, to) };
  if (best.danger === 0) return undefined;
  const most = best.m * SEA_RULES.detour;
  const turns = bases.filter((b) => b.kind === "air" && owner(b) === side).map((b) => ({ via: { lat: b.lat, lon: b.lon }, m: distanceM(from, b) + distanceM(b, to) })).sort((a, b) => a.m - b.m);
  // The shortest way first, until one is safe all along.
  for (const { via, m } of turns) {
    if (m > most || best.danger === 0) break;
    if (distanceM(from, via) < 100 * KM || distanceM(via, to) < 100 * KM) continue;
    const d = danger(from, via) + danger(via, to);
    if (d < best.danger) best = { via, danger: d, m };
  }
  return best.via;
}

/** Whether a straight way over the sea stays off enemy land and at least so far from every enemy base, km; looked at about every 25 km. */
export function clearOfEnemy(w: World, side: Side, from: LatLon, to: LatLon, sideOf: SideOf, keepKm: number): boolean {
  const foe = (id: string) => { const o = sideOf(id); return !!o && o !== side; };
  const theirs = Object.values(w.deployment.bases).filter((b) => !b.atSea && foe(w.deployment.countries[b.country]?.mapId ?? "") && distanceM(b, to) < distanceM(from, to) + 2 * keepKm * KM);
  const steps = Math.max(1, Math.ceil(distanceM(from, to) / (25 * KM)));
  // Where it is now does not count: it may have to get out of there.
  return Array.from({ length: steps }, (_, i) => intermediate(from, to, (i + 1) / steps)).every((p) => !foe(landId(p)) && theirs.every((b) => distanceM(b, p) >= keepKm * KM));
}

// ------------------------------------------------------------------ laser

/** A sea patrol drone low over a target that measures its place by laser for this country's bombers, if one does. */
export function laserOn(w: World, country: string, side: "A" | "B", target: Target, at: number): { name: string; id: string } | null {
  const c = w.intel[side].contacts[target.id];
  if (!c || c.goneS !== null || c.level !== "identified") return null;
  for (const m of Object.values(w.missions)) {
    const sp = m.side === side && m.kind === "flight" ? seaPatrolOf(m.equipment) : undefined;
    const laserKm = sp?.camera.laserKm?.value;
    if (!sp || !laserKm || !isLow(m, at) || !airborne(m, at) || !linked(w, at, country, m.country)) continue;
    if (distanceM(missionAt(m, at).position, target.pos) <= laserKm * KM) return { name: EQUIPMENT_BY_ID.get(m.equipment)!.name, id: m.id };
  }
  return null;
}

// ------------------------------------------------------------------ for the screen

/** What such a drone or aircraft is doing now, in a few words. Null for other types, and when lost. */
export function seaPhase(m: Mission, t: number): string | null {
  const sp = seaPatrolOf(m.equipment);
  if (!sp || m.kind !== "flight" || (m.lost && t >= m.lost.s)) return null;
  const off = m.leaveS[0]!, down = m.arriveS[m.arriveS.length - 1]!;
  if (down <= off || t >= down) return "On the ground.";
  if (t < off) return sp.crew ? "Being fuelled. The crew plans the flight." : "Being fuelled. The ground crew loads its route.";
  const h = seaHeightKm(m, t)!, top = sp.heightKm.value;
  if (isLow(m, t)) return "Low over its point, looking closely with its camera.";
  if (h >= top - 1e-6) return "High up, searching all around it.";
  const next = (m.low ?? []).find((x) => x.fromS > t);
  if (next && h < seaHeightKm(m, t - 60)!) return `Going down for a close look, there at ${clockText(next.fromS)}.`;
  return h < seaHeightKm(m, t - 60)! ? "Coming down." : "Climbing.";
}
