/**
 * The war on land (step 14, land part).
 *
 * A front is cut into sectors (src/data/fronts.ts). In each stand two army groups: bases of kind "front" with
 * tanks, armoured vehicles, artillery and infantry. A group holds its ground unless it is told to attack. Every
 * hour the attack of one side is held against the defence of the other:
 *
 * - each type counts by what it is and how good it is; attackers and defenders value tanks and infantry differently;
 * - the ground and dug-in positions help the defender, less so once the line has moved away from the old trenches;
 * - a group whose supply dumps or command posts were hit from the air fights with less strength until they work again.
 *
 * When the attack is stronger than the defence the line moves, faster the stronger it is, up to the most the ground
 * allows. Both sides lose vehicles all the while, the weaker side more. The two groups move with the line. A base the
 * line passes is lost: what is there leaves for another base or is lost with it. Reserves go to the front by road.
 *
 * All values are game rules, simple on purpose: this is no model of real fighting. Troops at the front see the group
 * opposite them, so each side knows its strength without a drone. Both sides follow the same rules.
 */
import { EQUIPMENT_BY_ID, regionOf, sectorLine, type FrontSector, type Ground } from "../data";
import { pointInPolygon } from "../shared/polygon";
import { DEG, dcos, dsin, distanceM } from "./detmath";
import { accessProblem, planMove, stationProblem, type DBase, type DUnit, type Deployment, type LatLon, type Outcome, type Side, type SideOf } from "./deployment";
import { loadUp } from "./magazines";
import type { World } from "./missions";
import { Book, addNote, enemyTargets, see, type Target } from "./recon";
import { roll } from "./random";
import { baseState, believedState } from "./repair";
import { beforeWar, tooEarly } from "./prewar";

