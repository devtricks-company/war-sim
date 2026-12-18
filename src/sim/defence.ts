/**
 * Air defence against missiles and drones. Step 8.
 *
 * When missiles or one-way drones reach their target, the defending side's air defence that covers
 * the target fires at them, layer by layer: fighters first (against slow threats, if there was time
 * to scramble), then long-range systems, then medium and short range, then point defence. Each
 * system has a limited number of ready rounds per battery, reloads after a while, uses up its
 * country's stock, and can only engage so many threats at once.
 *
 * The chances here are simple, rounded GAME values, the same for every country. They are not tuned to
 * match any real attack. The catalogue says only which threats a system can engage, how far it reaches,
 * its rounds and its reload time.
 */
import { EQUIPMENT_BY_ID, type Equipment, type ThreatClass } from "../data";
import { distanceM } from "./detmath";
import type { DUnit, LatLon, Side, SideOf } from "./deployment";
import type { Mission, World } from "./missions";
import { basePosition, clockText, enemyTargets, isCloudy } from "./recon";
import { roll } from "./random";

export const DEFENCE_RULES = {
  /** Game chance that one interceptor destroys one threat. Same for every system and country. */
  chance: { ballistic: 0.5, hypersonic: 0.3, cruise: 0.6, drone: 0.7, aircraft: 0.5, rocket: 0.6 } as Record<ThreatClass, number>,
  /** Interceptors fired at one threat. */
  shotsPerThreat: { ballistic: 2, hypersonic: 2, cruise: 1, drone: 1, aircraft: 1, rocket: 1 } as Record<ThreatClass, number>,
  /** Threats one battery (or one ship) can engage in one five-minute tick: more at once get through. */
  channelsPerBattery: 6,
  /** Game chance a missile or drone works all the way to the target. */
  reliability: 0.9,
  /** Without an early-warning radar, long-range systems see ballistic missiles late. */
  noWarning: 0.75,
  /** Point defence that also aims by camera works less well under cloud. */
  cloud: 0.8,
  /** Fighters: share of free fighters that scramble, shots each, chance per shot, and the flight time they need. */
  fighterAlertShare: 0.25,
  fighterShots: 2,
  fighterChance: { drone: 0.6, cruise: 0.5 } as Partial<Record<ThreatClass, number>>,
  scrambleMin: 30,
  /** Hours before scrambled fighters can do it again. */
  fighterResetH: 3,
  /** A defender's jamming of an attacking aircraft package: surface-to-air chance multiplied by this. */
  jammed: 0.5,
  jamKm: 150,
  /** Farthest a system defends another place from, by layer, km (long-range interceptors defend their own region). */
  coverKm: { fighter: 600, exo: 600, upper: 250, medium: 150, short: 70, point: 20 } as Record<string, number>,
  layers: ["fighter", "exo", "upper", "medium", "short", "point"] as const,
} as const;

const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");

export type Layer = (typeof DEFENCE_RULES.layers)[number];

/** What a defender used, kept between ticks: rounds fired since the last reload. */
export interface DefenceUse { used: number; sinceS: number }

/** One air defence system that can fire at a threat. */
interface Defender {
  key: string;
  name: string;
  where: string;
  layer: Layer;
  country: string;
  /** Catalogue id of the interceptor (for stock), or null for fighters. */
  stockId: string | null;
  rounds: number;
  channels: number;
  resetS: number;
  chance: number;
  shots: number;
  note: string;
}

export function threatOf(e: Equipment | undefined): ThreatClass | null {
  if (e?.kind === "missile") return e.threat;
  if (e?.kind === "drone") return "drone";
  return null;
}

/** Whether the defending side has an early-warning radar left. */
function hasWarning(w: World, side: Side, sideOf: SideOf): boolean {
  return Object.values(w.deployment.units).some((u) => u.count > 0 && sideOf(u.mapId) === side && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "radar");
}

