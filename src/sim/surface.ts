/**
 * Warships against warships (step 14).
 *
 * Groups of warships at sea look out for enemy ships by themselves, with their radars and helicopters. When
 * their side is tracking enemy ships within reach of their anti-ship missiles, whoever sees them, they fire
 * a salvo, and wait for the result before they fire again. A group can be told to hold its fire, or to go
 * after enemy ships: it then sails until its missiles reach them.
 *
 * Most warships fire their anti-ship missiles from the same cells as their other missiles. Some carry them
 * in launchers of their own on deck (SHIP_TO_SHIP in the catalogue): these are counted apart, and are full
 * again after a day in port. Fast boats and single trips from port are in boats.ts, submarines in
 * submarines.ts. The same rules hold for both sides.
 */
import { EQUIPMENT_BY_ID, shipAsw, shipToShip } from "../data";
import { BOATS_SEEN, BOATS_UNKNOWN, BOAT_RULES, isBoatGroup, raidArms, raidLoad, raidOfGroup, sailTo } from "./boats";
import { distanceM } from "./detmath";
import { RULES as DEPLOY_RULES, isSubGroup, shipsAt, type DBase, type DUnit, type LatLon, type Outcome, type Side, type SideOf } from "./deployment";
import { airborneFrom, launch, makeMission, type Mission, type World } from "./missions";
import { Book, RECON_RULES, addNote, basePosition, blur, enemyShips, see, type Contact, type Target } from "./recon";
import { roll } from "./random";
import { SEA_RULES, seenShipsName } from "./seapatrol";
import { inPort } from "./supply";
import { seaState, shipsIn, underFire, withSea } from "./undersea";
import { beforeWar, tooEarly } from "./prewar";

export const SURFACE_RULES = {
  /** Helicopters of warships look for other ships this far out, km, with this chance per five minutes. (Their own radar: BOAT_RULES.shipSeesKm.) */
  helicopterKm: 100,
  helicopterFind: 0.15,
  /** Missiles for each enemy ship in one salvo, most in one salvo, and most from one ship. Two hits put a ship out of action. */
  perShip: 4,
  most: 8,
  each: 4,
  /** A group that goes after ships stops at this share of its missiles' range, follows when they are this far from where it is heading, km, and gives up when nobody has seen them for so long, hours. */
  closeShare: 0.8,
  followKm: 4,
  lostH: 6,
  /** Hours in port to fill the launchers on deck. */
  deckReloadH: 24,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const baseIdOf = (contactId: string) => contactId.replace(/^base:/, "");

/** Missiles against ships that one warship can fire now, and from where. Null when it has no such missile at all. */
export interface ShipArms { weapon: string; name: string; rangeKm: number; left: number; full: number; deck: boolean }
export function shipArms(w: World, u: DUnit): ShipArms | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (e?.kind !== "ship" || e.boat || e.submarine) return null;
  const own = raidArms(u);
  const deck = own ? undefined : shipToShip(u.equipment);
  const m = EQUIPMENT_BY_ID.get(own?.weapon ?? deck?.weapon ?? "");
  if (m?.kind !== "missile") return null;
  if (own) return { weapon: m.id, name: m.name, rangeKm: m.rangeKm.value, left: raidLoad(w, u), full: Math.round(own.per * u.count), deck: false };
  const full = Math.round(deck!.perShip.value * u.count);
  return { weapon: m.id, name: m.name, rangeKm: m.rangeKm.value, left: Math.max(0, Math.min(full - (seaState(w).deckShots[u.id] ?? 0), w.stocks[u.country]?.[m.id] ?? 0)), full, deck: true };
}

/** The farthest a group's missiles against ships reach, km; 0 when it has none left. */
export const groupReachKm = (w: World, baseId: string): number =>
  shipsAt(w.deployment, baseId).reduce((far, u) => { const a = shipArms(w, u); return a && a.left > 0 ? Math.max(far, a.rangeKm) : far; }, 0);

/** Enemy ships a group may go after or fire at: at sea, still there, and not small boats. */
export const isPrey = (w: World, c: Contact): boolean =>
  c.kind === "base" && c.goneS === null && c.destroyedS === null && !!w.deployment.bases[baseIdOf(c.id)]?.atSea && c.name !== BOATS_SEEN && c.name !== BOATS_UNKNOWN;

export const preyName = (w: World, c: Contact): string => seenShipsName(w.deployment.bases[baseIdOf(c.id)]?.name ?? c.name, c);

