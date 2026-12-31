/**
 * Wars made in the scenario builder. Step 13.
 *
 * A scenario (src/data/scenario-file.ts) says who is on which side, what is different in their forces, and the
 * goals. This file turns it into country files, a campaign and the start of a war, so that the rest of the
 * engine plays it like any other war. A scenario can come from a link of another version of the game: what does
 * not fit any more is left out and reported (`scenarioProblems`), never guessed.
 */
import {
  ATTACK_GOALS, CAMPAIGN_BY_ID, COUNTRY_BY_ID, EQUIPMENT_BY_ID, REGION_BY_ID, WORLD, equipmentName, forceOnMap, isPodMissile, loadsFor, podsFor, wantKind,
  type Base, type Campaign, type CheckedForces, type Equipment, type ForceChanges, type GoalDef, type Launcher, type Scenario, type ScenarioGoal, type Sourced, type Unit,
} from "../data";
import { carriesAircraft, classOf, isFlotilla, stationProblem, type Side } from "./deployment";
import { createGame, type World } from "./missions";

export const SCENARIO_RULES = {
  /** What the computer does with a country that must attack, when its own playbook has no attack of that kind. */
  waves: { answerH: 1, gapH: 10, share: 0.35, targets: 2, dronesFirstMin: 20, reserve: 0.15 },
  air: { gapH: 8, baseGapH: 12, groups: 2, maxRisk: 0.3, supportRisk: 0.3, joint: false },
  wants: { air: 2, missile: 2, naval: 1, "air-defence": 1.5, command: 1, army: 0.5, ships: 1 },
  /** The computer plans to hit the bases of its goals in this share of the war, but leaves at least so many hours between two strikes. */
  timeForBases: 0.75,
  fastestGapH: 3,
  /** Sorties' worth of weapons that come with aircraft of a kind the country has no weapons for. */
  loadsPerAircraft: 4,
  /** Missiles for each launcher, or attacks for each ship, when no country in the game shows what is usual. */
  perLauncher: 4,
} as const;

/** The start of a war for the briefing and lists: the file of each country in it, and what no longer fits. */
export interface ScenarioFiles {
  A: CheckedForces[];
  B: CheckedForces[];
  /** Changes and countries this version of the game cannot carry out, in plain words. */
  notes: string[];
}

export const madeId = "made";
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const short = (name: string) => name.replace(/ \(.*\)$/, "");
const regionId = (s: Scenario) => (REGION_BY_ID.has(s.region) ? s.region : WORLD.id);
/** A number somebody set: it has no public source, and says so. */
const setTo = (value: number, f: CheckedForces): Sourced => ({ value, source: "Set in the scenario builder", sourceDate: f.asOf });

const USUAL = new Map<string, number>();
/** Missiles for each launcher, or interceptors for each battery, of a type: what the countries that have it have on average. */
function usualStock(e: Equipment): number {
  let r = USUAL.get(e.id);
  if (r === undefined) {
    let units = 0, stock = 0;
    for (const f of WORLD.forces) {
      const n = f.units.reduce((k, u) => k + (u.equipment === e.id ? u.count.value : 0), 0), st = f.stocks.find((x) => x.equipment === e.id)?.count.value ?? 0;
      if (n > 0 && st > 0) { units += n; stock += st; }
    }
    r = units > 0 ? stock / units : e.kind === "air-defence" ? 2 * e.launchersPerBattery.value * e.interceptorsPerLauncher.value : SCENARIO_RULES.perLauncher;
    USUAL.set(e.id, r);
  }
  return r;
}

/**
 * What comes with a rocket launcher that a country did not have before: the missiles that at least half of the
 * countries with such launchers have, as many for each pod as they have on average.
 */
