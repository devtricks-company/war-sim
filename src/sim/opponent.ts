/**
 * The computer opponent. Step 8, and step 10: every country fights its own way.
 *
 * The computer plays countries, not sides: any country on either side that no player commands. How it
 * plays each one comes from the country file (its playbook), so this code names no country. Every half
 * hour each country it plays:
 *
 * 1. gives its standing orders: hide the launchers, save interceptors when stocks run low, repair the
 *    base it needs most first, help allies that run out (opponent-supply.ts);
 * 2. fires a wave of missiles and drones if it is due (opponent-waves.ts);
 * 3. tells its army groups at the front to attack or hold, and sends reserves there (opponent-land.ts);
 * 4. sends scouts, and plans an air strike on what its side has found (opponent-air.ts);
 * 5. keeps fighters on patrol over the bases that need them most (cap.ts).
 *
 * It follows the same rules as a player and gives the same orders. It uses only what its own side
 * knows: public bases, contacts, launches seen on radar, and what its own strikes did. Its targets are
 * military bases and ships only, never cities.
 */
import { EQUIPMENT_BY_ID, forceOf, wantKind, type Playbook } from "../data";
import { orderFireMode, orderHide, fireModeOf, startStock, COVER_RULES } from "./cover";
import type { DBase, LatLon, Outcome, Side, SideOf } from "./deployment";
import type { World } from "./missions";
import { RECON_RULES } from "./recon";
import { roll } from "./random";
import { airTick, scoutTick } from "./opponent-air";
import { waveTick } from "./opponent-waves";
import { upkeepTick } from "./opponent-supply";
import { canLeave, supportOf } from "./politics";
import { believedState } from "./repair";
import { believedCut, postOf } from "./network";
import { BOATS_SEEN, BOATS_UNKNOWN } from "./boats";
import { raidTick } from "./opponent-boats";
import { coastOrders, shipsOrders, subsOrders } from "./opponent-sea";
import { frontValue, groundOrders } from "./opponent-land";
import { isTorpedo } from "./undersea";
import { patrolOrders } from "./cap";
import { beforeWar } from "./prewar";

export const OPPONENT_RULES = {
  /** How often each country thinks, minutes. Countries take turns, one every five minutes. */
  thinkEveryMin: 30,
  /** A base seen sending aircraft or missiles this recently is wanted this many times more. */
  sourceH: 12,
  sourceValue: 2,
  /** The command post that runs the enemy's network is wanted this many times more, while it works. */
  postValue: 2,
  /** A base where many aircraft were seen is wanted up to twice as much: at this many aircraft. */
  fullOfAircraft: 40,
  /** A base that is a goal of the war is wanted this many times more (playbook focus, made wars only). */
  focusValue: 6,
  /** How much less a base is wanted when all its aim points are hit already. */
  damagedLess: 0.8,
  /** The same for a base it thinks has been repaired since, and for one that is still closed. */
  repairedLess: 0.4,
  closedValue: 0.7,
  /** A base in a country that may leave the war is wanted up to this much more, the lower that country's support. */
  waveringMore: 0.8,
  /** A base whose host country left: nothing takes off from there any more. */
  hostLeftValue: 0.4,
  /** Where its missiles are shot down it looks for other targets: weight of the share that got through, and what it expects before it has tried (as this many weapons, half through). */
  throughWeight: 0.6,
  expectWeapons: 6,
  /** Its choice between targets of about the same value varies by this much. */
  vary: 0.3,
  /** It fires at ships only where they were seen this recently, hours. */
  shipFreshH: 6,
} as const;

const H = 3600;
export const other = (s: Side): Side => (s === "A" ? "B" : "A");

/** What the computer remembers for a country between its turns. */
export interface Mind {
  /** When it last fired a wave, sent an air strike, and struck a fixed base from the air. */
  waveS?: number;
  strikeS?: number;
  baseS?: number;
  /** When it last sent a scout or satellite to each place (base id). */
  looked?: Readonly<Record<string, number>>;
  /** When it last sent boats to attack ships. */
  raidS?: number;
  /** When its last submarine left port. */
  subS?: number;
  /** When it last sent interceptors to an ally. */
  giftS?: number;
  /** When it last thought about where its air patrols are. */
  capS?: number;
}