// ------------------------------------------------------------------ orders

export type ShipsOrder =
  /** Stops a group that is sailing, where it is now. */
  | { base: string; act: "stop" }
  /** hold: never fires at ships by itself. fire: does so when it can (the rule at the start). */
  | { base: string; act: "hold" }
  | { base: string; act: "fire" }
  /** Goes after enemy ships, by contact id. */
  | { base: string; act: "chase"; target: string };

export function orderShips(w: World, o: ShipsOrder, sideOf: SideOf): Outcome<World> {
  const b = w.deployment.bases[o.base];
  if (!b?.atSea || isSubGroup(w.deployment, o.base)) return { ok: false, reason: "That is not a group of ships at sea." };
  const side = sideOf(w.deployment.countries[b.country]?.mapId ?? "");
  if (!side) return { ok: false, reason: `${w.deployment.countries[b.country]?.name ?? b.country} is not in the war. Put it in a coalition first.` };
  if (raidOfGroup(w, b.id)) return { ok: false, reason: `${b.name} is on an attack and finds its own way. You can call it back.` };
  const st = seaState(w);
  if (o.act === "hold" || o.act === "fire") {
    const { [b.id]: _was, ...rest } = st.holdFire;
    return {
      ok: true, value: withSea(w, { holdFire: o.act === "hold" ? { ...rest, [b.id]: true } : rest }),
      why: o.act === "hold" ? `${b.name} holds its fire: it does not attack ships by itself.` : `${b.name} fires at enemy warships that come within reach of its missiles.`,
    };
  }
  if (o.act === "stop") {
    if (!b.move) return { ok: false, reason: `${b.name} is not sailing.` };
    const here = basePosition(b, w.timeS);
    return { ok: true, why: `${b.name} stops here.`, value: endChase({ ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: { ...b, ...here, move: null } } } }, b.id) };
  }
  const early = tooEarly(w);
  if (early) return early;
  const c = w.intel[side].contacts[o.target];
  if (!c || !isPrey(w, c)) return { ok: false, reason: "Your side does not know where these ships are any more." };
  const name = preyName(w, c);
  const reach = groupReachKm(w, b.id);
  if (reach <= 0) return { ok: false, reason: `${b.name} has no missiles against ships${shipsAt(w.deployment, b.id).some((u) => shipArms(w, u)) ? " left" : ""}.` };
  if (b.readyAtS > w.timeS) return { ok: false, reason: `${b.name} is in port or in repair and cannot sail yet.` };
  const air = airborneFrom(w, b.id);
  if (air) return { ok: false, reason: air };
  const km = distanceM(basePosition(b, w.timeS), c) / KM;
  const { [b.id]: _held, ...free } = st.holdFire;
  const world = withSea(w, { chases: { ...st.chases, [b.id]: { target: c.id, name, orderedS: w.timeS } }, holdFire: free });
  const why = `${b.name} goes after ${name}, ${Math.round(km)} km away. Its missiles reach ${Math.round(reach)} km.${c.level === "suspected" ? " It fires once somebody can tell what they are." : ""}`;
  const next = steer(world, world.deployment.bases[b.id]!, side, w.timeS);
  return next ? { ok: true, value: next, why } : { ok: false, reason: `${b.name} finds no way by sea to ${name}.` };
}

const endChase = (w: World, baseId: string): World => {
  const { [baseId]: _done, ...chases } = seaState(w).chases;
  return _done ? withSea(w, { chases }) : w;
};

/** The pace of a group on its way, km/h: that of its slowest ship. */
function groupKmh(w: World, baseId: string): number {
  const kn = Math.min(...shipsAt(w.deployment, baseId).map((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "ship" ? e.maxSpeedKn.value : 20; }));
  return kn * DEPLOY_RULES.shipSpeedShare * 1.852;
}

/** Keeps a group that goes after ships on course, or stops it once its missiles reach them. Null when there is no way by sea. */
function steer(w: World, b: DBase, side: Side, t: number): World | null {
  const chase = seaState(w).chases[b.id]!;
  const c = w.intel[side].contacts[chase.target]!;
  const at = basePosition(b, t);
  const away = distanceM(at, c) / KM;
  const close = groupReachKm(w, b.id) * SURFACE_RULES.closeShare;
  if (away <= close) return b.move ? { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: { ...b, ...at, move: null } } } } : w;
  // Aircraft in the air need the deck where they left it.
  if ((b.move && distanceM(b.move.to, c) / KM <= SURFACE_RULES.followKm) || airborneFrom({ ...w, timeS: t }, b.id)) return w;
  const d = sailTo(w.deployment, b.id, { lat: c.lat, lon: c.lon }, groupKmh(w, b.id), t, `Going after ${chase.name}.`);
  return d && { ...w, deployment: d };
}