export const LAND_RULES = {
  /** What one vehicle, gun or team counts for, attacking and defending. */
  value: {
    tank: { attack: 1.6, defence: 0.9 },
    vehicle: { attack: 0.7, defence: 0.5 },
    artillery: { attack: 1.3, defence: 0.9 },
    infantry: { attack: 0.2, defence: 0.5 },
  } satisfies Record<Ground["role"], { attack: number; defence: number }>,
  /** How the classes of the catalogue compare. */
  classes: { new: 1.3, modern: 1, old: 0.7 } satisfies Record<Ground["class"], number>,
  /** Strength left while a group's supply dumps, or its command posts, are being replaced after hits. */
  noSupply: 0.75,
  noCommand: 0.8,
  /** The defender's advantage falls to half once the line has moved this far from where it stood for long, km. */
  trenchKm: 15,
  trenchLeft: 0.5,
  /** An attack this many times stronger than the defence moves at the full pace of the sector; one no stronger does not move at all. */
  fullPaceAt: 2,
  /** Luck changes the strength of an attack by this share, a new roll every so many hours. */
  luck: 0.15,
  luckH: 6,
  /** Share of its vehicles a side loses per hour when attack and defence are equal: the attacker, and the defender. */
  lossAttack: 0.002,
  lossDefence: 0.0014,
  /** Losses grow with the strength of the other side, between these limits. */
  lossLeast: 0.4,
  lossMost: 2.5,
  /** The line moves at most this far in a war: beyond it supplies no longer follow, km. */
  mostKm: 40,
  /** Troops at the front count the group opposite them this often, hours. */
  lookH: 3,
  /** Both sides are told each time the line has moved this much further, km. */
  noteKm: 5,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const r1 = (x: number) => Math.round(x * 10) / 10;

/** How the fighting in a sector went in the last hour. The groups are in the order of the sector. */
export interface FrontHour {
  s: number;
  /** Which of the two groups attacked. */
  attacks: readonly [boolean, boolean];
  /** Attack over defence of the side that pushed. */
  ratio: number;
  /** Which group pushed (0 or 1), and how fast the line moved, km a day. */
  pushed: 0 | 1;
  kmDay: number;
  /** Vehicles lost in this hour. */
  lost: readonly [number, number];
  /** How the numbers came about, for "Why?". */
  why: readonly string[];
}

export interface LandState {
  /** How far each sector's line has moved, km, by sector id. More than 0: the second group pushed forward. */
  readonly km: Readonly<Record<string, number>>;
  /** Groups told to attack, by base id. The others hold. */
  readonly attack: Readonly<Record<string, true>>;
  /** Vehicles lost in the fighting on the ground, by unit id. Losses from the air are in the strike reports. */
  readonly lost: Readonly<Record<string, number>>;
  /** Parts of a vehicle not counted yet, by unit id. */
  readonly parts: Readonly<Record<string, number>>;
  readonly last: Readonly<Record<string, FrontHour>>;
}
const EMPTY: LandState = { km: {}, attack: {}, lost: {}, parts: {}, last: {} };
export const landState = (w: World): LandState => w.land ?? EMPTY;
const withLand = (w: World, x: Partial<LandState>): World => ({ ...w, land: { ...landState(w), ...x } });

// ------------------------------------------------------------------ where the front is

/** A sector where the war is on: its two groups are on opposite sides. */
export interface Sector { s: FrontSector; groups: readonly [DBase, DBase]; sides: readonly [Side, Side] }

/** The sectors of the front whose groups are at war with each other, in the order of the region file. */
export function sectorsOf(w: World, sideOf: SideOf): Sector[] {
  const d = w.deployment;
  return (regionOf(w).fronts ?? []).flatMap((s) => {
    const a = d.bases[s.groups[0]], b = d.bases[s.groups[1]];
    const sa = a && sideOf(d.countries[a.country]?.mapId ?? ""), sb = b && sideOf(d.countries[b.country]?.mapId ?? "");
    return a && b && sa && sb && sa !== sb ? [{ s, groups: [a, b] as const, sides: [sa, sb] as const }] : [];
  });
}

/** The sector a group at the front stands in, and whether it is the first or the second group there. */
export function sectorOf(w: World, baseId: string, sideOf: SideOf): { x: Sector; i: 0 | 1 } | null {
  for (const x of sectorsOf(w, sideOf)) {
    if (x.s.groups[0] === baseId) return { x, i: 0 };
    if (x.s.groups[1] === baseId) return { x, i: 1 };
  }
  return null;
}

/** A point `km` away in a compass direction. Short distances only. */
const shifted = (p: LatLon, bearing: number, km: number): LatLon => ({
  lat: p.lat + (km * dcos(bearing * DEG)) / 111.2,
  lon: p.lon + (km * dsin(bearing * DEG)) / (111.2 * dcos(p.lat * DEG)),
});

/** The line of a sector when it has moved by `km`: the middle moves all the way, the ends stay where they join the rest of the front. */
export function lineAt(s: FrontSector, km: number): LatLon[] {
  const pts = sectorLine(s).map(([lat, lon]) => ({ lat, lon }));
  if (km === 0) return pts;
  // More points on long stretches, so that the bulge is round.
  const dense: LatLon[] = [];
  pts.forEach((p, i) => {
    const q = pts[i + 1];
    const n = q ? Math.max(1, Math.ceil(distanceM(p, q) / KM / 8)) : 1;
    for (let k = 0; k < n; k++) dense.push(q ? { lat: p.lat + ((q.lat - p.lat) * k) / n, lon: p.lon + ((q.lon - p.lon) * k) / n } : p);
  });
  let total = 0;
  const along = dense.map((p, i) => (total += i ? distanceM(dense[i - 1]!, p) : 0));
  return dense.map((p, i) => {
    const f = total > 0 ? along[i]! / total : 0;
    return shifted(p, s.push, km * Math.min(1, 4 * f, 4 * (1 - f)));
  });
}

/** The land that changed hands in a sector, as an outline [lon, lat]. Null while the line has hardly moved. */
export function landTaken(s: FrontSector, km: number): [number, number][] | null {
  if (Math.abs(km) < 0.5) return null;
  const ring = [...lineAt(s, 0), ...lineAt(s, km).reverse()].map((p): [number, number] => [p.lon, p.lat]);
  return [...ring, ring[0]!];
}

/** How far the front has moved for a side in each of its sectors, km: below 0 where it was pushed back. */
export function groundOf(w: World, side: Side, sideOf: SideOf): { sector: Sector; km: number }[] {
  return sectorsOf(w, sideOf).map((x) => ({ sector: x, km: (landState(w).km[x.s.id] ?? 0) * (x.sides[1] === side ? 1 : -1) }));
}

// ------------------------------------------------------------------ strength

export interface Strength { attack: number; defence: number; vehicles: number }
interface Counted { equipment: string; count: number }

/** What a number of vehicles, guns and teams are worth together, in the game's units. */
export function strengthOf(units: readonly Counted[]): Strength {
  let attack = 0, defence = 0, vehicles = 0;
  for (const u of units) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (e?.kind !== "ground" || u.count < 1) continue;
    const v = LAND_RULES.value[e.role], c = LAND_RULES.classes[e.class];
    attack += u.count * v.attack * c;
    defence += u.count * v.defence * c;
    vehicles += u.count;
  }
  return { attack, defence, vehicles };
}

