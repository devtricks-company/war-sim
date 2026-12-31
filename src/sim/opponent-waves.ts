/**
 * The computer's waves of missiles and one-way drones. Step 8, smarter in step 10.
 *
 * A country that answers strikes fires a wave some time after its side was struck, then waits before
 * the next one. It picks the targets it wants most among those it can reach, gives each about as many
 * weapons as it needs to do real damage, uses the shortest-ranged missile that reaches (keeping the
 * long-ranged ones), keeps a reserve, and can let its drones arrive first to use up interceptors.
 */
import { EQUIPMENT_BY_ID, forceOf, type Equipment, type Playbook } from "../data";
import { startStock } from "./cover";
import { distanceM } from "./detmath";
import type { DUnit, Side, SideOf } from "./deployment";
import { threatOf } from "./defence";
import { fromBase, weaponStock } from "./cargo";
import { sharesOf, startPerBattery } from "./magazines";
import { busyCount, launch, perLauncher, planLaunch, weaponsFor, type Mission, type World } from "./missions";
import { mindOf, other, remember, wantedBases, type Wanted } from "./opponent";
import { RECON_RULES } from "./recon";
import { STRIKE_RULES } from "./strike";
import { clockText } from "./prewar";

export const WAVE_RULES = {
  /** It sends enough weapons to hit about this share of a target's aim points, if this share of them gets through. */
  aimShare: 0.75,
  expectThrough: 0.25,
} as const;

const H = 3600;
const KM = 1000;

/** Whether a strike of the other side reached one of this side's targets between two times. */
export function struckBetween(w: World, side: Side, since: number, until: number): boolean {
  return Object.values(w.missions).some((m) => {
    if (m.side === side || !m.report?.baseId) return false;
    const at = m.arriveS[m.targetIndex]!;
    return at > since && at <= until;
  });
}

/** Fires a wave if the country is due. */
export function waveTick(w: World, iso: string, side: Side, p: Playbook, sideOf: SideOf, t: number): World {
  if (!p.waves || p.posture === "defend") return w;
  const last = mindOf(w, iso).waveS;
  if (last !== undefined && t - last < p.waves.gapH * H) return w;
  const answer = p.waves.answerH * H;
  if (p.posture === "answer" && !struckBetween(w, side, last === undefined ? -1 : last - answer, t - answer)) return w;
  return fireWave(w, iso, sideOf, t);
}

