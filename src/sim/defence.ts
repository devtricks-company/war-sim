/**
 * Air defence against missiles and drones. Step 8.
 *
 * When missiles or one-way drones reach their target, the defending side's air defence that covers
 * the target fires at them, layer by layer: fighters first (against slow threats, if the missile was
 * seen early enough for them to take off and fly there), then long-range systems, then medium and short range, then point defence. Each
 * system has a limited number of ready rounds per battery, reloads after a while, uses up the
 * interceptors stored at its base (on ships: its country's stock), and can only engage so many threats at once.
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
import { basePosition, enemyTargets, isCloudy } from "./recon";
import { roll } from "./random";
import { EW_RULES, jammerOver } from "./ew";
import { changeDepot, isInterceptor } from "./cargo";
import { storeOf } from "./magazines";
import { selfJamOf } from "./weasel";
import { COVER_RULES, fireModeOf, startStock } from "./cover";
import { closedFor } from "./repair";
import { CAP_RULES, capKey, capLeft, engages, patrolsUp } from "./cap";
import { NETWORK_RULES, fliesLow, linkOf, radarPlaneOver, warningRadar, type Link, type Watcher } from "./network";
import { forceOf } from "../data";
import { clockText } from "./prewar";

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
  /** Fighters: share of the unit on alert, shots each, and chance per shot. */
  fighterAlertShare: 0.25,
  fighterShots: 2,
  fighterChance: { drone: 0.6, cruise: 0.5 } as Partial<Record<ThreatClass, number>>,
  /** Minutes from the alarm to take-off. NATO alert fighters have at most 15; a game value for a country at war. */
  alertMin: 10,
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
  /** The store its interceptors come from (World.depots), or null when they come straight from the country's stock. */
  store: string | null;
  rounds: number;
  channels: number;
  resetS: number;
  chance: number;
  shots: number;
  note: string;
  /** Catalogue id of the system, or of the fighter. */
  equipment: string;
  /** Where it fires from, and how far from there it can meet a threat. */
  pos: LatLon;
  reachKm: number;
  /** A patrol already in the air: how far away it is, km. The nearest fires first, before fighters that still have to take off. */
  near?: number;
  /** Jammed by the attacker's jamming aircraft: wastes interceptors on false targets. */
  jammed?: boolean;
}

/** What one battery, ship or group of fighters fired at one salvo, so the map can draw the interceptors in flight. */
export interface InterceptGroup {
  key: string;
  /** Catalogue id of the system, or of the fighter that fired. */
  equipment: string;
  country: string;
  layer: Layer;
  /** Where the interceptors left from (for fighters: their base). */
  from: LatLon;
  reachKm: number;
  /** One entry per missile or drone fired at: which one of the salvo (0 = first), interceptors fired at it, and whether they destroyed it. */
  shots: { threat: number; fired: number; hit: boolean }[];
}

/** How the defending side's fire at one salvo went, missile by missile. */
export interface Intercepts {
  /** Missiles or drones in the salvo, and which of them failed in flight on their own. */
  weapons: number;
  failed: number[];
  groups: InterceptGroup[];
}

export function threatOf(e: Equipment | undefined): ThreatClass | null {
  if (e?.kind === "missile") return e.threat;
  if (e?.kind === "drone") return "drone";
  return null;
}

/**
 * What the defenders' networks see of this attack (src/sim/network.ts). Low flyers are seen about 40 km
 * out by ground radars; farther only with a radar plane of the defender's network watching, and not
 * where jamming cuts the links. `blind` collects the systems that could have reached but saw nothing.
 */
interface Picture {
  low: boolean;
  jammed: boolean;
  watcher: (country: string) => Watcher | null;
  /** How each country is linked now: whose picture it shares, or fighting alone (its network's command post is cut). */
  link: (country: string) => Link;
  blind: string[];
  /** Networks that were cut, for the "Why?" line. */
  cut: Map<string, NonNullable<Link["cut"]>>;
}