function usualPods(e: Launcher): { weapon: string; perPod: number }[] {
  const have = WORLD.forces.map((f) => ({ f, pods: (weapon: string) => f.units.reduce((k, u) => k + u.count.value * podsFor(u.equipment, weapon), 0) })).filter((x) => x.pods(e.loads[0]!.weapon) > 0);
  return e.loads.flatMap(({ weapon }) => {
    let pods = 0, stock = 0, n = 0;
    for (const x of have) { const st = x.f.stocks.find((s) => s.equipment === weapon)?.count.value ?? 0; if (st > 0) { n++; stock += st; pods += x.pods(weapon); } }
    return n * 2 >= have.length && pods > 0 ? [{ weapon, perPod: stock / pods }] : [];
  });
}

/** Whether a type can be added to a country's forces in the builder. Carriers lead a group of their own, and satellites are few and in orbit. */
export function canAdd(e: Equipment): boolean {
  if (e.kind === "ship") return !e.aircraft;
  if (e.kind === "satellite" || e.kind === "warning-satellite" || e.kind === "torpedo") return false;
  // Missiles in pods come with their launcher, which is the unit.
  if (e.kind === "missile") return !isPodMissile(e.id) && e.launch === "ground" && (e.target === "land" || e.target === "bunker" || e.target === "ship");
  if (e.kind === "air-defence") return e.platform === "ground";
  return true;
}

/** Why a type cannot start at a base, or null when it can. */
export function placeProblem(equipment: string, name: string, b: Pick<Base, "name" | "kind" | "atSea">): string | null {
  const e = EQUIPMENT_BY_ID.get(equipment);
  return e ? stationProblem({ name, equipment, cls: classOf(e) }, { name: short(b.name), kind: b.kind, atSea: !!b.atSea }) : "This version of the game does not have it.";
}

const CACHE = new WeakMap<Scenario, ScenarioFiles>();
/** The country files of a scenario, with its changes carried out. */
export function scenarioFiles(s: Scenario): ScenarioFiles {
  let out = CACHE.get(s);
  if (!out) CACHE.set(s, out = build(s));
  return out;
}

function build(s: Scenario): ScenarioFiles {
  const notes: string[] = [];
  if (!REGION_BY_ID.has(s.region)) notes.push(`This version of the game has no region "${s.region}". The forces of the whole world are used.`);
  const where = { region: regionId(s) };
  const start: { f: CheckedForces; side: Side }[] = [];
  for (const side of ["A", "B"] as const) for (const id of s[side].countries) {
    const f = forceOnMap(where, id);
    if (f) start.push({ f, side }); else notes.push(`${COUNTRY_BY_ID.get(id)?.name ?? `Country ${id}`} has no forces in this version of the game and is left out.`);
  }
  // Every base first: a unit may start at an ally's.
  const bases = new Map<string, { b: Base; side: Side }>();
  const ownBases = new Map<string, Base[]>();
  for (const { f, side } of start) {
    const c = s.changes[f.id] ?? {};
    const mine = f.bases.map((b): Base => {
      const at = c.places?.[`${f.id}:${b.id}`];
      if (!at || !b.atSea) return b;
      const { readyInDays: _, ...ready } = b;
      return { ...ready, name: short(b.name), lat: at.lat, lon: at.lon }; // "(Bremerton, in maintenance)" is no longer true
    });
    for (const id of Object.keys(c.places ?? {})) if (!f.bases.some((b) => `${f.id}:${b.id}` === id && b.atSea)) notes.push(`${f.name} has no group at sea "${id}" any more.`);
    for (const x of c.bases ?? []) mine.push({ id: x.id, name: x.name, lat: x.lat, lon: x.lon, kind: x.kind ?? "air", source: "Made in the scenario builder" });
    ownBases.set(f.id, mine);
    for (const b of mine) bases.set(`${f.id}:${b.id}`, { b, side });
  }
  const files = { A: [] as CheckedForces[], B: [] as CheckedForces[] };
  for (const { f, side } of start) files[side].push(changed(s, f, side, ownBases.get(f.id)!, bases, notes));
  // Two countries that share a network in reality cannot do so across the front, and a command post must be on the same side.
  const ofA = new Set(files.A.flatMap((f) => f.network.joins ?? []));
  const alone = (f: CheckedForces, side: Side): CheckedForces => {
    const { joins, post } = f.network;
    const split = side === "B" && joins !== null && ofA.has(joins);
    const lost = post !== null && bases.get(post.base)?.side !== side;
    return split || lost ? { ...f, network: { ...f.network, joins: split ? `${joins} (${s.B.name})` : joins, post: lost ? null : post } } : f;
  };
  return { A: files.A.map((f) => alone(f, "A")), B: files.B.map((f) => alone(f, "B")), notes };
}

