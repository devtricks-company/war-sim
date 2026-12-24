/**
 * The first computer opponent. Step 8.
 *
 * A side the computer plays answers strikes: an hour or more after it is struck, it fires a wave of
 * missiles and one-way drones from its launchers at the other side's military bases and ships, timed
 * to arrive together. It never targets cities. It waits a few hours between waves. A smarter opponent
 * (hiding, saving missiles, decoys) is step 10.
 *
 * All numbers are game rules in OPPONENT_RULES.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { distanceM } from "./detmath";
import { occupiedBases, type DBase, type LatLon, type Side, type SideOf } from "./deployment";
import { busyCount, launch, planLaunch, weaponsFor, type Mission, type World } from "./missions";
import { RECON_RULES, basePosition, clockText } from "./recon";
import { threatOf } from "./defence";

export const OPPONENT_RULES = {
  /** It answers this long after being struck, at the earliest. */
  answerDelayH: 1,
  /** Shortest time between two waves. */
  waveGapH: 6,
  /** Share of each launcher unit's free launchers used in one wave. */
  salvoShare: 0.25,
  /** Targets in one wave, at most. */
  maxTargets: 3,
  /** Base kinds it attacks. Cities, oil and nuclear sites are never targets. */
  targetKinds: ["air", "naval", "missile", "air-defence", "army", "command"] as readonly string[],
  /** How much it wants each target: bases that sent the strikes against it count most. */
  value: { sentStrike: 3, air: 2, atSea: 2, other: 1 },
  /** How often it thinks, minutes. */
  thinkEveryMin: 30,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");

interface Aimpoint { base: DBase; pos: LatLon; score: number }

/** Military bases and ships of the enemy, most wanted first. */
function targetsFor(w: World, side: Side, sideOf: SideOf, t: number): Aimpoint[] {
  const enemy = other(side);
  const sent = new Set<string>();
  for (const m of Object.values(w.missions)) {
    if (m.side === enemy && m.op && m.kind !== "tanker" && t - m.orderedS < 24 * H) {
      const b = w.deployment.units[m.unit]?.base;
      if (b) sent.add(b);
    }
  }
  const out: Aimpoint[] = [];
  const occupied = occupiedBases(w.deployment);
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || sideOf(c.mapId) !== enemy) continue;
    if (!b.atSea && !OPPONENT_RULES.targetKinds.includes(b.kind)) continue;
    if (b.atSea && !occupied.has(b.id)) continue;
    const v = OPPONENT_RULES.value;
    const score = (sent.has(b.id) ? v.sentStrike : 0) + (b.atSea ? v.atSea : b.kind === "air" ? v.air : v.other);
    out.push({ base: b, pos: basePosition(b, t), score });
  }
  return out.sort((a, b) => b.score - a.score || a.base.id.localeCompare(b.base.id));
}

function struckSince(w: World, side: Side, since: number, until: number): boolean {
  return w.intel[side].log.some((l) => l.s > since && l.s <= until && / was struck/.test(l.text));
}

/** The computer's turn: fire a wave if it was struck and has waited long enough. */
export function opponentTick(w: World, t: number, sideOf: SideOf): World {
  if (!w.ai.length || t % (OPPONENT_RULES.thinkEveryMin * 60) !== 0) return w;
  let world = w;
  for (const side of w.ai) {
    const last = world.waves[side].lastS;
    if (last !== null && t - last < OPPONENT_RULES.waveGapH * H) continue;
    if (!struckSince(world, side, last ?? -1, t - OPPONENT_RULES.answerDelayH * H)) continue;
    world = fireWave(world, side, sideOf, t);
  }
  return world;
}

