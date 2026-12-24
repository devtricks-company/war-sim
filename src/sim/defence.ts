/**
 * Air defence against missiles and drones. Step 8.
 *
 * When missiles or one-way drones reach their target, the defending side's air defence that covers
 * the target fires at them, layer by layer: fighters first (against slow threats, if there was time
 * to scramble), then long-range systems, then medium and short range, then point defence. Each
 * system has a limited number of ready rounds per battery, reloads after a while, uses up its
 * country's stock, and can only engage so many threats at once.
 *
 * Each system fires with its own figures from the catalogue: its chance per interceptor against each
 * kind of threat, its reach, its rounds, its reload time and (where published) how many threats it
 * can engage at once. Patriot and THAAD (systemSuccess), and every US and Israeli system
 * (countrySuccess), instead have a fixed chance per threat, chosen on 20 Dec 2026.
 */
import { EQUIPMENT_BY_ID, type Equipment, type ThreatClass } from "../data";
import { distanceM } from "./detmath";
import type { DUnit, LatLon, Side, SideOf } from "./deployment";
import type { Mission, World } from "./missions";
import { basePosition, clockText, enemyTargets, isCloudy } from "./recon";
import { roll } from "./random";
import { EW_RULES, jammerOver } from "./ew";

export const DEFENCE_RULES = {
  /**
   * Systems with a fixed chance to destroy each threat they fire at, whatever the threat and however
   * many interceptors they fire at it (split evenly across those shots). Chosen on 20 Dec 2026:
   * Patriot and THAAD succeed 90% of the time. A game value, not a measured one.
   */
  systemSuccess: { thaad: 0.9, "patriot-pac3": 0.9, "patriot-pac2": 0.9 } as Record<string, number>,
  /**
   * Countries whose every air defence system (ground and on ships) has the same fixed chance per threat,
   * like systemSuccess. Chosen on 20 Dec 2026: all US and Israeli air defence succeeds 90% of the time.
   * Fighters keep fighterChance. A game value, not a measured one.
   */
  countrySuccess: { USA: 0.9, ISR: 0.9 } as Record<string, number>,
  /** Interceptors fired at one threat. */
  shotsPerThreat: { ballistic: 2, hypersonic: 2, cruise: 1, drone: 1, aircraft: 1, rocket: 1 } as Record<ThreatClass, number>,
  /** Threats one battery (or one ship) can engage in one five-minute tick when the catalogue has no published figure (targetsAtOnce): more at once get through. */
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
  /** Farthest a system defends another place from, by layer, km (long-range interceptors defend their own region). */
  coverKm: { fighter: 600, exo: 600, upper: 250, medium: 150, short: 70, point: 20 } as Record<string, number>,
  layers: ["fighter", "exo", "upper", "medium", "short", "point"] as const,
  /** Anti-radar missiles are small and fast, and dive on the radar that would guide the shot: only these layers fire at them. */
  antiRadarLayers: ["short", "point"] as readonly string[],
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
  /** Jammed by the attacker's jamming aircraft: wastes interceptors on false targets. */
  jammed?: boolean;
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
    const shots = DEFENCE_RULES.shotsPerThreat[threat];
    const fixed = DEFENCE_RULES.systemSuccess[e.id] ?? DEFENCE_RULES.countrySuccess[country];
    // Each system's own chance per interceptor against this kind of threat (the catalogue's figure).
    let chance = fixed ?? env.pk.value;
    const notes = [fixed !== undefined ? `${pct(fixed)} game chance to destroy each threat it fires at` : `${pct(chance)} chance per shot, its own figure`];
    if (!warn && (threat === "ballistic" || threat === "hypersonic") && (e.layer === "exo" || e.layer === "upper")) {
      chance *= DEFENCE_RULES.noWarning; notes.push(`× ${pct(DEFENCE_RULES.noWarning)} with no early-warning radar`);
    }
    if (cloudy && e.layer === "point") { chance *= DEFENCE_RULES.cloud; notes.push(`× ${pct(DEFENCE_RULES.cloud)} under cloud`); }
    // A fixed chance is per threat: each of its shots gets the chance that makes all of them together reach it.
    if (fixed !== undefined && shots > 1) chance = 1 - (1 - chance) ** (1 / shots);
    out.push({
      key, name: e.name, where, layer: e.layer, country, stockId: e.id,
      rounds: Math.round(batteries * e.launchersPerBattery.value * e.interceptorsPerLauncher.value),
      channels: Math.max(1, Math.round(batteries * (e.targetsAtOnce?.value ?? DEFENCE_RULES.channelsPerBattery))), resetS: e.reloadMin.value * 60,
      chance, shots, note: notes.join(" "),
    });
  };
  // Ground batteries, where they really are (they hide around their bases).
  const attacker = other(defSide);
  for (const g of enemyTargets(w, attacker, sideOf, at)) {
    // A battery that switched its radar off to escape anti-radar missiles does not fire.
    if (g.kind !== "group" || g.cls !== "air-defence" || !g.equipment || !g.unitId || !g.emits) continue;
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
  let defenders = defendersAt(w, defSide, sideOf, m.aim.pos, threat, flightS, at);
  const antiRadar = e?.kind === "missile" && e.target === "radar";
  if (antiRadar) defenders = defenders.filter((d) => DEFENCE_RULES.antiRadarLayers.includes(d.layer));
  // The attacker's jamming aircraft over the target: radars jammed, data links cut, fighters not guided in.
  const jam = jammerOver(w, m.side, m.aim.pos, at);
  const noFighters = !!jam && defenders.some((d) => d.layer === "fighter");
  if (jam) {
    defenders = defenders.filter((d) => d.layer !== "fighter").map((d) => ({
      ...d, chance: d.chance * EW_RULES.vsMissiles, channels: Math.max(1, Math.floor(d.channels * EW_RULES.cutOffChannels)),
      note: `${d.note} × ${pct(EW_RULES.vsMissiles)} jammed`, jammed: true,
    }));
  }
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
  let failed = 0, through = 0, saturated = 0, wasted = 0;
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
      // A jammed battery also fires at false targets the jamming makes.
      const extra = d.jammed ? Math.min(EW_RULES.falseTargets, ready(d) - k) : 0;
      fire(d, k + extra);
      wasted += extra;
      const t = tally.get(d.key) ?? { fired: 0, kills: 0, d };
      t.fired += k + extra;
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
  if (antiRadar) lines.push("Only short-range and point defence fire at anti-radar missiles: they are small and fast, and dive on the radar that would guide the shot.");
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
  if (jam) {
    const km = Math.round(distanceM(jam.pos, m.aim.pos) / KM);
    lines.push(`${jam.name} (${jam.mission.id}) jammed the air defence here from ${km} km: radars at ${pct(EW_RULES.vsMissiles)} of their chance, data links cut so each battery handled ${pct(EW_RULES.cutOffChannels)} as many threats at once${wasted ? `, ${wasted} interceptor${wasted === 1 ? "" : "s"} wasted on false targets` : ""}.`);
    if (noFighters) lines.push("Fighters could not be guided in: their radios were jammed.");
  }
  if (saturated) lines.push(`${saturated} got past because systems were already engaging as many threats as they can at once (each system's own limit per battery or ship; ${DEFENCE_RULES.channelsPerBattery} where none is published).`);
  const killed = n - failed - through;
  lines.push(`${through} of ${n} got through.`);
  const summary = `${n} fired: ${failed ? `${failed} failed, ` : ""}${killed} shot down, ${through} got through`;
  return { world: { ...w, defence: use, stocks }, through, lines, summary };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** For the equipment drawer: the chance an air defence system gets in battle in the game. */
export function gameChanceNote(id: string): string {
  const fixed = DEFENCE_RULES.systemSuccess[id];
  if (fixed !== undefined) return `In battle the game gives it a fixed ${pct(fixed)} chance to destroy each threat it fires at, whoever owns it (see Results, "Why?").`;
  const countries = Object.entries(DEFENCE_RULES.countrySuccess);
  const fixedFor = countries.length ? `${countries.map(([c]) => c === "USA" ? "US" : c === "ISR" ? "Israeli" : c).join(" and ")} batteries destroy ${pct(countries[0]![1])} of the threats they fire at; ` : "";
  return `In battle (see Results, "Why?"): ${fixedFor}everyone else's fire with the chances per interceptor in this table.`;
}

/** Surface-to-air chance against an aircraft: lower (EW_RULES.vsAircraft) if its own side's jamming aircraft is in the air nearby. */
export function jamFactor(w: World, m: Mission, pos: LatLon, t: number): number {
  return jammerOver(w, m.side, pos, t) ? EW_RULES.vsAircraft : 1;
}