/** One country's file with its changes carried out. */
function changed(s: Scenario, f: CheckedForces, side: Side, mine: Base[], bases: ReadonlyMap<string, { b: Base; side: Side }>, notes: string[]): CheckedForces {
  const c: ForceChanges = s.changes[f.id] ?? {};
  /** The base a unit starts at instead, as the file writes it; null (with a note) when it cannot. */
  const baseFor = (equipment: string, name: string, ref: string): string | null => {
    const to = bases.get(ref);
    const why = !to ? "that base is not in this war" : to.side !== side ? `${short(to.b.name)} is on the other side` : placeProblem(equipment, name, to.b);
    if (why) { notes.push(`${name} (${f.name}) cannot start there: ${why.replace(/\.$/, "")}.`); return null; }
    return ref.startsWith(`${f.id}:`) ? ref.slice(4) : ref;
  };
  const units: Unit[] = [];
  for (const u of f.units) {
    const x = c.units?.[`${f.id}:${u.id}`];
    if (!x) { units.push(u); continue; }
    if (x.n === 0) continue;
    const base = x.base !== undefined && !carriesAircraft(u) ? baseFor(u.equipment, u.name, x.base) ?? u.base : u.base;
    if (x.n === undefined || x.n === Math.round(u.count.value)) { units.push({ ...u, base }); continue; }
    const { names, ...rest } = u;
    units.push({ ...rest, base, count: setTo(x.n, f), ...(names && names.length >= x.n ? { names: names.slice(0, x.n) } : {}) });
  }
  for (const id of Object.keys(c.units ?? {})) if (!f.units.some((u) => `${f.id}:${u.id}` === id)) notes.push(`${f.name} has no unit "${id}" any more: its change is left out.`);
  for (const x of c.add ?? []) {
    const e = EQUIPMENT_BY_ID.get(x.equipment);
    if (!e || !canAdd(e)) { notes.push(`${equipmentName(x.equipment)} cannot be added to ${f.name}.`); continue; }
    const base = baseFor(e.id, e.name, x.base);
    if (base !== null) units.push({ id: x.id, name: `${e.name} (added)`, equipment: e.id, count: setTo(x.n, f), base });
  }
  // Aircraft on a group at sea need the carrier they fly from.
  const decks = new Set(units.filter((u) => carriesAircraft(u)).map((u) => u.base));
  const kept = units.filter((u) => {
    const at = bases.get(u.base.includes(":") ? u.base : `${f.id}:${u.base}`)?.b;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (!at?.atSea || !e || classOf(e) !== "aircraft" || decks.has(u.base)) return true;
    notes.push(`${u.name} (${f.name}) flies from a carrier that is not in this war: it is left out.`);
    return false;
  });
  return { ...f, bases: mine, units: kept, stocks: stocksFor(f, kept, c.stocks ?? {}), playbook: playbookFor(s, f, kept, side, bases) };
}