/** Every system of the defending side that can fire at this threat class over this point, outermost first. */
function defendersAt(w: World, defSide: Side, sideOf: SideOf, p: LatLon, threat: ThreatClass, flightS: number, at: number): Defender[] {
  const out: Defender[] = [];
  const warn = hasWarning(w, defSide, sideOf);
  const cloudy = isCloudy(w.seed, p.lat, p.lon, at);
  const add = (key: string, e: Equipment, batteries: number, country: string, pos: LatLon, where: string) => {
    if (e.kind !== "air-defence" || batteries < 1) return;
    const env = e.envelopes.find((v) => v.threat === threat);
    if (!env || distanceM(pos, p) > Math.min(env.rangeKm.value, DEFENCE_RULES.coverKm[e.layer]!) * KM) return;
    let chance = DEFENCE_RULES.chance[threat];
    const notes = [`${pct(chance)} game chance per shot`];
    if (!warn && (threat === "ballistic" || threat === "hypersonic") && (e.layer === "exo" || e.layer === "upper")) {
      chance *= DEFENCE_RULES.noWarning; notes.push(`× ${pct(DEFENCE_RULES.noWarning)} with no early-warning radar`);
    }
    if (cloudy && e.layer === "point") { chance *= DEFENCE_RULES.cloud; notes.push(`× ${pct(DEFENCE_RULES.cloud)} under cloud`); }
    out.push({
      key, name: e.name, where, layer: e.layer, country, stockId: e.id,
      rounds: Math.round(batteries * e.launchersPerBattery.value * e.interceptorsPerLauncher.value),
      channels: batteries * DEFENCE_RULES.channelsPerBattery, resetS: e.reloadMin.value * 60,
      chance, shots: DEFENCE_RULES.shotsPerThreat[threat], note: notes.join(" "),
    });
  };
  // Ground batteries, where they really are (they hide around their bases).
  const attacker = other(defSide);
  for (const g of enemyTargets(w, attacker, sideOf, at)) {
    if (g.kind !== "group" || g.cls !== "air-defence" || !g.equipment || !g.unitId) continue;
    const e = EQUIPMENT_BY_ID.get(g.equipment);
    if (e) add(`${g.id}`, e, g.count, g.country, g.pos, `near ${w.deployment.bases[g.baseId]?.name ?? g.baseId}`);
  }
  // Ships carry their own systems.
  for (const u of Object.values(w.deployment.units)) {
    if (sideOf(u.mapId) !== defSide || u.count < 1 || u.move) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (e?.kind !== "ship" || !b) continue;
    for (const id of e.airDefence) {
      const ad = EQUIPMENT_BY_ID.get(id);
      if (ad) add(`${u.id}:${id}`, ad, u.count, u.country, basePosition(b, at), `on ${u.name}`);
    }
  }
  // Fighters, against slow threats, if there is time to scramble.
  const fc = DEFENCE_RULES.fighterChance[threat];
  if (fc && flightS >= DEFENCE_RULES.scrambleMin * 60) {
    for (const u of fightersOf(w, defSide, sideOf)) {
      const e = EQUIPMENT_BY_ID.get(u.equipment);
      const b = w.deployment.bases[u.base];
      if (e?.kind !== "aircraft" || !b || distanceM(basePosition(b, at), p) > Math.min(e.combatRadiusKm.value, DEFENCE_RULES.coverKm.fighter!) * KM) continue;
      const n = Math.floor(u.count * DEFENCE_RULES.fighterAlertShare);
      if (n < 1) continue;
      out.push({
        key: `fighter:${u.id}`, name: `${n} × ${e.name}`, where: `from ${b.name}`, layer: "fighter", country: u.country, stockId: null,
        rounds: n * DEFENCE_RULES.fighterShots, channels: n * DEFENCE_RULES.fighterShots, resetS: DEFENCE_RULES.fighterResetH * 3600,
        chance: fc, shots: 1, note: `${pct(fc)} game chance per shot; ${pct(DEFENCE_RULES.fighterAlertShare)} of the unit on alert`,
      });
    }
  }
  const order = (l: Layer) => DEFENCE_RULES.layers.indexOf(l);
  return out.sort((a, b) => order(a.layer) - order(b.layer) || a.key.localeCompare(b.key));
}

function fightersOf(w: World, side: Side, sideOf: SideOf): DUnit[] {
  return Object.values(w.deployment.units).filter((u) => {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    return e?.kind === "aircraft" && (e.role === "fighter" || e.role === "strike") && sideOf(u.mapId) === side && !u.move;
  });
}

export interface DefenceResult {
  world: World;
  /** Weapons that reached the target. */
  through: number;
  /** One line per step, for "Why?". */
  lines: string[];
  summary: string;
}

/**
 * The defending side fires at a salvo arriving at `at`. Uses up rounds and stock (kept in w.defence).
 * `busy` counts channels already used in this tick, shared by every salvo arriving in it.
 */