/** Tanks, vehicles, artillery and infantry at a base now, by id. */
export const troopsAt = (d: Deployment, baseId: string): DUnit[] =>
  Object.values(d.units).filter((u) => u.cls === "ground" && u.base === baseId && !u.move && u.count > 0).sort((a, b) => a.id.localeCompare(b.id));

/** Share of its strength a group fights with while its supplies or command posts are out. */
export const conditionOf = (s: { slowTurn: boolean; slowStart: boolean }): number => (s.slowTurn ? LAND_RULES.noSupply : 1) * (s.slowStart ? LAND_RULES.noCommand : 1);

/** How many times stronger the ground makes the defence, with the line moved by `km`. */
export const groundFactor = (s: FrontSector, km: number): number =>
  1 + (s.defence - 1) * (1 - (1 - LAND_RULES.trenchLeft) * Math.min(1, Math.abs(km) / LAND_RULES.trenchKm));

/** How fast the line moves, km a day, for an attack this many times stronger than the defence. */
export const paceOf = (s: FrontSector, ratio: number): number =>
  s.pace * Math.max(0, Math.min(1, (ratio - 1) / (LAND_RULES.fullPaceAt - 1)));

/** How a sector looks to one side: its own strength, that of the enemy as its troops last saw it, and what an attack by either would do. */
export interface Outlook {
  sector: Sector;
  mine: DBase;
  theirs: DBase;
  /** Km gained (below 0: lost). */
  km: number;
  own: Strength;
  enemy: Strength;
  /** Share of its strength each group fights with now. */
  ownShape: number;
  enemyShape: number;
  /** An attack of ours over their defence, and of theirs over ours: more than 1 moves the line. */
  attack: number;
  threat: number;
  attacking: boolean;
  seenS: number | null;
}
const over = (a: number, b: number): number => (b > 0 ? a / b : a > 0 ? 9 : 0);

/** The front as one side knows it, from its own troops and what they see of the groups opposite. */
export function outlook(w: World, side: Side, sideOf: SideOf): Outlook[] {
  return groundOf(w, side, sideOf).map(({ sector, km }) => {
    const i = sector.sides[0] === side ? 0 : 1;
    const mine = sector.groups[i], theirs = sector.groups[1 - i]!;
    const c = w.intel[side].contacts[`base:${theirs.id}`];
    const own = strengthOf(troopsAt(w.deployment, mine.id)), enemy = strengthOf(c?.contents ?? []);
    const ownShape = conditionOf(baseState(w, mine.id)), enemyShape = conditionOf(believedState(w, side, theirs.id));
    const ground = groundFactor(sector.s, km);
    return {
      sector, mine, theirs, km, own, enemy, ownShape, enemyShape,
      attack: over(own.attack * ownShape, enemy.defence * enemyShape * ground), threat: over(enemy.attack * enemyShape, own.defence * ownShape * ground),
      attacking: !!landState(w).attack[mine.id], seenS: c?.contents ? c.seenS : null,
    };
  });
}

// ------------------------------------------------------------------ orders

export interface FrontOrder { base: string; act: "attack" | "hold" }