/** Missiles, bombs and interceptors that go with the units: more or fewer launchers and batteries bring more or fewer, and a new type brings what is usual. */
function stocksFor(f: CheckedForces, units: readonly Unit[], fixed: Readonly<Record<string, number>>): CheckedForces["stocks"] {
  const count = (us: readonly Unit[]) => { const n = new Map<string, number>(); for (const u of us) n.set(u.equipment, (n.get(u.equipment) ?? 0) + u.count.value); return n; };
  const was = count(f.units), now = count(units);
  const stocks = new Map(f.stocks.map((x) => [x.equipment, x]));
  const put = (equipment: string, value: number) => stocks.set(equipment, { equipment, count: setTo(Math.max(0, Math.round(value)), f) });
  for (const id of new Set([...was.keys(), ...now.keys()])) {
    const e = EQUIPMENT_BY_ID.get(id), a = was.get(id) ?? 0, b = now.get(id) ?? 0;
    if (!e || a === b) continue;
    if (e.kind === "launcher") continue; // below: two types of launcher share their missiles
    const have = stocks.get(id)?.count.value ?? 0;
    if (classOf(e) === "launcher" || e.kind === "air-defence") {
      if (a > 0 && have > 0) put(id, (have * b) / a);
      else if (b > 0 && have === 0) put(id, usualStock(e) * b);
    } else if (a === 0 && e.kind === "ship" && e.antiShip && !(stocks.get(e.antiShip.weapon)?.count.value)) {
      put(e.antiShip.weapon, e.antiShip.perShip.value * b * SCENARIO_RULES.perLauncher);
    } else if (a === 0 && classOf(e) === "aircraft") {
      const loads = loadsFor(id);
      if (loads.length && !loads.some((l) => (stocks.get(l.weapon)?.count.value ?? 0) > 0)) put(loads[0]!.weapon, loads[0]!.perAircraft.value * b * SCENARIO_RULES.loadsPerAircraft);
    }
  }
  // Missiles in pods: more or fewer pods on launchers bring more or fewer of each type.
  const pods = (by: ReadonlyMap<string, number>, weapon: string) => [...by].reduce((k, [id, n]) => k + n * podsFor(id, weapon), 0);
  const launchers = [...new Set([...was.keys(), ...now.keys()])].flatMap((id) => { const e = EQUIPMENT_BY_ID.get(id); return e?.kind === "launcher" ? [e] : []; });
  for (const weapon of new Set(launchers.flatMap((e) => e.loads.map((l) => l.weapon)))) {
    const a = pods(was, weapon), b = pods(now, weapon), have = stocks.get(weapon)?.count.value ?? 0;
    if (a !== b && a > 0 && have > 0) put(weapon, (have * b) / a);
  }
  if (!launchers.some((e) => was.has(e.id))) for (const e of launchers) for (const x of usualPods(e)) {
    put(x.weapon, (stocks.get(x.weapon)?.count.value ?? 0) + x.perPod * (now.get(e.id) ?? 0) * e.pods.value);
  }
  for (const [id, n] of Object.entries(fixed)) if (EQUIPMENT_BY_ID.has(id)) put(id, n);
  return [...stocks.values()];
}

/** How the computer plays the country in this war: its own way, or as an attacker or defender when the scenario says so. */
function playbookFor(s: Scenario, f: CheckedForces, units: readonly Unit[], side: Side, bases: ReadonlyMap<string, { b: Base; side: Side }>): CheckedForces["playbook"] {
  let p = f.playbook;
  const types = [...new Set(units.map((u) => u.equipment))].flatMap((id) => EQUIPMENT_BY_ID.get(id) ?? []);
  if (s.stance[side] === "defend") { const { boats: _, ...quiet } = p; p = { ...quiet, posture: "defend", joins: false }; }
  if (s.stance[side] === "attack") {
    const fires = types.some((e) => classOf(e) === "launcher" && (e.kind === "launcher" || e.kind === "drone" || (e.kind === "missile" && (e.target === "land" || e.target === "bunker"))));
    const flies = types.some((e) => e.kind === "aircraft" && loadsFor(e.id).length > 0);
    p = {
      ...p, posture: "attack", scouts: Math.max(p.scouts, types.some((e) => e.kind === "drone" || (e.kind === "aircraft" && e.role === "isr")) ? 2 : 0),
      ...(!p.waves && fires ? { waves: SCENARIO_RULES.waves } : {}), ...(!p.air && flies ? { air: SCENARIO_RULES.air } : {}),
      wants: Object.values(p.wants).some((x) => x > 0) ? p.wants : SCENARIO_RULES.wants,
    };
  }
  // With many bases to hit in a short war, a country that must reach the goals strikes them faster than it usually does.
  const toHit = side === s.attacker ? s.goals.reduce((n, g) => n + (g.kind === "named" ? g.bases.length : g.kind === "bases" ? g.count : 0), 0) : 0;
  if (p.air && toHit) {
    const pace = Math.max(SCENARIO_RULES.fastestGapH, Math.floor((s.days * 24 * SCENARIO_RULES.timeForBases) / toHit));
    if (pace < p.air.baseGapH) p = { ...p, air: { ...p.air, baseGapH: pace, gapH: Math.min(p.air.gapH, pace) } };
  }
  // The computer goes for the bases its side's goals name. Oil and nuclear sites are never its targets.
  const focus = s.goals.flatMap((g) => ((side === s.attacker ? g.kind === "named" : g.kind === "protect") ? (g as { bases: string[] }).bases : []))
    .filter((id) => { const x = bases.get(id); return x && x.side !== side && x.b.kind !== "oil" && x.b.kind !== "nuclear"; });
  if (!focus.length) return p;
  const wants: Record<string, number> = { ...p.wants };
  for (const id of focus) { const k = wantKind(bases.get(id)!.b.kind); wants[k] = Math.max(wants[k] ?? 0, 0.5); }
  return { ...p, wants, focus };
}