function picture(w: World, p: LatLon, at: number, low: boolean, jammed: boolean): Picture {
  const seen = new Map<string, Watcher | null>();
  const links = new Map<string, Link>();
  const open = (u: DUnit) => closedFor(w, u.base, "aircraft", at) === null;
  const cut = new Map<string, NonNullable<Link["cut"]>>();
  const link = (country: string): Link => {
    let l = links.get(country);
    if (!l) { l = linkOf(w, country, at); links.set(country, l); }
    return l;
  };
  return {
    low, jammed, blind: [], cut, link,
    watcher: (country) => {
      const l = link(country);
      if (l.alone || l.key === null) return null;
      if (!seen.has(l.key)) seen.set(l.key, radarPlaneOver(w, country, p, at, open));
      return seen.get(l.key)!;
    },
  };
}

/** Every system of the defending side that can fire at this threat class over this point, outermost first. */
function defendersAt(w: World, defSide: Side, sideOf: SideOf, p: LatLon, threat: ThreatClass, fighters: Defender[], at: number, pic: Picture): Defender[] {
  const out: Defender[] = [...fighters];
  const cloudy = isCloudy(w, p.lat, p.lon, at);
  const add = (key: string, e: Equipment, batteries: number, country: string, pos: LatLon, where: string, store: string) => {
    if (e.kind !== "air-defence" || batteries < 1) return;
    const env = e.envelopes.find((v) => v.threat === threat);
    const km = distanceM(pos, p) / KM;
    if (!env || km > Math.min(env.rangeKm.value, DEFENCE_RULES.coverKm[e.layer]!)) return;
    // Low flyers farther than its own radar sees: only on the track of a radar plane of its network.
    let track: Watcher | null = null;
    const link = pic.link(country);
    if (link.cut) pic.cut.set(link.cut.network, link.cut);
    if (pic.low && km > NETWORK_RULES.lowSeenKm.ground) {
      track = pic.jammed ? null : pic.watcher(country);
      if (!track) { pic.blind.push(`${e.name} ${where}`); return; }
    }
    const shots = DEFENCE_RULES.shotsPerThreat[threat];
    const fixed = DEFENCE_RULES.systemSuccess[e.id] ?? DEFENCE_RULES.countrySuccess[country];
    // Each system's own chance per interceptor against this kind of threat (the catalogue's figure).
    let chance = fixed ?? env.pk.value;
    const notes = [fixed !== undefined ? `${pct(fixed)} game chance to destroy each threat it fires at` : `${pct(chance)} chance per shot, its own figure`];
    if (!warningRadar(w, country, at) && (threat === "ballistic" || threat === "hypersonic") && (e.layer === "exo" || e.layer === "upper")) {
      chance *= DEFENCE_RULES.noWarning; notes.push(`× ${pct(DEFENCE_RULES.noWarning)} with no early-warning radar`);
    }
    if (cloudy && e.layer === "point") { chance *= DEFENCE_RULES.cloud; notes.push(`× ${pct(DEFENCE_RULES.cloud)} under cloud`); }
    if (track) notes.push(`; fired on the ${track.name}'s track over the network`);
    if (link.alone) notes.push(`; fighting alone, ${pct(NETWORK_RULES.aloneChannels)} of its targets at once`);
    // A fixed chance is per threat: each of its shots gets the chance that makes all of them together reach it.
    if (fixed !== undefined && shots > 1) chance = 1 - (1 - chance) ** (1 / shots);
    out.push({
      key, name: e.name, where, layer: e.layer, country, stockId: e.id, store: isInterceptor(e.id) ? store : null,
      rounds: Math.round(batteries * e.launchersPerBattery.value * e.interceptorsPerLauncher.value),
      channels: Math.max(1, Math.round(batteries * (e.targetsAtOnce?.value ?? DEFENCE_RULES.channelsPerBattery) * (link.alone ? NETWORK_RULES.aloneChannels : 1))), resetS: e.reloadMin.value * 60,
      chance, shots, note: notes.join(" ").replace(" ;", ";"),
      equipment: e.id, pos, reachKm: Math.min(env.rangeKm.value, DEFENCE_RULES.coverKm[e.layer]!),
    });
  };
  // Ground batteries, where they really are (they hide around their bases).
  const attacker = other(defSide);
  for (const g of enemyTargets(w, attacker, sideOf, at)) {
    // A battery that switched its radar off to escape anti-radar missiles does not fire.
    if (g.kind !== "group" || g.cls !== "air-defence" || !g.equipment || !g.unitId || !g.emits) continue;
    const e = EQUIPMENT_BY_ID.get(g.equipment);
    if (e) add(`${g.id}`, e, g.count, g.country, g.pos, `near ${w.deployment.bases[g.baseId]?.name ?? g.baseId}`, g.baseId);
  }
  // Ships carry their own systems.
  for (const u of Object.values(w.deployment.units)) {
    if (sideOf(u.mapId) !== defSide || u.count < 1 || u.move) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (e?.kind !== "ship" || !b) continue;
    for (const id of e.airDefence) {
      const ad = EQUIPMENT_BY_ID.get(id);
      if (ad) add(`${u.id}:${id}`, ad, u.count, u.country, basePosition(b, at), `on ${u.name}`, storeOf(u.id));
    }
  }
  const order = (l: Layer) => DEFENCE_RULES.layers.indexOf(l);
  const near = (d: Defender) => d.near ?? 1e6;
  return out.sort((a, b) => order(a.layer) - order(b.layer) || near(a) - near(b) || a.key.localeCompare(b.key));
}