/** Tells an army group at the front to attack, or to hold its ground. */
export function orderFront(w: World, o: FrontOrder, sideOf: SideOf): Outcome<World> {
  const b = w.deployment.bases[o.base];
  const early = o.act === "attack" ? tooEarly(w) : null;
  if (early) return early;
  if (b?.kind !== "front") return { ok: false, reason: "That is not an army group at the front." };
  if (!sideOf(w.deployment.countries[b.country]?.mapId ?? "")) return { ok: false, reason: `${w.deployment.countries[b.country]?.name ?? b.country} is not in the war. Put it in a coalition first.` };
  const at = sectorOf(w, b.id, sideOf);
  if (!at) return { ok: false, reason: `The army opposite ${b.name} is not in the war.` };
  const { [b.id]: was, ...rest } = landState(w).attack;
  if (o.act === "hold") return was ? { ok: true, value: withLand(w, { attack: rest }), why: `${b.name} stops its attack and holds its ground.` } : { ok: false, reason: `${b.name} holds its ground already.` };
  if (was) return { ok: false, reason: `${b.name} is attacking already.` };
  if (!troopsAt(w.deployment, b.id).length) return { ok: false, reason: `${b.name} has no troops left to attack with.` };
  const l = outlook(w, at.x.sides[at.i], sideOf).find((y) => y.mine.id === b.id)!;
  const km = paceOf(l.sector.s, l.attack);
  return {
    ok: true, value: withLand(w, { attack: { ...rest, [b.id]: true } }),
    why: `${b.name} attacks. ${l.seenS === null ? "Nobody has counted the enemy opposite yet." : km > 0 ? `Its attack is ${r1(l.attack)} times as strong as the defence it knows of: about ${km < 1 ? "less than 1" : Math.round(km)} km a day.` : `Its attack is only ${r1(l.attack)} times as strong as the defence it knows of: the line will not move, and it loses more than the enemy.`}`,
  };
}

// ------------------------------------------------------------------ the clock

/** The front at one tick. The fighting is worked out once an hour. */
export function landTick(w0: World, t: number, sideOf: SideOf): World {
  if (t % H !== 0) return w0;
  const sectors = sectorsOf(w0, sideOf);
  if (!sectors.length) return w0;
  let w = w0;
  if (t % (LAND_RULES.lookH * H) === 0 || t === H) w = lookAcross(w, sectors, t, sideOf);
  if (beforeWar(w)) return w;
  for (const x of sectors) w = fight(w, x, t);
  return passBases(w, t, sideOf);
}

/** Troops at the front, and their small drones, see who stands opposite them. */
function lookAcross(w: World, sectors: readonly Sector[], t: number, sideOf: SideOf): World {
  let world = w;
  for (const side of ["A", "B"] as const) {
    const book = new Book(world.intel[side]);
    const targets: ReadonlyMap<string, Target> = new Map(enemyTargets(world, side, sideOf, t).map((x) => [x.id, x]));
    for (const { groups, sides } of sectors) {
      const i = sides[0] === side ? 0 : 1;
      const tg = targets.get(`base:${groups[1 - i]!.id}`);
      if (tg && troopsAt(world.deployment, groups[i].id).length) see(book, world, tg, { level: "identified", pos: tg.pos, errorKm: 0.2, by: `Troops of ${groups[i].name}`, byCountry: groups[i].country }, t);
    }
    world = { ...world, intel: { ...world.intel, [side]: book.done() } };
  }
  return world;
}

