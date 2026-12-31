/**
 * Coastal missiles (step 14, land part).
 *
 * Launchers on land with missiles made against ships (Bastion, Hsiung Feng 3, NSM and others) guard the sea in
 * front of them. They fire by themselves at enemy warships that their side is tracking, whoever sees them, as
 * soon as the ships are within reach, by the same rules as warships (surface.ts): about four missiles for each
 * ship, and no second salvo before the first has arrived. Their own radar sees only ships near the coast.
 *
 * They fire like any launcher: missiles from the country's stock, an hour or more to load again, time to come out
 * when they hide, and the other side may see the launch. A battery can be told to hold its fire. The computer
 * holds it until the war has begun for that country. The strike planner still fires them at a target by hand.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { closedFor } from "./repair";
import { distanceM } from "./detmath";
import type { DUnit, Outcome, Side, SideOf } from "./deployment";
import { busyCount, type World } from "./missions";
import { Book, RECON_RULES, addNote, basePosition, blur, enemyShips, see } from "./recon";
import { roll } from "./random";
import { SEA_RULES } from "./seapatrol";
import { orderPackage, singleAttack, targetFromContact } from "./strike";
import { SURFACE_RULES, isPrey, preyName } from "./surface";
import { seaState, shipsIn, underFire, withSea } from "./undersea";
import { beforeWar } from "./prewar";

export const COAST_RULES = {
  /** The radar of a battery sees ships this far out, km, with this chance per five minutes. From a mast near the beach the horizon is about this far. */
  radarKm: 40,
  radarFind: 0.5,
} as const;

const KM = 1000;

/** The missile a unit of launchers on land has against ships, or null. */
export function coastMissile(u: Pick<DUnit, "equipment" | "cls">): { id: string; name: string; rangeKm: number } | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  return u.cls === "launcher" && e?.kind === "missile" && e.target === "ship" ? { id: e.id, name: e.name, rangeKm: e.rangeKm.value } : null;
}

export interface CoastOrder { unit: string; act: "hold" | "fire" }

/** Tells a coastal battery to hold its fire, or to fire at enemy warships by itself again. */
export function orderCoast(w: World, o: CoastOrder, sideOf: SideOf): Outcome<World> {
  const u = w.deployment.units[o.unit];
  if (!u || !coastMissile(u)) return { ok: false, reason: "These launchers have no missiles against ships." };
  if (!sideOf(u.mapId)) return { ok: false, reason: `${w.deployment.countries[u.country]?.name ?? u.country} is not in the war. Put it in a coalition first.` };
  const { [u.id]: _was, ...rest } = seaState(w).coastHold;
  return {
    ok: true, value: withSea(w, { coastHold: o.act === "hold" ? { ...rest, [u.id]: true } : rest }),
    why: o.act === "hold" ? `${u.name} holds its fire: it does not attack ships by itself.` : `${u.name} fires at enemy warships that come within reach of its missiles.`,
  };
}

/** Coastal batteries that are not on the road, by id. The same until a unit changes, and asked for in every tick. */
function batteries(w: World): readonly DUnit[] {
  const all = w.deployment.units;
  let list = known.get(all);
  if (!list) known.set(all, list = Object.values(all).filter((u) => coastMissile(u) && !u.move && u.count > 0).sort((a, b) => a.id.localeCompare(b.id)));
  return list;
}
const known = new WeakMap<World["deployment"]["units"], readonly DUnit[]>();

/** Coastal batteries at one tick: their radars look out to sea, and they fire. */
export function coastTick(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  for (const side of ["A", "B"] as const) {
    const units = batteries(world).filter((u) => sideOf(u.mapId) === side && !world.deployment.bases[u.base]?.atSea);
    if (!units.length) continue;
    world = watchSea(world, side, units, t, sideOf);
    if (beforeWar(w)) continue;
    for (const u of units) if (!seaState(world).coastHold[u.id]) world = fireAt(world, u, side, t, sideOf);
  }
  return world;
}

function watchSea(w: World, side: Side, units: readonly DUnit[], t: number, sideOf: SideOf): World {
  const book = new Book(w.intel[side]);
  for (const tg of enemyShips(w, side, sideOf, t)) {
    const u = units.find((x) => distanceM(w.deployment.bases[x.base]!, tg.pos) <= COAST_RULES.radarKm * KM);
    if (!u || roll(w.seed, "coast-see", u.id, tg.id, t) >= COAST_RULES.radarFind) continue;
    const old = book.contacts[tg.id];
    const tracked = !!old && old.goneS === null && t - old.seenS <= SEA_RULES.trackMin * 60;
    const by = `The radar of ${u.name}`;
    see(book, w, tg, { level: "identified", pos: blur(w.seed, tg.pos, 0.5, "coast-see", u.id, tg.id, t), errorKm: 0.5, by, byCountry: u.country, coarse: true, ...(tracked ? { tracked: true as const } : {}) }, t);
    if (!tracked || old?.level === "suspected") book.note(t, `${by} saw ${tg.name} ${Math.round(distanceM(w.deployment.bases[u.base]!, tg.pos) / KM)} km away.`);
  }
  return book.changed ? { ...w, intel: { ...w.intel, [side]: book.done() } } : w;
}

/** A battery fires a salvo at the nearest enemy warships that its side is tracking within reach. */
function fireAt(w: World, u: DUnit, side: Side, t: number, sideOf: SideOf): World {
  const a = coastMissile(u)!;
  const at = basePosition(w.deployment.bases[u.base]!, t);
  const ready = Math.min(u.count - busyCount(w, u.id, t), w.stocks[u.country]?.[a.id] ?? 0);
  if (ready < 1 || closedFor(w, u.base, "launcher", t) !== null) return w;
  const x = Object.values(w.intel[side].contacts)
    .filter((c) => isPrey(w, c) && c.level !== "suspected" && t - c.seenS <= SEA_RULES.trackMin * 60)
    .map((c) => ({ c, km: distanceM(at, c) / KM }))
    .filter((y) => y.km <= a.rangeKm && !underFire(w, side, y.c.id, t, RECON_RULES.tickS))
    .sort((p, q) => p.km - q.km || p.c.id.localeCompare(q.c.id))[0];
  if (!x) return w;
  const n = Math.min(ready, SURFACE_RULES.most, SURFACE_RULES.perShip * shipsIn(x.c));
  const name = preyName(w, x.c);
  const r = orderPackage({ ...w, timeS: t }, side, singleAttack({ ...targetFromContact(x.c), name }, u, a.id, n), sideOf);
  if (!r.ok) return w;
  return addNote(r.value, side, t, `${u.name} fires ${n} × ${a.name} at ${name}, ${Math.round(x.km)} km away: ${x.c.by} is tracking them.`);
}