// ------------------------------------------------------------------ the clock

/** Groups of warships at one tick: they look out, sail after enemy ships, and fire. */
export function surfaceTick(w: World, t: number, sideOf: SideOf): World {
  let world = reload(w, t, sideOf);
  const groups = Object.values(world.deployment.bases).filter((b) => b.atSea && !isSubGroup(world.deployment, b.id) && !isBoatGroup(world.deployment, b.id));
  const sideOfBase = (b: DBase) => sideOf(world.deployment.countries[b.country]?.mapId ?? "");
  for (const side of ["A", "B"] as const) {
    const own = groups.filter((b) => sideOfBase(b) === side && shipsAt(world.deployment, b.id).length > 0).sort((a, b) => a.id.localeCompare(b.id));
    const theirs = groups.filter((b) => sideOfBase(b) === other(side));
    if (!own.length || !theirs.length) continue;
    world = lookout(world, side, own, theirs, t, sideOf);
    for (const g of own) {
      const chase = seaState(world).chases[g.id];
      if (chase) world = follow(world, g, side, t);
      if (!beforeWar(w) && !seaState(world).holdFire[g.id] && !raidOfGroup(world, g.id)) world = fireAt(world, world.deployment.bases[g.id]!, side, t);
    }
  }
  return world;
}

/** Launchers on deck are filled in port, a part of them every hour. */
function reload(w: World, t: number, sideOf: SideOf): World {
  const shots = seaState(w).deckShots;
  if (t % H !== 0 || !Object.keys(shots).length) return w;
  const next: Record<string, number> = {};
  for (const [id, n] of Object.entries(shots)) {
    const u = w.deployment.units[id], a = u && shipArms(w, u);
    const left = a && inPort(w, u, sideOf, t) ? n - Math.max(1, Math.ceil(a.full / SURFACE_RULES.deckReloadH)) : n;
    if (left > 0) next[id] = left;
  }
  return withSea(w, { deckShots: next });
}

/** Ships see other ships that are near, and their helicopters see somewhat farther. Attacks from port are looked for in boats.ts. */
function lookout(w: World, side: Side, own: readonly DBase[], theirs: readonly DBase[], t: number, sideOf: SideOf): World {
  const book = new Book(w.intel[side]);
  let targets: ReadonlyMap<string, Target> | null = null;
  for (const x of theirs) {
    if (raidOfGroup(w, x.id)) continue;
    const pos = basePosition(x, t);
    for (const g of own) {
      const km = distanceM(basePosition(g, t), pos) / KM;
      if (km > SURFACE_RULES.helicopterKm) continue;
      const ships = shipsAt(w.deployment, g.id);
      const near = km <= BOAT_RULES.shipSeesKm;
      const flier = near ? undefined : ships.find((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return (e?.kind === "ship" && (e.helicopters?.count.value ?? 0) > 0) || !!shipAsw(u.equipment)?.helicopters; });
      if (!near && !flier) continue;
      targets ??= new Map(enemyShips(w, side, sideOf, t).map((y) => [y.id, y]));
      const tg = targets.get(`base:${x.id}`);
      if (!tg) break;
      const old = book.contacts[tg.id];
      const tracked = !!old && old.goneS === null && t - old.seenS <= SEA_RULES.trackMin * 60;
      if (roll(w.seed, "ships-see", g.id, x.id, t) >= (near || tracked ? BOAT_RULES.warshipFind : SURFACE_RULES.helicopterFind)) continue;
      const by = near ? ships[0]!.name : `A helicopter from ${flier!.name}`;
      see(book, w, tg, { level: "identified", pos: blur(w.seed, tg.pos, 0.5, "ships-see", g.id, x.id, t), errorKm: 0.5, by, byCountry: g.country, coarse: true, ...(tracked ? { tracked: true as const } : {}) }, t);
      if (!tracked || old?.level === "suspected") book.note(t, `${by} saw ${tg.name} ${Math.round(km)} km away.`);
      break;
    }
  }
  return book.changed ? { ...w, intel: { ...w.intel, [side]: book.done() } } : w;
}