const byIso = (fs: readonly CheckedForces[]) => Object.fromEntries(fs.map((f) => [f.id, f]));

/** The start of the war: only the countries in it. */
export function scenarioStart(s: Scenario, seed = 1): World {
  const { A, B } = scenarioFiles(s);
  return { ...createGame(seed, [...A, ...B], regionId(s)), files: byIso([...A, ...B]) };
}

/** The same with every other country of the game around it, for the map of the builder. */
export function scenarioPreview(s: Scenario): World {
  const { A, B } = scenarioFiles(s);
  const inWar = new Set([...A, ...B].map((f) => f.id));
  const all = [...A, ...B, ...WORLD.forces.filter((f) => !inWar.has(f.id))];
  return { ...createGame(1, all, regionId(s)), files: byIso(all) };
}

/** What there is on a side, for the limits of the goals and for the suggestions. */
export interface SideCount { launchers: number; aircraft: number; batteries: number; ships: number; bases: number; byKind: Partial<Record<Base["kind"], number>>; partners: number }
export function countSide(fs: readonly CheckedForces[]): SideCount {
  const out: SideCount = { launchers: 0, aircraft: 0, batteries: 0, ships: 0, bases: 0, byKind: {}, partners: fs.filter((f) => !f.politics.stays).length };
  for (const f of fs) {
    for (const u of f.units) {
      const e = EQUIPMENT_BY_ID.get(u.equipment), n = Math.max(1, Math.round(u.count.value));
      if (!e) continue;
      const cls = classOf(e);
      if (cls === "launcher") out.launchers += n;
      else if (cls === "aircraft") out.aircraft += n;
      else if (e.kind === "air-defence") out.batteries += n;
      else if (cls === "ship" && !isFlotilla(u)) out.ships += n;
    }
    for (const b of f.bases) if (!b.atSea && b.kind !== "front") { out.bases++; out.byKind[b.kind] = (out.byKind[b.kind] ?? 0) + 1; }
  }
  return out;
}

/** The sectors of the region's front where the armies of the two sides face each other, for goals about the front line. */
export function frontOf(s: Scenario): string[] {
  const { A, B } = scenarioFiles(s);
  const at = (fs: readonly CheckedForces[], id: string) => fs.some((f) => f.bases.some((b) => b.kind === "front" && `${f.id}:${b.id}` === id));
  return (REGION_BY_ID.get(regionId(s))?.fronts ?? []).filter(({ groups: [x, y] }) => (at(A, x) && at(B, y)) || (at(B, x) && at(A, y))).map((x) => x.name);
}