export function defend(w: World, m: Mission, at: number, sideOf: SideOf, busy: Map<string, number>): DefenceResult {
  const e = EQUIPMENT_BY_ID.get(m.aim?.weapon ?? m.equipment);
  const threat = threatOf(e);
  const n = m.aim?.weapons ?? m.count;
  const defSide = other(m.side);
  if (!threat || n < 1 || !m.aim) return { world: w, through: n, lines: [], summary: "" };
  const flightS = at - m.leaveS[0]!;
  const defenders = defendersAt(w, defSide, sideOf, m.aim.pos, threat, flightS, at);
  const use: Record<string, DefenceUse> = { ...w.defence };
  const stocks: Record<string, Record<string, number>> = { ...w.stocks };
  const ready = (d: Defender) => {
    const u = use[d.key];
    const used = u && at - u.sinceS < d.resetS ? u.used : 0;
    const stock = d.stockId ? stocks[d.country]?.[d.stockId] : undefined;
    return Math.max(0, Math.min(d.rounds - used, stock ?? Infinity));
  };
  const fire = (d: Defender, k: number) => {
    const u = use[d.key];
    const fresh = !u || at - u.sinceS >= d.resetS;
    use[d.key] = { used: (fresh ? 0 : u!.used) + k, sinceS: fresh ? at : u!.sinceS };
    if (d.stockId && stocks[d.country]?.[d.stockId] !== undefined) {
      stocks[d.country] = { ...stocks[d.country], [d.stockId]: stocks[d.country]![d.stockId]! - k };
    }
    busy.set(d.key, (busy.get(d.key) ?? 0) + 1);
  };
  const tally = new Map<string, { fired: number; kills: number; d: Defender }>();
  let failed = 0, through = 0, saturated = 0;
  for (let i = 0; i < n; i++) {
    if (roll(w.seed, "rel", m.id, i) >= DEFENCE_RULES.reliability) { failed++; continue; }
    let dead = false, skipped = false;
    const layersUsed = new Set<Layer>();
    for (const d of defenders) {
      if (layersUsed.has(d.layer)) continue; // each threat meets one system per layer
      if ((busy.get(d.key) ?? 0) >= d.channels) { skipped = true; continue; }
      const k = Math.min(d.shots, ready(d));
      if (k < 1) continue;
      layersUsed.add(d.layer);
      fire(d, k);
      const t = tally.get(d.key) ?? { fired: 0, kills: 0, d };
      t.fired += k;
      for (let s = 0; s < k && !dead; s++) if (roll(w.seed, "int", m.id, i, d.key, s) < d.chance) dead = true;
      if (dead) t.kills++;
      tally.set(d.key, t);
      if (dead) break;
    }
    if (!dead) { through++; if (skipped) saturated++; }
  }
  const name = e?.name ?? m.equipment;
  const lines = [`${n} × ${name} arriving at ${m.aim.name} at ${clockText(at)}.`];
  if (failed) lines.push(`${failed} failed in flight (${pct(DEFENCE_RULES.reliability)} game chance each works).`);
  if (!defenders.length) lines.push(`No air defence of the defending side covers ${m.aim.name} against this kind of threat.`);
  const merged = new Map<string, { fired: number; kills: number; d: Defender }>();
  for (const v of tally.values()) {
    const k = `${v.d.name}|${v.d.where}`;
    const x = merged.get(k);
    merged.set(k, x ? { ...x, fired: x.fired + v.fired, kills: x.kills + v.kills } : { ...v });
  }
  for (const { fired, kills, d } of merged.values()) {
    lines.push(`${d.name} ${d.where}: ${fired} shot${fired === 1 ? "" : "s"}, ${kills} destroyed (${d.note}${d.shots > 1 ? `, ${d.shots} per threat` : ""}).`);
  }
  const empty = defenders.filter((d) => !tally.has(d.key) && ready(d) < 1);
  if (empty.length) lines.push(`Out of ready rounds or stock: ${[...new Set(empty.map((d) => d.name))].join(", ")}.`);
  if (saturated) lines.push(`${saturated} got past because systems were already engaging as many threats as they can at once (${DEFENCE_RULES.channelsPerBattery} per battery or ship).`);
  const killed = n - failed - through;
  lines.push(`${through} of ${n} got through.`);
  const summary = `${n} fired: ${failed ? `${failed} failed, ` : ""}${killed} shot down, ${through} got through`;
  return { world: { ...w, defence: use, stocks }, through, lines, summary };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Surface-to-air chance against an aircraft: halved if its own side's jamming aircraft is airborne nearby. */
export function jamFactor(w: World, m: Mission, pos: LatLon, t: number, at: (m: Mission, t: number) => { status: string; position: LatLon }): number {
  for (const o of Object.values(w.missions)) {
    if (o.side !== m.side || o.kind !== "flight") continue;
    const e = EQUIPMENT_BY_ID.get(o.equipment);
    if (e?.kind !== "aircraft" || e.role !== "electronic-attack") continue;
    const s = at(o, t);
    if ((s.status === "outbound" || s.status === "holding" || s.status === "returning") && distanceM(s.position, pos) <= DEFENCE_RULES.jamKm * KM) return DEFENCE_RULES.jammed;
  }
  return 1;
}