/** One step of a group that goes after ships. */
function follow(w: World, g: DBase, side: Side, t: number): World {
  const chase = seaState(w).chases[g.id]!;
  const c = w.intel[side].contacts[chase.target];
  const stop = (why: string): World => {
    const b = w.deployment.bases[g.id]!, at = basePosition(b, t);
    return addNote(endChase({ ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [b.id]: { ...b, ...at, move: null } } } }, b.id), side, t, `${g.name} ${why}`);
  };
  if (!c || !isPrey(w, c)) return stop(`stops: ${chase.name} ${c?.destroyedS ? "is sunk" : "is no longer there"}.`);
  if (t - c.seenS > SURFACE_RULES.lostH * H) return stop(`stops: nobody has seen ${chase.name} for ${SURFACE_RULES.lostH} hours.`);
  if (groupReachKm(w, g.id) <= 0) return stop("stops: it has no missiles against ships left.");
  return steer(w, w.deployment.bases[g.id]!, side, t) ?? stop(`stops: there is no way by sea to ${chase.name}.`);
}

/** A group fires a salvo at the nearest enemy ships that its side is tracking and that are within reach. */
function fireAt(w: World, g: DBase, side: Side, t: number): World {
  const armed = shipsAt(w.deployment, g.id).flatMap((u) => { const a = shipArms(w, u); return a && a.left > 0 ? [{ u, a }] : []; });
  if (!armed.length) return w;
  const at = basePosition(g, t);
  const far = Math.max(...armed.map((x) => x.a.rangeKm));
  const chase = seaState(w).chases[g.id];
  const x = Object.values(w.intel[side].contacts)
    .filter((c) => isPrey(w, c) && c.level !== "suspected" && t - c.seenS <= SEA_RULES.trackMin * 60)
    .map((c) => ({ c, km: distanceM(at, c) / KM }))
    .filter((y) => y.km <= far && !underFire(w, side, y.c.id, t, RECON_RULES.tickS))
    .sort((a, b) => Number(b.c.id === chase?.target) - Number(a.c.id === chase?.target) || a.km - b.km || a.c.id.localeCompare(b.c.id))[0];
  if (!x) return w;
  let need = Math.min(SURFACE_RULES.most, SURFACE_RULES.perShip * shipsIn(x.c));
  let world = w;
  const name = preyName(w, x.c);
  const fired: string[] = [];
  for (const { u, a } of armed) {
    const n = Math.min(need, a.left, SURFACE_RULES.each, world.stocks[u.country]?.[a.weapon] ?? 0);
    if (n < 1 || a.rangeKm < x.km) continue;
    world = salvo(world, u, a, n, x.c, name, at, x.km, side, t);
    fired.push(`${u.name} ${n} × ${a.name}`);
    need -= n;
    if (need < 1) break;
  }
  return fired.length ? addNote(world, side, t, `${g.name} fired at ${name} from ${Math.round(x.km)} km: ${fired.join(", ")}.`) : w;
}

function salvo(w: World, u: DUnit, a: ShipArms, n: number, c: Contact, name: string, from: LatLon, km: number, side: Side, t: number): World {
  const weapon = EQUIPMENT_BY_ID.get(a.weapon);
  const kmh = weapon?.kind === "missile" ? weapon.speedKmh.value : 900;
  const to = { lat: c.lat, lon: c.lon };
  const flight = Math.max(1, km / kmh * H);
  const m0 = makeMission({ ...w, timeS: t }, {
    kind: "missile", task: "launch", side, u, count: n, equipment: a.weapon, wp: [from, to], arrive: [t, t + flight], leave: [t, t + flight],
    labels: [u.name, "Ships"], targetIndex: 1, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
    why: `${c.by} is tracking ${name}, ${Math.round(km)} km away. ${u.name} fired ${n} × ${a.name} at them by itself.`,
  });
  const m: Mission = { ...m0, role: "standoff", busyUnits: 0, freeS: t, name: `${u.name}: ${n} × ${a.name} at ${name}`, aim: { targetId: c.id, name, pos: to, weapon: a.weapon, weapons: n } };
  const world = launch(w, { missions: [m], warnings: [], why: m.why });
  if (!a.deck) return world;
  // Launchers on deck are counted apart from the cells below it.
  const { cellsUsed: _c, ...rest } = world;
  const shots = seaState(w).deckShots;
  return withSea({ ...rest, ...(w.cellsUsed ? { cellsUsed: w.cellsUsed } : {}) }, { deckShots: { ...shots, [u.id]: (shots[u.id] ?? 0) + n } });
}