const KIND_WORD: Record<Base["kind"], string> = { air: "air", naval: "naval", missile: "missile", "air-defence": "air defence", army: "army", artillery: "artillery", command: "command", front: "front", nuclear: "nuclear", oil: "oil" };

/** What is wrong with a scenario: `stop` must be put right before it can be played, `notes` is good to know. */
export function scenarioProblems(s: Scenario): { stop: string[]; notes: string[] } {
  const stop: string[] = [];
  const { A, B, notes } = scenarioFiles(s);
  if (!A.length || !B.length) return { stop: [`Put at least one country on ${!A.length && !B.length ? "each side" : !A.length ? "side A" : "side B"}.`], notes };
  const attack = s.goals.filter((g) => ATTACK_GOALS.has(g.kind));
  const files = { A, B };
  const me = countSide(files[s.attacker]), them = countSide(files[other(s.attacker)]);
  if (!attack.length) stop.push(`Give ${s[s.attacker].name} at least one goal to reach.`);
  const front = frontOf(s).length;
  const has = (side: Side, id: string) => files[side].some((f) => f.bases.some((b) => `${f.id}:${b.id}` === id && !b.atSea));
  for (const g of s.goals) {
    if (g.kind === "launchers" && g.count > them.launchers) stop.push(`The goal asks for ${g.count} launchers, but the other side has ${them.launchers}.`);
    if (g.kind === "bases") {
      const n = g.baseKinds.reduce((k, x) => k + (them.byKind[x] ?? 0), 0);
      if (g.count > n) stop.push(`The goal asks for ${g.count} ${list(g.baseKinds.map((k) => KIND_WORD[k]))} bases, but the other side has ${n}.`);
    }
    if (g.kind === "destroy") {
      const n = g.what === "aircraft" ? them.aircraft : g.what === "ship" ? them.ships : them.batteries;
      if (g.count > n) stop.push(`The goal asks for ${g.count} ${g.what === "aircraft" ? "aircraft" : g.what === "ship" ? "warships" : "air defence batteries"}, but the other side has ${n}.`);
    }
    if ((g.kind === "named" || g.kind === "protect") && !g.bases.length) stop.push("Choose at least one base for the goal about chosen bases, or remove that goal.");
    if (g.kind === "named" && g.bases.some((id) => files[other(s.attacker)].some((f) => f.bases.some((b) => `${f.id}:${b.id}` === id && (b.kind === "oil" || b.kind === "nuclear"))))) notes.push("One of the chosen bases is an oil or nuclear site. The computer never strikes those, so only a person can reach that goal.");
    if (g.kind === "named" && g.bases.some((id) => !has(other(s.attacker), id))) stop.push("A base in the goals does not belong to the other side. Take it out of the goal.");
    if (g.kind === "protect" && g.bases.some((id) => !has(s.attacker, id))) stop.push(`A base to protect does not belong to ${s[s.attacker].name}. Take it out of the limit.`);
    if (g.kind === "push" && g.count > front) stop.push(front ? `The goal asks for ground in ${g.count} sectors of the front, but there are ${front}.` : "The goal asks for ground at the front, but no armies of the two sides face each other. Remove that goal.");
    if (g.kind === "line" && !front) notes.push("The limit about the front line has no effect: no armies of the two sides face each other.");
    if (g.kind === "coalition" && g.max >= me.partners) notes.push("No limit is needed for partners that leave: there are not that many that can.");
  }
  return { stop: [...new Set(stop)], notes };
}