/** Aircraft that go up against missiles and drones: fighters, not aircraft made only for attacking the ground. */
export const canScramble = (e: Equipment | undefined): boolean =>
  e?.kind === "aircraft" && (e.role === "fighter" || e.role === "strike") && !e.groundAttackOnly;

/** Units of a side whose aircraft can take off now. */
function flying(w: World, side: Side, sideOf: SideOf, at: number): DUnit[] {
  return Object.values(w.deployment.units).filter((u) => u.cls === "aircraft" && u.count > 0 && !u.move && sideOf(u.mapId) === side && closedFor(w, u.base, "aircraft", at) === null);
}

/** How far from this point the side sees something that flies low, km: farther with a radar plane based near enough. */
/**
 * Fighters that can meet a slow threat: it is seen, they take off, they fly there, all before it arrives.
 * `late` says why none could, when there are fighters that cover the place.
 */
function scramble(w: World, defSide: Side, sideOf: SideOf, p: LatLon, e: Equipment, threat: ThreatClass, flightS: number, at: number, pic: Picture): { fighters: Defender[]; late: string | null } {
  const fc = DEFENCE_RULES.fighterChance[threat];
  const speed = e.kind === "missile" ? e.speedKmh.value : e.kind === "drone" ? e.cruiseSpeedKmh.value : 0;
  if (!fc || !speed) return { fighters: [], late: null };
  const units = flying(w, defSide, sideOf, at);
  const fighters: Defender[] = [];
  let late: { seenKm: number; warnS: number; by: Watcher | null } | null = null;
  let grounded: NonNullable<Link["cut"]> | null = null;
  // Patrols already in the air (cap.ts) need no time to take off. With their network cut they still have their own radar.
  for (const c of patrolsUp(w, defSide, at)) {
    const f = EQUIPMENT_BY_ID.get(c.m.equipment);
    const km = distanceM(c.pos, p) / KM;
    // A patrol that was told to leave drones or cruise missiles alone does not go for them.
    if (f?.kind !== "aircraft" || km > CAP_RULES.missilesKm || c.m.cap?.chase || !engages(c.m, threat === "drone" ? "drone" : "cruise")) continue;
    const alone = pic.link(c.m.country).alone;
    if (alone && km > CAP_RULES.radarKm) continue;
    const seenKm = alone ? CAP_RULES.radarKm : Math.max(CAP_RULES.radarKm, pic.watcher(c.m.country)?.seenKm ?? NETWORK_RULES.lowSeenKm.ground);
    if (km / f.cruiseSpeedKmh.value > Math.min(flightS / 3600, seenKm / speed)) continue;
    fighters.push({
      key: capKey(c.m), name: `${c.m.count} × ${f.name} on patrol`, where: `(${c.m.id}), ${Math.round(km)} km away`, layer: "fighter", country: c.m.country, stockId: null, store: null,
      rounds: capLeft(w, c.m) + (w.defence[capKey(c.m)]?.used ?? 0), channels: c.m.count * DEFENCE_RULES.fighterShots, resetS: Infinity,
      chance: fc, shots: 1, note: `${pct(fc)} game chance per shot; already in the air`,
      equipment: c.m.equipment, pos: c.pos, reachKm: CAP_RULES.missilesKm, near: km,
    });
  }
  for (const u of units) {
    const f = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (f?.kind !== "aircraft" || !canScramble(f) || !b) continue;
    const pos = basePosition(b, at);
    const reachKm = Math.min(f.combatRadiusKm.value, DEFENCE_RULES.coverKm.fighter!);
    const km = distanceM(pos, p) / KM;
    const n = Math.floor(u.count * DEFENCE_RULES.fighterAlertShare);
    if (n < 1 || km > reachKm) continue;
    // With its network cut and no other, no one on the ground guides fighters to a missile.
    const link = pic.link(u.country);
    if (link.alone) { grounded ??= link.cut; continue; }
    // Seen as far as a radar plane of its network sees, or only as far as ground radars see a low flyer.
    const by = pic.watcher(u.country);
    const seenKm = by?.seenKm ?? NETWORK_RULES.lowSeenKm.ground;
    const warnS = Math.min(flightS, seenKm / speed * 3600);
    if (DEFENCE_RULES.alertMin * 60 + km / f.cruiseSpeedKmh.value * 3600 > warnS) { late ??= { seenKm, warnS, by }; continue; }
    fighters.push({
      key: `fighter:${u.id}`, name: `${n} × ${f.name}`, where: `from ${b.name}`, layer: "fighter", country: u.country, stockId: null, store: null,
      rounds: n * DEFENCE_RULES.fighterShots, channels: n * DEFENCE_RULES.fighterShots, resetS: DEFENCE_RULES.fighterResetH * 3600,
      chance: fc, shots: 1, note: `${pct(fc)} game chance per shot; ${pct(DEFENCE_RULES.fighterAlertShare)} of the unit on alert`,
      equipment: u.equipment, pos, reachKm,
    });
  }
  if (fighters.length) return { fighters, late: null };
  if (grounded && !late) return { fighters, late: `Fighters stayed on the ground: with ${grounded.network} cut, no one could guide them to the ${e.kind === "drone" ? "drones" : "missiles"}.` };
  if (!late) return { fighters, late: null };
  const min = Math.max(1, Math.round(late.warnS / 60));
  const what = e.kind === "drone" ? "drones" : "missiles";
  const why = late.by ? `the ${what} were seen only ${min} min before they arrived`
    : `with no radar plane of their network near, low-flying ${what} are seen only about ${late.seenKm} km away, here ${min} min before they arrived`;
  return { fighters, late: `Fighters could not get there in time: ${why}.` };
}