/** Plans and fires one wave now. Exported for tests and for "the enemy answers" in the UI. */
export function fireWave(w: World, side: Side, sideOf: SideOf, t: number): World {
  const all = targetsFor(w, side, sideOf, t);
  if (!all.length) return w;
  const chosen = all.slice(0, OPPONENT_RULES.maxTargets);
  const n = w.waves[side].n + 1;
  const op = `Wave ${n}`;
  // 1. Which unit fires what at which target.
  const orders: { unit: string; weapon: string; count: number; target: Aimpoint }[] = [];
  const units = Object.values(w.deployment.units)
    .filter((u) => u.cls === "launcher" && !u.move && sideOf(u.mapId) === side && u.count > 0)
    .sort((a, b) => a.id.localeCompare(b.id));
  const stockLeft: Record<string, number> = {};
  for (const u of units) {
    const free = u.count - busyCount(w, u.id, t);
    if (free < 1) continue;
    const from = w.deployment.bases[u.base];
    if (!from) continue;
    for (const e of weaponsFor(w, u.id)) {
      if (e.kind !== "missile" && e.kind !== "drone") continue;
      const range = e.rangeKm.value * KM;
      const fits = (a: Aimpoint) => distanceM(from, a.pos) <= range
        && (e.kind === "drone" || (a.base.atSea ? e.target === "ship" : e.target === "land" || e.target === "bunker"));
      // Spread the wave over the chosen targets, in turn.
      const fitting = chosen.filter(fits);
      const target = fitting.length ? fitting[orders.length % fitting.length] : all.find(fits);
      if (!target) continue;
      const key = `${u.country}:${e.id}`;
      const left = stockLeft[key] ?? w.stocks[u.country]?.[e.id] ?? 0;
      const count = Math.min(left, Math.max(1, Math.floor(free * OPPONENT_RULES.salvoShare)));
      if (count < 1) continue;
      stockLeft[key] = left - count;
      orders.push({ unit: u.id, weapon: e.id, count, target });
      break;
    }
  }
  if (!orders.length) return w;
  // 2. Time them all to arrive together.
  const wt = { ...w, timeS: t };
  let tot = t;
  for (const o of orders) {
    const r = planLaunch(wt, { unit: o.unit, weapon: o.weapon, count: o.count, target: o.target.pos }, sideOf);
    if (r.ok) tot = Math.max(tot, r.value.missions[0]!.arriveS[1]!);
  }
  tot = Math.ceil(tot / RECON_RULES.tickS) * RECON_RULES.tickS;
  let world = wt;
  const fired: Mission[] = [];
  for (const o of orders) {
    const r = planLaunch(world, { unit: o.unit, weapon: o.weapon, count: o.count, target: o.target.pos, tot }, sideOf);
    if (!r.ok) continue;
    const m0 = r.value.missions[0]!;
    const e = EQUIPMENT_BY_ID.get(o.weapon);
    const m: Mission = {
      ...m0, op, role: "standoff",
      name: `${op} · ${o.count} × ${e?.name ?? o.weapon} at ${o.target.base.name}`,
      aim: { targetId: `base:${o.target.base.id}`, name: o.target.base.name, pos: o.target.pos, weapon: o.weapon, weapons: o.count },
    };
    world = launch(world, { missions: [m], warnings: [], why: m.why });
    fired.push(m);
  }
  if (!fired.length) return w;
  // 3. Both sides hear of it: the defender's early warning sees the launches.
  const byThreat = new Map<string, number>();
  for (const m of fired) {
    const k = threatOf(EQUIPMENT_BY_ID.get(m.equipment)) ?? "other";
    byThreat.set(k, (byThreat.get(k) ?? 0) + m.count);
  }
  const label: Record<string, string> = { ballistic: "ballistic missiles", hypersonic: "hypersonic missiles", cruise: "cruise missiles", drone: "drones", rocket: "rockets" };
  const order = Object.keys(label);
  const what = [...byThreat].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([k, c]) => `${c} ${label[k] ?? k}`).join(", ");
  const where = [...new Set(fired.map((m) => m.aim!.name))].join(", ");
  const enemy = other(side);
  const log = (s: Side, text: string) => ({ ...world.intel[s], log: [...world.intel[s].log, { s: t, text }].slice(-RECON_RULES.logLength) });
  world = {
    ...world, timeS: w.timeS,
    waves: { ...world.waves, [side]: { n, lastS: t } },
    intel: {
      ...world.intel,
      [side]: log(side, `${op} fired: ${what} at ${where}, all arriving at ${clockText(tot)}.`),
    },
  };
  world = { ...world, intel: { ...world.intel, [enemy]: log(enemy, `Incoming ${op.toLowerCase()}: ${what} toward ${where}, arriving about ${clockText(tot)}.`) } };
  return world;
}