/** Goals to begin with, from what both sides have and how long the war is. The numbers follow those of the game's own wars. */
export function suggestGoals(s: Scenario): ScenarioGoal[] {
  const { A, B } = scenarioFiles(s);
  if (!A.length || !B.length) return [];
  const files = { A, B };
  const me = countSide(files[s.attacker]), them = countSide(files[other(s.attacker)]);
  const long = Math.sqrt(s.days / 3); // twice the time is not twice the success: stocks run down
  const out: ScenarioGoal[] = [];
  const some = (n: number, share: number, max = Infinity) => Math.max(1, Math.min(Math.ceil(n * 0.8), max, Math.round(n * share * long)));
  if (them.launchers >= 10) out.push({ kind: "launchers", count: some(them.launchers, 0.08) });
  const kind = (["missile", "air", "naval", "army"] as const).reduce((a, k) => (weight(them, k) > weight(them, a) ? k : a));
  if (them.byKind[kind]) out.push({ kind: "bases", baseKinds: [kind], count: some(them.byKind[kind]!, 0.3, 10), share: 0.5 });
  if (!out.length && them.batteries) out.push({ kind: "destroy", what: "air-defence", count: some(them.batteries, 0.3) });
  out.push({ kind: "defend", count: Math.max(1, some(me.bases, 0.25)), share: 0.5 });
  if (me.aircraft >= 10) out.push({ kind: "aircraft", max: Math.max(5, some(me.aircraft, 0.15, 120)) });
  if (frontOf(s).length) out.push({ kind: "line", km: 10 });
  if (s.days >= 5 && me.partners >= 2) out.push({ kind: "coalition", max: Math.max(1, Math.round(me.partners / 3)) });
  return out;
}
const weight = (c: SideCount, k: Base["kind"]) => (c.byKind[k] ?? 0) * (k === "missile" ? 2 : k === "air" ? 1.2 : 1);

const names = (s: Scenario, side: Side) => list(s[side].countries.map((id) => COUNTRY_BY_ID.get(id)?.name ?? id));

/** What a side is told at the start: its maker's text, or a plain one. */
export function briefingOf(s: Scenario, side: Side): string[] {
  const own = s.story[side].split(/\n+/).map((x) => x.trim()).filter(Boolean);
  // Started from one of the game's wars, with the same sides and length: its own briefing still holds.
  const from = CAMPAIGN_BY_ID.get(s.from ?? "");
  const same = from && from.lengthH === s.days * 24 && (["A", "B"] as const).every((x) => [...from.setup[x].countries].sort().join() === [...s[x].countries].sort().join());
  const days = `${s.days} day${s.days === 1 ? "" : "s"}`;
  const plain = [
    `You command ${s[side].name}: ${names(s, side)}. Against you: ${names(s, other(side))}.`,
    side === s.attacker ? `You have ${days} to reach your goals.` : `Hold out for ${days}, or force the other side to stop.`,
  ];
  return [...(own.length ? own : same ? from.briefing[side] : plain), `This war was made in the scenario builder${s.by ? ` by ${s.by}` : ""}. It is made up, and no prediction of a real one.`];
}

/** The scenario as a war that can be played. */
export function campaignOf(s: Scenario, seed = 1): Campaign {
  const goals: GoalDef[] = s.goals.map((g) => (g.kind === "defend" ? { ...g, countVsPerson: g.count } : g));
  return {
    id: madeId, region: regionId(s), name: s.name, length: `${s.days} day${s.days === 1 ? "" : "s"}`, about: "",
    setup: { A: s.A, B: s.B, control: { mode: s.player } }, attacker: s.attacker, player: s.player, seed, lengthH: s.days * 24, speed: 600,
    playMin: `${s.days * 10} to ${s.days * 15}`, briefing: { A: briefingOf(s, "A"), B: briefingOf(s, "B") }, goals, made: s,
  };
}

/** One of the game's own wars as a scenario, to change it. */
export function scenarioFrom(c: Campaign): Scenario {
  return {
    v: 1, name: `${c.name}, changed`.slice(0, 60), by: "", region: c.region, A: { ...c.setup.A }, B: { ...c.setup.B }, attacker: c.attacker, player: c.player,
    from: c.id, days: Math.max(1, Math.round(c.lengthH / 24)), story: { A: "", B: "" },
    goals: c.goals.map((g) => { if (g.kind !== "defend") return g as ScenarioGoal; const { countVsPerson: _, ...rest } = g; return rest; }),
    stance: { A: "usual", B: "usual" }, changes: {},
  };
}