export interface DefenceResult {
  world: World;
  /** Weapons that reached the target. */
  through: number;
  /** One line per step, for "Why?". */
  lines: string[];
  summary: string;
  intercepts: Intercepts;
}

/**
 * The defending side fires at a salvo arriving at `at`. Uses up rounds and stock (kept in w.defence).
 * `busy` counts channels already used in this tick, shared by every salvo arriving in it.
 */
export function defend(w: World, m: Mission, at: number, sideOf: SideOf, busy: Map<string, number>): DefenceResult {
  const e = EQUIPMENT_BY_ID.get(m.aim?.weapon ?? m.equipment);
  // A decoy looks like an aircraft on radar: the batteries fire at it as at an aircraft.
  const lure = e?.kind === "missile" ? e.decoy : undefined;
  const threat = lure ? lure.looksLike : threatOf(e);
  const n = m.aim?.weapons ?? m.count;
  const defSide = other(m.side);
  if (!threat || n < 1 || !m.aim) return { world: w, through: n, lines: [], summary: "", intercepts: { weapons: n, failed: [], groups: [] } };
  const flightS = at - m.leaveS[0]!;
  // The attacker's jamming aircraft over the target: radars jammed, data links cut, fighters not guided in.
  const jam = jammerOver(w, m.side, m.aim.pos, at);
  const pic = picture(w, m.aim.pos, at, fliesLow(e!.id), !!jam);
  const { fighters, late } = scramble(w, defSide, sideOf, m.aim.pos, e!, threat, flightS, at, pic);
  let defenders = defendersAt(w, defSide, sideOf, m.aim.pos, threat, fighters, at, pic);
  const antiRadar = e?.kind === "missile" && e.target === "radar";
  if (antiRadar) defenders = defenders.filter((d) => DEFENCE_RULES.antiRadarLayers.includes(d.layer));
  const noFighters = !!jam && defenders.some((d) => d.layer === "fighter");
  if (jam) {
    defenders = defenders.filter((d) => d.layer !== "fighter").map((d) => ({
      ...d, chance: d.chance * EW_RULES.vsMissiles, channels: Math.max(1, Math.floor(d.channels * EW_RULES.cutOffChannels)),
      note: `${d.note} × ${pct(EW_RULES.vsMissiles)} jammed`, jammed: true,
    }));
  }
  const use: Record<string, DefenceUse> = { ...w.defence };
  const stocks: Record<string, Record<string, number>> = { ...w.stocks };
  // Interceptors fired from each store so far: written back once at the end.
  const taken = new Map<string, { d: Defender; n: number }>();
  const storeKey = (d: Defender) => `${d.store}|${d.country}|${d.stockId}`;
  const ready = (d: Defender) => {
    const u = use[d.key];
    const used = u && at - u.sinceS < d.resetS ? u.used : 0;
    const stock = d.stockId ? stocks[d.country]?.[d.stockId] : undefined;
    // A country without a figure for a system never runs out of it.
    const here = stock !== undefined && d.store ? (w.depots[d.store]?.[d.country]?.[d.stockId!] ?? 0) - (taken.get(storeKey(d))?.n ?? 0) : Infinity;
    return Math.max(0, Math.min(d.rounds - used, stock ?? Infinity, here));
  };
  const fire = (d: Defender, k: number) => {
    const u = use[d.key];
    const fresh = !u || at - u.sinceS >= d.resetS;
    use[d.key] = { used: (fresh ? 0 : u!.used) + k, sinceS: fresh ? at : u!.sinceS };
    if (d.stockId && stocks[d.country]?.[d.stockId] !== undefined) {
      stocks[d.country] = { ...stocks[d.country], [d.stockId]: stocks[d.country]![d.stockId]! - k };
      if (d.store) taken.set(storeKey(d), { d, n: (taken.get(storeKey(d))?.n ?? 0) + k });
    }
    busy.set(d.key, (busy.get(d.key) ?? 0) + 1);
  };
  const tally = new Map<string, { fired: number; kills: number; d: Defender }>();
  let failed = 0, through = 0, saturated = 0, wasted = 0;
  const intercepts: Intercepts = { weapons: n, failed: [], groups: [] };
  const groups = new Map<string, InterceptGroup>();
  // Countries saving interceptors leave cheap threats to cheap defenders, and keep the last ones for the bases they protect first.
  const held = new Map<string, "cheap" | "last">();
  const cheapThreat = threat === "drone" || threat === "rocket";
  const targetBase = m.aim.targetId.startsWith("base:") ? w.deployment.bases[m.aim.targetId.slice(5)] : undefined;
  const channelFree = (d: Defender) => (busy.get(d.key) ?? 0) < d.channels;
  const holdsFire = (d: Defender): "cheap" | "last" | null => {
    if (!d.stockId || fireModeOf(w, d.country) !== "save") return null;
    if (cheapThreat && COVER_RULES.holdLayers.includes(d.layer)
      && defenders.some((x) => COVER_RULES.cheapLayers.includes(x.layer) && ready(x) > 0 && channelFree(x))) return "cheap";
    const left = stocks[d.country]?.[d.stockId];
    const guarded = !!targetBase && targetBase.country === d.country && (targetBase.atSea || !!forceOf(w, d.country)?.playbook.guards.some((k) => k === targetBase.kind));
    return left !== undefined && left <= startStock(w, d.country, d.stockId) * COVER_RULES.keepShare && (cheapThreat || !guarded) ? "last" : null;
  };
  for (let i = 0; i < n; i++) {
    // A bomb that a patrol let go has no engine to fail on the way: whether it works is rolled when it lands (strike.ts).
    if (!m.bomb && roll(w.seed, "rel", m.id, i) >= DEFENCE_RULES.reliability) { failed++; intercepts.failed.push(i); continue; }
    let dead = false, skipped = false;
    const layersUsed = new Set<Layer>();
    for (const d of defenders) {
      if (layersUsed.has(d.layer)) continue; // each threat meets one system per layer
      if ((busy.get(d.key) ?? 0) >= d.channels) { skipped = true; continue; }
      const k = Math.min(d.shots, ready(d));
      if (k < 1) continue;
      const hold = holdsFire(d);
      if (hold) { held.set(d.name, hold); continue; }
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
      let g = groups.get(d.key);
      if (!g) {
        g = { key: d.key, equipment: d.equipment, country: d.country, layer: d.layer, from: { lat: d.pos.lat, lon: d.pos.lon }, reachKm: d.reachKm, shots: [] };
        groups.set(d.key, g);
        intercepts.groups.push(g);
      }
      g.shots.push({ threat: i, fired: k + extra, hit: dead });
      if (dead) break;
    }
    if (!dead) { through++; if (skipped) saturated++; }
  }
  const name = e?.name ?? m.equipment;
  const lines = [`${n} × ${name} arriving at ${m.aim.name} at ${clockText(at, w)}.`];
  if (lure) lines.push("Decoys look like fighters on radar, so the batteries tracked them and fired at them as at aircraft.");
  if (failed) lines.push(`${failed} failed in flight (${pct(DEFENCE_RULES.reliability)} game chance each works).`);
  if (!defenders.length) lines.push(`No air defence of the defending side covers ${m.aim.name} against this kind of threat.`);
  if (antiRadar) lines.push("Only short-range and point defence fire at anti-radar missiles: they are small and fast, and dive on the radar that would guide the shot.");
  if (late && !antiRadar) lines.push(late);
  for (const c of pic.cut.values()) {
    lines.push(`${c.network} was cut: its command post, ${c.post}, had been hit and was being repaired.`);
  }
  if (pic.blind.length && !antiRadar) {
    const names = [...new Set(pic.blind)];
    const list = names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
    const what = e?.kind === "drone" ? "drones" : "missiles";
    lines.push(`Could not see them: ${list}. ${names.length > 1 ? "They are" : "It is"} more than ${NETWORK_RULES.lowSeenKm.ground} km away, and ground radars see low-flying ${what} only that far; ${jam ? "the jamming cut the radar planes' picture over the network" : `no radar plane of ${names.length > 1 ? "their" : "its"} network watched here`}.`);
  }
  const merged = new Map<string, { fired: number; kills: number; d: Defender }>();
  for (const v of tally.values()) {
    const k = `${v.d.name}|${v.d.where}`;
    const x = merged.get(k);
    merged.set(k, x ? { ...x, fired: x.fired + v.fired, kills: x.kills + v.kills } : { ...v });
  }
  for (const { fired, kills, d } of merged.values()) {
    lines.push(`${d.name} ${d.where}: ${fired} shot${fired === 1 ? "" : "s"}, ${kills} destroyed (${d.note}${d.shots > 1 ? `, ${d.shots} per threat` : ""}).`);
  }
  for (const [name, why] of held) {
    lines.push(why === "cheap" ? `${name} held fire to save interceptors: shorter-range systems or fighters could take these.` : `${name} held fire: its last interceptors are kept for missiles aimed at the bases its country protects first.`);
  }
  const empty = defenders.filter((d) => !tally.has(d.key) && ready(d) < 1);
  const none = empty.filter((d) => d.store && stocks[d.country]?.[d.stockId!] !== undefined && (w.depots[d.store]?.[d.country]?.[d.stockId!] ?? 0) - (taken.get(storeKey(d))?.n ?? 0) < 1);
  if (none.length) lines.push(`No interceptors left in the store: ${[...new Set(none.map((d) => `${d.name} ${d.where}`))].join("; ")}.`);
  const loading = empty.filter((d) => !none.includes(d));
  if (loading.length) lines.push(`Out of ready rounds or stock: ${[...new Set(loading.map((d) => d.name))].join(", ")}.`);
  if (jam) {
    const km = Math.round(distanceM(jam.pos, m.aim.pos) / KM);
    lines.push(`${jam.name} (${jam.mission.id}) jammed the air defence here from ${km} km: radars at ${pct(EW_RULES.vsMissiles)} of their chance, data links cut so each battery handled ${pct(EW_RULES.cutOffChannels)} as many threats at once${wasted ? `, ${wasted} interceptor${wasted === 1 ? "" : "s"} wasted on false targets` : ""}.`);
    if (noFighters) lines.push("Fighters could not be guided in: their radios were jammed.");
  }
  if (saturated) lines.push(`${saturated} got past because systems were already engaging as many threats as they can at once (each system's own limit per battery or ship; ${DEFENCE_RULES.channelsPerBattery} where none is published).`);
  const killed = n - failed - through;
  let depots = w.depots;
  for (const x of taken.values()) depots = changeDepot(depots, x.d.store!, x.d.country, x.d.stockId!, -x.n);
  if (lure) {
    const shots = [...tally.values()].reduce((k, v) => k + v.fired, 0);
    lines.push(`${shots} interceptor${shots === 1 ? "" : "s"} fired at the decoys${shots ? ": those rounds, and the targets each battery can engage at once, were used up for the weapons arriving in the same minutes" : ""}. ${through} of ${n} still flying.`);
    const summary = `${shots} interceptor${shots === 1 ? "" : "s"} fired at them, ${failed ? `${failed} failed, ` : ""}${killed} shot down, ${through} still flying`;
    return { world: { ...w, defence: use, stocks, depots }, through, lines, summary, intercepts };
  }
  lines.push(`${through} of ${n} got through.`);
  const summary = `${n} fired: ${failed ? `${failed} failed, ` : ""}${killed} shot down, ${through} got through`;
  return { world: { ...w, defence: use, stocks, depots }, through, lines, summary, intercepts };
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

/**
 * Surface-to-air chance against an aircraft: lower (EW_RULES.vsAircraft) if its own side's jamming
 * aircraft is in the air nearby, or (WEASEL_RULES.selfJam) if it carries its own jamming pod.
 */
export function jamFactor(w: World, m: Mission, pos: LatLon, t: number): number {
  return Math.min(jammerOver(w, m.side, pos, t) ? EW_RULES.vsAircraft : 1, selfJamOf(m));
}

/** What lowered the chance in jamFactor, for the Why? text. */
export function jamReason(w: World, m: Mission, pos: LatLon, t: number): string {
  return (jammerOver(w, m.side, pos, t) ? EW_RULES.vsAircraft : 1) <= selfJamOf(m) ? "your jamming aircraft nearby" : "its own jamming pod";
}