/** One hour of fighting in one sector. */
function fight(w: World, x: Sector, t: number): World {
  const st = landState(w);
  const troops = x.groups.map((b) => troopsAt(w.deployment, b.id));
  const orders = x.groups.map((b, i) => !!st.attack[b.id] && troops[i]!.length > 0) as [boolean, boolean];
  if (!orders[0] && !orders[1]) {
    if (!st.last[x.s.id]) return w;
    const { [x.s.id]: _over, ...last } = st.last;
    return withLand(w, { last });
  }
  const km = st.km[x.s.id] ?? 0;
  const power = troops.map((u) => strengthOf(u));
  const shape = x.groups.map((b) => conditionOf(baseState(w, b.id, t)));
  const attackOf = (i: 0 | 1) => power[i]!.attack * shape[i]!, defenceOf = (i: 0 | 1) => power[i]!.defence * shape[i]!;
  // When both attack, they meet in the open, and the stronger one pushes.
  const both = orders[0] && orders[1];
  const pushed: 0 | 1 = both ? (over(attackOf(1), defenceOf(0)) > over(attackOf(0), defenceOf(1)) ? 1 : 0) : orders[1] ? 1 : 0;
  const held: 0 | 1 = pushed === 0 ? 1 : 0;
  const luck = 1 + LAND_RULES.luck * (2 * roll(w.seed, "front", x.s.id, Math.floor((t - H) / (LAND_RULES.luckH * H))) - 1);
  const ground = both ? 1 : groundFactor(x.s, km);
  const ratio = Math.min(9, over(attackOf(pushed) * luck, defenceOf(held) * ground));
  const kmDay = paceOf(x.s, ratio);
  const dir = pushed === 1 ? 1 : -1;
  const next = Math.max(-LAND_RULES.mostKm, Math.min(LAND_RULES.mostKm, km + (dir * kmDay) / 24));

  // Losses: each side by the strength of the other, spread over its units.
  const by = (v: number) => Math.max(LAND_RULES.lossLeast, Math.min(LAND_RULES.lossMost, v));
  const share: [number, number] = [0, 0];
  share[pushed] = LAND_RULES.lossAttack * by(over(1, ratio));
  share[held] = (both ? LAND_RULES.lossAttack : LAND_RULES.lossDefence) * by(ratio);
  const units = { ...w.deployment.units }, lost = { ...st.lost }, parts = { ...st.parts };
  const total: [number, number] = [0, 0];
  for (const i of [0, 1] as const) {
    for (const u of troops[i]!) {
      const due = (parts[u.id] ?? 0) + u.count * share[i];
      const n = Math.min(u.count, Math.floor(due));
      parts[u.id] = Math.round((due - n) * 1e6) / 1e6;
      if (n < 1) continue;
      units[u.id] = { ...u, count: u.count - n };
      lost[u.id] = (lost[u.id] ?? 0) + n;
      total[i] += n;
    }
  }
  const [me, them] = [x.groups[pushed], x.groups[held]];
  const shapeText = (i: 0 | 1) => (shape[i]! < 1 ? ` (${Math.round(shape[i]! * 100)}% of its strength: its supplies or command posts were hit)` : "");
  const why = [
    `${me.name} attacks with a strength of ${Math.round(power[pushed]!.attack)}${shapeText(pushed)}. ${them.name} defends with ${Math.round(power[held]!.defence)}${shapeText(held)}.`,
    both ? "Both sides attack, so nobody fights from trenches." : `The ground makes the defence ${r1(ground)} times stronger. ${x.s.why}`,
    `${luck >= 1 ? "Good" : "Bad"} luck for the attack: ${Math.round(Math.abs(luck - 1) * 100)}%.`,
    kmDay > 0 ? `So the attack is ${r1(ratio)} times as strong as the defence, and the line moves ${r1(kmDay)} km a day (at most ${x.s.pace} here).` : `So the attack is ${r1(ratio)} times as strong as the defence: not enough to move the line.`,
  ];
  let world: World = { ...w, deployment: { ...w.deployment, units } };
  world = withLand(world, {
    km: { ...st.km, [x.s.id]: Math.round(next * 1000) / 1000 }, lost, parts,
    last: { ...st.last, [x.s.id]: { s: t, attacks: orders, ratio: Math.round(ratio * 100) / 100, pushed, kmDay: r1(kmDay), lost: total, why } },
  });
  if (next !== km) {
    // Both groups move with the line.
    const bases = { ...world.deployment.bases };
    for (const b of x.groups) { const p = shifted(b, x.s.push, next - km); bases[b.id] = { ...b, lat: p.lat, lon: p.lon }; }
    world = { ...world, deployment: { ...world.deployment, bases } };
    const steps = (v: number) => Math.floor(Math.abs(v) / LAND_RULES.noteKm);
    if (steps(next) !== steps(km)) {
      const gained = next > 0 ? 1 : 0;
      for (const i of [0, 1] as const) world = addNote(world, x.sides[i], t, Math.abs(next) > Math.abs(km)
        ? `${x.s.name}: ${i === gained ? "your side has pushed the front forward" : "the enemy has pushed the front back"} ${Math.round(Math.abs(next))} km.`
        : `${x.s.name}: ${i === gained ? "the enemy is taking ground back" : "your side is taking ground back"}. The front is ${Math.round(Math.abs(next))} km from where it began.`);
    }
  }
  return stopEmpty(world, x, t);
}

/** A group with nothing left to fight with stops its attack. */
function stopEmpty(w: World, x: Sector, t: number): World {
  let world = w;
  x.groups.forEach((b, i) => {
    if (!landState(world).attack[b.id] || troopsAt(world.deployment, b.id).length) return;
    const { [b.id]: _gone, ...attack } = landState(world).attack;
    world = addNote(withLand(world, { attack }), x.sides[i]!, t, `${b.name} has no troops left and stops its attack.`);
  });
  return world;
}

// ------------------------------------------------------------------ bases the front passes