/** Plans and fires one wave of a country now, whether it is due or not. */
export function fireWave(w0: World, iso: string, sideOf: SideOf, t: number): World {
  const country = w0.deployment.countries[iso];
  const side = country ? sideOf(country.mapId) : undefined;
  const p = forceOf(w0, iso)?.playbook;
  if (!country || !side || !p?.waves) return w0;
  const w = { ...w0, timeS: t };
  const all = wantedBases(w, iso, side, p, sideOf, t);
  if (!all.length) return w0;

  // 1. Which unit fires what at which target. The largest units choose first.
  const units = Object.values(w.deployment.units)
    .filter((u) => u.country === iso && u.cls === "launcher" && !u.move && u.count > 0)
    .map((u) => ({ u, free: u.count - busyCount(w, u.id, t) })).filter((x) => x.free > 0)
    .sort((a, b) => b.free - a.free || a.u.id.localeCompare(b.u.id));
  const used: Record<string, number> = {};
  // Rocket launchers fire what is stored at their base; all others share the stock of the country.
  const pool = (u: DUnit, e: Equipment) => (fromBase(EQUIPMENT_BY_ID.get(u.equipment), e.id) ? `${u.base}|${e.id}` : e.id);
  const spare = (u: DUnit, e: Equipment) => Math.floor(weaponStock(w, u, e.id) - (used[pool(u, e)] ?? 0)
    - (fromBase(EQUIPMENT_BY_ID.get(u.equipment), e.id) ? startPerBattery(w, iso, e.id) * u.count * sharesOf(u.equipment, e.id) : startStock(w, iso, e.id)) * p.waves!.reserve);
  const chosen: { target: Wanted; need: number }[] = [];
  const orders: { unit: string; weapon: Equipment; count: number; target: Wanted }[] = [];
  for (const { u, free } of units) {
    const from = w.deployment.bases[u.base];
    if (!from) continue;
    const arms = weaponsFor(w, u.id).filter((e) => spare(u, e) > 0);
    /** The shortest-ranged weapon that reaches: the long-ranged ones are kept for far targets. */
    const weaponFor = (x: Wanted) => arms
      .filter((e) => (e.kind === "drone" || (e.kind === "missile" && (x.base.atSea ? e.target === "ship" : e.target === "land" || e.target === "bunker"))) && distanceM(from, x.pos) <= e.rangeKm.value * KM)
      .sort((a, b) => rangeOf(a) - rangeOf(b) || a.id.localeCompare(b.id))[0];
    let pick = chosen.find((c) => c.need > 0 && weaponFor(c.target));
    if (!pick && chosen.length < p.waves.targets) {
      const next = all.find((x) => !chosen.some((c) => c.target === x) && weaponFor(x));
      if (next) {
        const aimPoints = next.base.atSea ? 4 : STRIKE_RULES.aimPoints[next.base.kind] ?? 6;
        pick = { target: next, need: Math.ceil((aimPoints * WAVE_RULES.aimShare) / WAVE_RULES.expectThrough) };
        chosen.push(pick);
      }
    }
    pick ??= chosen.find((c) => weaponFor(c.target));
    if (!pick) continue;
    const weapon = weaponFor(pick.target)!;
    const count = Math.min(spare(u, weapon), Math.max(1, Math.floor(free * p.waves.share)) * perLauncher(u, weapon.id));
    used[pool(u, weapon)] = (used[pool(u, weapon)] ?? 0) + count;
    pick.need -= count;
    orders.push({ unit: u.id, weapon, count, target: pick.target });
  }
  if (!orders.length) return w0;

  // 2. Time them to arrive together, the drones a little earlier if that is how the country fights.
  const lead = (e: Equipment) => (e.kind === "drone" && orders.some((o) => o.weapon.kind === "missile") ? p.waves!.dronesFirstMin * 60 : 0);
  let tot = t;
  for (const o of orders) {
    const r = planLaunch(w, { unit: o.unit, weapon: o.weapon.id, count: o.count, target: o.target.pos }, sideOf);
    if (r.ok) tot = Math.max(tot, r.value.missions[0]!.arriveS[1]! + lead(o.weapon));
  }
  tot = Math.ceil(tot / RECON_RULES.tickS) * RECON_RULES.tickS;
  const n = w.waves[side].n + 1;
  const op = `Wave ${n}`;
  let world: World = w;
  const fired: Mission[] = [];
  for (const o of orders) {
    const r = planLaunch(world, { unit: o.unit, weapon: o.weapon.id, count: o.count, target: o.target.pos, tot: tot - lead(o.weapon) }, sideOf);
    if (!r.ok) continue;
    const m0 = r.value.missions[0]!;
    const m: Mission = {
      ...m0, op, role: "standoff",
      name: `${op} · ${o.count} × ${o.weapon.name} at ${o.target.base.name}`,
      why: `${m0.why} Target chosen by value${o.target.why ? `: ${o.target.why}` : ""}.`,
      aim: { targetId: `base:${o.target.base.id}`, name: o.target.base.name, pos: o.target.pos, weapon: o.weapon.id, weapons: o.count },
    };
    world = launch(world, { missions: [m], warnings: [], why: m.why });
    fired.push(m);
  }
  if (!fired.length) return w0;

  // 3. Both sides hear of it: the defender's early warning sees the launches being prepared.
  const byThreat = new Map<string, number>();
  for (const m of fired) {
    const k = threatOf(EQUIPMENT_BY_ID.get(m.equipment)) ?? "other";
    byThreat.set(k, (byThreat.get(k) ?? 0) + m.count);
  }
  const order = Object.keys(THREAT_WORDS);
  const what = [...byThreat].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([k, c]) => `${c} ${c === 1 ? (THREAT_WORDS[k] ?? k).replace(/s$/, "") : THREAT_WORDS[k] ?? k}`).join(", ");
  const where = [...new Set(fired.map((m) => m.aim!.name))].join(", ");
  const log = (s: Side, text: string) => ({ ...world.intel[s], log: [...world.intel[s].log, { s: t, text }].slice(-RECON_RULES.logLength) });
  world = {
    ...world, timeS: w0.timeS,
    waves: { ...world.waves, [side]: { n, lastS: t } },
    intel: { ...world.intel, [side]: log(side, `${op} fired by ${country.name}: ${what} at ${where}, arriving at ${clockText(tot, w)}.`) },
  };
  world = { ...world, intel: { ...world.intel, [other(side)]: log(other(side), `Incoming ${op.toLowerCase()}: ${what} from ${country.name} toward ${where}, arriving about ${clockText(tot, w)}.`) } };
  return remember(world, iso, { waveS: t });
}

const THREAT_WORDS: Record<string, string> = { ballistic: "ballistic missiles", hypersonic: "hypersonic missiles", cruise: "cruise missiles", drone: "drones", rocket: "rockets" };

const rangeOf = (e: Equipment) => (e.kind === "missile" || e.kind === "drone" ? e.rangeKm.value : 0);