export const mindOf = (w: World, iso: string): Mind => w.minds?.[iso] ?? {};
export const remember = (w: World, iso: string, m: Partial<Mind>): World => ({ ...w, minds: { ...w.minds, [iso]: { ...mindOf(w, iso), ...m } } });

/** Every country of the coalitions that is in the war, by ISO code, in a fixed order. */
export function countriesInWar(w: World, sideOf: SideOf, side?: Side): string[] {
  return Object.entries(w.deployment.countries)
    .filter(([, c]) => { const s = sideOf(c.mapId); return side ? s === side : s !== undefined; })
    .map(([iso]) => iso).sort();
}

export interface ControlOrder { ai: string[] }

/** Changes which countries the computer plays, at any moment of the war. */
export function orderControl(w: World, o: ControlOrder, sideOf: SideOf): Outcome<World> {
  const inWar = new Set(countriesInWar(w, sideOf));
  const ai = [...new Set(o.ai)].filter((iso) => inWar.has(iso)).sort();
  const names = ai.map((iso) => w.deployment.countries[iso]!.name);
  return { ok: true, value: { ...w, ai }, why: names.length ? `The computer plays ${names.join(", ")}.` : "The computer plays no country." };
}

/** The computer's turn: each country it plays thinks at its own five-minute tick of every half hour. */
export function opponentTick(w: World, t: number, sideOf: SideOf): World {
  if (!w.ai.length) return w;
  const slots = (OPPONENT_RULES.thinkEveryMin * 60) / RECON_RULES.tickS;
  const slot = Math.round(t / RECON_RULES.tickS) % slots;
  const war = !beforeWar(w);
  let world = w;
  Object.keys(w.deployment.countries).sort().forEach((iso, i) => {
    if (i % slots !== slot || !w.ai.includes(iso)) return;
    const side = sideOf(w.deployment.countries[iso]!.mapId);
    const p = forceOf(w, iso)?.playbook;
    if (!side || !p) return;
    world = standingOrders(world, iso, p, sideOf);
    world = upkeepTick(world, iso, side, sideOf, t);
    if (war) {
      world = waveTick(world, iso, side, p, sideOf, t);
      world = raidTick(world, iso, side, p, sideOf, t);
    }
    world = subsOrders(world, iso, side, p, sideOf, t);
    world = shipsOrders(world, iso, side, p, sideOf, t);
    world = coastOrders(world, iso, side, p, sideOf, t);
    world = groundOrders(world, iso, side, p, sideOf, t);
    world = scoutTick(world, iso, side, p, sideOf, t);
    if (war) {
      world = airTick(world, iso, side, p, sideOf, t);
      world = patrolOrders(world, iso, side, p, sideOf, t);
    }
  });
  return world;
}

/** Share of its starting long-range interceptors a country has left (1 when it had none). */
export function interceptorShare(w: World, iso: string): number {
  let left = 0, start = 0;
  for (const [id, n] of Object.entries(w.stocks[iso] ?? {})) {
    const e = EQUIPMENT_BY_ID.get(id);
    if (e?.kind !== "air-defence" || !COVER_RULES.holdLayers.includes(e.layer)) continue;
    left += n;
    start += startStock(w, iso, id);
  }
  return start > 0 ? left / start : 1;
}

/** Hides launchers if the country does that, and starts or stops saving interceptors. */
function standingOrders(w: World, iso: string, p: Playbook, sideOf: SideOf): World {
  let world = w;
  if (p.hides) {
    const units = Object.values(w.deployment.units)
      .filter((u) => u.country === iso && u.cls === "launcher" && !u.move && u.count > 0 && !w.cover?.[u.id]?.on && !w.deployment.bases[u.base]?.atSea).map((u) => u.id).sort();
    const r = units.length ? orderHide(world, { units, hide: true }, sideOf) : null;
    if (r?.ok) world = r.value;
  }
  const mode = interceptorShare(w, iso) <= p.saveBelow ? "save" : "all";
  if (mode !== fireModeOf(w, iso)) {
    const r = orderFireMode(world, { country: iso, mode });
    if (r.ok) world = r.value;
  }
  return world;
}

export interface Wanted { base: DBase; pos: LatLon; value: number; why: string }