/** Bases the line has passed are lost to the side that held them, until the line moves back over them. */
function passBases(w: World, t: number, sideOf: SideOf): World {
  const st = landState(w);
  let world = w;
  for (const x of sectorsOf(w, sideOf)) {
    const km = st.km[x.s.id] ?? 0;
    const loser: 0 | 1 = km > 0 ? 0 : 1;
    const outline = landTaken(x.s, km);
    for (const b of Object.values(world.deployment.bases)) {
      if (b.atSea || b.kind === "front" || distanceM(b, x.groups[0]) > 200 * KM) continue;
      const side = sideOf(world.deployment.countries[b.country]?.mapId ?? "");
      const inside = !!outline && side === x.sides[loser] && pointInPolygon(b.lon, b.lat, [outline]);
      if (inside && !b.fallen) world = fall(world, b.id, side!, t);
      else if (!inside && b.fallen && nearSector(w, b, sideOf)?.s.id === x.s.id) world = back(world, b.id, side!, t);
      if (inside) world = leave(world, b.id, side!, t, sideOf);
    }
  }
  return world;
}

const nearSector = (w: World, b: DBase, sideOf: SideOf): Sector | undefined =>
  sectorsOf(w, sideOf).map((x) => ({ x, m: Math.min(...lineAt(x.s, 0).map((p) => distanceM(p, b))) })).sort((p, q) => p.m - q.m || p.x.s.id.localeCompare(q.x.s.id))[0]?.x;

function fall(w: World, baseId: string, side: Side, t: number): World {
  const b = w.deployment.bases[baseId]!;
  let world: World = { ...w, damage: { ...w.damage, [b.id]: 1 }, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: { ...b, fallen: true } } } };
  world = addNote(world, side, t, `${b.name} is lost: the front has passed it.`);
  return addNote(world, other(side), t, `Your side has taken ${b.name}.`);
}
function back(w: World, baseId: string, side: Side, t: number): World {
  const { fallen: _was, ...b } = w.deployment.bases[baseId]!;
  const world: World = { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: b } } };
  return addNote(addNote(world, side, t, `${b.name} is in your side's hands again.`), other(side), t, `${b.name} is in the enemy's hands again.`);
}

/** What is at a lost base leaves for the nearest base of its own side that takes it. What cannot get away is lost. */
function leave(w: World, baseId: string, side: Side, t: number, sideOf: SideOf): World {
  let world = w;
  for (const u of Object.values(w.deployment.units).filter((x) => x.base === baseId && !x.move && x.count > 0 && x.cls !== "space").sort((a, b) => a.id.localeCompare(b.id))) {
    const d = { ...world.deployment, timeS: t };
    const to = Object.values(d.bases)
      .filter((b) => b.id !== baseId && !b.fallen && !b.atSea && (!b.built || b.readyAtS <= t) && stationProblem(u, b) === null && accessProblem(d, u.country, b, sideOf) === null)
      .sort((a, b) => distanceM(a, d.bases[baseId]!) - distanceM(b, d.bases[baseId]!) || a.id.localeCompare(b.id));
    let unit: DUnit | null = null, text = "";
    if (u.cls === "aircraft" && to[0]) { unit = { ...u, base: to[0].id }; text = `${u.name} flew out to ${to[0].name}.`; }
    else {
      for (const b of to.slice(0, 5)) {
        const p = planMove(d, u.id, b.id, sideOf, true);
        if (!p.ok) continue;
        unit = { ...u, move: { ...p.value, why: p.why } };
        text = `${u.name} got away and is on its way to ${b.name}.`;
        break;
      }
    }
    world = { ...world, deployment: { ...world.deployment, units: { ...world.deployment.units, [u.id]: unit ?? { ...u, count: 0 } } } };
    if (unit) world = loadUp(world, u.id);
    world = addNote(world, side, t, unit ? text : `${u.name} could not get away and is lost.`);
  }
  return world;
}

// ------------------------------------------------------------------ adding up

/** Tanks, vehicles, guns and teams a side lost in the fighting on the ground, by equipment, most first. */
export function groundLost(w: World, side: Side, sideOf: SideOf): { equipment: string; count: number }[] {
  const by = new Map<string, number>();
  for (const [id, n] of Object.entries(landState(w).lost)) {
    const u = w.deployment.units[id];
    if (u && sideOf(u.mapId) === side) by.set(u.equipment, (by.get(u.equipment) ?? 0) + n);
  }
  return [...by].map(([equipment, count]) => ({ equipment, count })).sort((a, b) => b.count - a.count || a.equipment.localeCompare(b.equipment));
}