/** Share of a side's missiles that got through at each enemy base so far, with a cautious guess where it has fired little. */
function throughShare(w: World, side: Side, baseId: string): number {
  let fired: number = OPPONENT_RULES.expectWeapons, through = OPPONENT_RULES.expectWeapons / 2;
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "missile" || !m.report || isTorpedo(m) || m.aim?.targetId !== `base:${baseId}`) continue;
    fired += m.aim.weapons;
    through += m.report.arrived;
  }
  return through / fired;
}

/**
 * The enemy's military bases and ships a country wants to hit, most wanted first, from what its side
 * knows: how much it wants that kind of base and that country, aircraft seen there, launches seen from
 * there, damage its side has already done, and how much of its fire got through before.
 */
export function wantedBases(w: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): Wanted[] {
  const R = OPPONENT_RULES;
  const out: Wanted[] = [];
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || sideOf(c.mapId) !== other(side)) continue;
    const want = p.wants[b.atSea ? "ships" : wantKind(b.kind)] ?? 0;
    if (want <= 0) continue;
    const contact = w.intel[side].contacts[`base:${b.id}`];
    // Fast boats are gone before a strike arrives: helicopters, patrols and guns deal with them (boats.ts).
    if (b.atSea && contact && (contact.name === BOATS_SEEN || contact.name === BOATS_UNKNOWN)) continue;
    if (b.atSea) { if (!contact || contact.goneS !== null || contact.destroyedS !== null || t - contact.seenS > R.shipFreshH * H) continue; }
    else if (b.fallen || (b.built && !contact)) continue;
    const why: string[] = [];
    let value = want * (p.against[b.country] ?? 1);
    if (b.kind === "front") {
      const f = frontValue(w, side, b.id, sideOf);
      if (f.value <= 0) continue;
      value *= f.value;
      if (f.why) why.push(f.why);
    }
    if (p.focus?.includes(b.id)) { value *= R.focusValue; why.push("a goal of the war"); }
    const aircraft = (contact?.contents ?? []).filter((x) => EQUIPMENT_BY_ID.get(x.equipment)?.kind === "aircraft").reduce((n, x) => n + x.count, 0);
    if (aircraft > 0) { value *= 1 + Math.min(1, aircraft / R.fullOfAircraft); why.push(`${aircraft} aircraft seen there`); }
    if (t - (w.sources?.[side][b.id] ?? -Infinity) <= R.sourceH * H) { value *= R.sourceValue; why.push("launches seen from there"); }
    const damage = Math.min(1, w.damage[b.id] ?? 0);
    if (damage > 0) {
      const state = believedState(w, side, b.id, t);
      value *= (1 - (state.parts.length ? R.damagedLess : R.repairedLess) * damage) * (state.closedUntilS !== null ? R.closedValue : 1);
      why.push(state.closedUntilS !== null ? "closed for now" : state.parts.length ? `${Math.round(damage * 100)}% hit already` : "hit before, but repaired since");
    }
    const host = b.atSea ? undefined : Object.keys(w.deployment.countries).find((k) => w.deployment.countries[k]!.mapId === b.hostMapId);
    if (host && w.left?.[host]) { value *= R.hostLeftValue; why.push(`${w.deployment.countries[host]!.name} left the war`); }
    else if (host && canLeave(w, host) && sideOf(b.hostMapId) === other(side)) {
      const support = supportOf(w, host);
      value *= 1 + R.waveringMore * (1 - support / 100);
      if (support < 60) why.push(`${w.deployment.countries[host]!.name} may leave the war`);
    }
    // The command post of the enemy's network: hit hard, it cuts their shared picture (src/sim/network.ts).
    if (postOf(w, b.id) && believedCut(w, side, b.id, t) === null) { value *= R.postValue; why.push(`runs ${postOf(w, b.id)!.network}`); }
    const share = throughShare(w, side, b.id);
    value *= 1 - R.throughWeight + R.throughWeight * share;
    if (share < 0.35) why.push("strong air defence");
    value *= 1 - R.vary / 2 + R.vary * roll(w.seed, "want", iso, b.id, Math.floor(t / (6 * H)));
    out.push({ base: b, pos: contact && (b.built || b.atSea) ? { lat: contact.lat, lon: contact.lon } : { lat: b.lat, lon: b.lon }, value, why: why.join(", ") });
  }
  return out.sort((a, b) => b.value - a.value || a.base.id.localeCompare(b.base.id));
}
