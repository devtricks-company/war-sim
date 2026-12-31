import {
  assign, COUNTRY_BY_ID, equipmentName, EQUIPMENT_BY_ID, forceOf, forceOnMap, REGION_BY_ID, WORLD, countryAt, SCENARIO_LIMITS,
  type Base, type BuildKind, type CheckedForces, type ForceChanges, type Scenario, type ScenarioGoal, type Side,
} from "../data";
import { BUILD_NAME, carriesAircraft, classOf, orderBuildBase, placeProblem, scenarioFiles, seaRoute, type LatLon, type Outcome, type World } from "../sim";

/**
 * Changes to a scenario in the builder (step 13), as plain functions from one scenario to the next. A change back to
 * what the country file says is taken out again, so a scenario only holds what really differs.
 */
const LIMIT = SCENARIO_LIMITS;
export const isoOf = (ref: string): string => ref.slice(0, 3);
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(Number.isFinite(n) ? n : 0)));

function patch(s: Scenario, iso: string, f: (c: ForceChanges) => ForceChanges): Scenario {
  const next = Object.fromEntries(Object.entries(f(s.changes[iso] ?? {})).filter(([, v]) => v && Object.keys(v).length > 0)) as ForceChanges;
  const { [iso]: _, ...rest } = s.changes;
  return { ...s, changes: Object.keys(next).length ? { ...rest, [iso]: next } : rest };
}

/** The country file a scenario starts from. */
export const originalOf = (s: Scenario, iso: string) => forceOf({ region: REGION_BY_ID.has(s.region) ? s.region : WORLD.id }, iso);

/** Puts a country on a side or takes it off. A country from outside the region brings the forces of the whole world with it. */
export function withCountry(s: Scenario, id: string, side: Side | "neutral"): Outcome<Scenario> {
  const name = COUNTRY_BY_ID.get(id)?.name ?? id;
  let region = s.region;
  if (side !== "neutral" && !forceOnMap({ region: REGION_BY_ID.has(region) ? region : WORLD.id }, id)) {
    if (!forceOnMap({ region: WORLD.id }, id)) return { ok: false, reason: `${name} has no forces in the game yet.` };
    region = WORLD.id;
  }
  const { A, B } = assign({ A: s.A, B: s.B, control: { mode: "A" } }, id, side);
  const why = region !== s.region ? `${name} is not part of ${REGION_BY_ID.get(s.region)?.name ?? "that region"}, so every country now has its forces from all over the world.` : "";
  return { ok: true, value: { ...s, A, B, region }, why };
}

/** Another number of a unit, or another base for it at the start. Works for units of the country file and for added ones. */
export function withUnit(s: Scenario, ref: string, x: { n?: number; base?: string }): Scenario {
  const iso = isoOf(ref), id = ref.slice(4);
  return patch(s, iso, (c) => {
    if (c.add?.some((a) => a.id === id)) {
      return { ...c, add: c.add.map((a) => (a.id === id ? { ...a, ...(x.n !== undefined ? { n: Math.max(1, clamp(x.n, LIMIT.count)) } : {}), ...(x.base !== undefined ? { base: x.base } : {}) } : a)) };
    }
    const u = originalOf(s, iso)?.units.find((y) => y.id === id);
    const now = { ...c.units?.[ref], ...(x.n !== undefined ? { n: clamp(x.n, LIMIT.count) } : {}), ...(x.base !== undefined ? { base: x.base } : {}) };
    if (u && now.n === Math.max(1, Math.round(u.count.value))) delete now.n;
    if (u && now.base === `${iso}:${u.base}`) delete now.base;
    const { [ref]: _, ...units } = c.units ?? {};
    return { ...c, units: Object.keys(now).length ? { ...units, [ref]: now } : units };
  });
}

/** A new unit of a type at a base. */
export function withAdded(s: Scenario, iso: string, equipment: string, n: number, base: string): Outcome<Scenario> {
  const all = s.changes[iso]?.add ?? [];
  if (all.length >= LIMIT.added) return { ok: false, reason: `A country can have at most ${LIMIT.added} added units.` };
  const at = scenarioFiles(s), b = [...at.A, ...at.B].find((f) => f.id === isoOf(base))?.bases.find((x) => x.id === base.slice(4));
  const why = b ? placeProblem(equipment, "This unit", b) : "That base is not in this war.";
  if (why) return { ok: false, reason: why };
  let k = 1;
  while (all.some((a) => a.id === `x${k}`)) k++;
  return { ok: true, why: "", value: patch(s, iso, (c) => ({ ...c, add: [...all, { id: `x${k}`, equipment, n: Math.max(1, clamp(n, LIMIT.count)), base }] })) };
}
export const withoutAdded = (s: Scenario, ref: string): Scenario => patch(s, isoOf(ref), (c) => ({ ...c, add: (c.add ?? []).filter((a) => a.id !== ref.slice(4)) }));

/** A stock at the start; null puts it back to what goes with the units. */
export function withStock(s: Scenario, iso: string, equipment: string, n: number | null): Scenario {
  return patch(s, iso, (c) => {
    const { [equipment]: _, ...rest } = c.stocks ?? {};
    return { ...c, stocks: n === null ? rest : { ...rest, [equipment]: clamp(n, LIMIT.stock) } };
  });
}

/** A group at sea at another place, ready to sail. */
export function withPlace(s: Scenario, ref: string, at: LatLon | null): Outcome<Scenario> {
  const iso = isoOf(ref), b = originalOf(s, iso)?.bases.find((x) => x.id === ref.slice(4));
  if (!b?.atSea) return { ok: false, reason: "Only a group at sea can be put somewhere else." };
  if (at && countryAt(at.lat, at.lon)) return { ok: false, reason: "That point is on land. Choose a point at sea." };
  if (at && !seaRoute(b, at)) return { ok: false, reason: `${b.name} cannot get there by sea.` };
  const point = at && { lat: Math.round(at.lat * 100) / 100, lon: Math.round(at.lon * 100) / 100 };
  return {
    ok: true, why: point ? `${b.name.replace(/ \(.*\)$/, "")} starts there, ready to sail.` : `${b.name.replace(/ \(.*\)$/, "")} is back where it really is.`,
    value: patch(s, iso, (c) => { const { [ref]: _, ...rest } = c.places ?? {}; return { ...c, places: point ? { ...rest, [ref]: point } : rest }; }),
  };
}

/** An extra base of a kind, under the same rules as one built during a war. */
export function withBase(s: Scenario, w: World, iso: string, at: LatLon, kind: BuildKind = "air"): Outcome<Scenario> {
  const mine = s.changes[iso]?.bases ?? [];
  if (mine.length >= LIMIT.bases) return { ok: false, reason: `A country can have at most ${LIMIT.bases} extra bases.` };
  const sides = (id: string): Side | undefined => (s.A.countries.includes(id) ? "A" : s.B.countries.includes(id) ? "B" : undefined);
  const r = orderBuildBase(w.deployment, iso, at, sides, REGION_BY_ID.get(s.region)?.held, kind);
  if (!r.ok) return r;
  // A naval base goes to the shore, not to the point itself.
  const spot = Object.values(r.value.bases).find((b) => !w.deployment.bases[b.id])!;
  let k = 1;
  while (mine.some((b) => b.id === `n${k}`)) k++;
  const name = `${w.deployment.countries[iso]?.name ?? iso} extra ${BUILD_NAME[kind]} ${k}`;
  return {
    ok: true, why: `${name} is ready from the start. Add units to it, or move them there.`,
    value: patch(s, iso, (c) => ({ ...c, bases: [...mine, { id: `n${k}`, name, lat: Math.round(spot.lat * 10000) / 10000, lon: Math.round(spot.lon * 10000) / 10000, ...(kind === "air" ? {} : { kind }) }] })),
  };
}
/** Takes an extra base away. Units that start there go back to their own base; units added there go too. */
export function withoutBase(s: Scenario, ref: string): Scenario {
  let out = patch(s, isoOf(ref), (c) => ({ ...c, bases: (c.bases ?? []).filter((b) => b.id !== ref.slice(4)) }));
  for (const iso of Object.keys(out.changes)) {
    out = patch(out, iso, (c) => ({
      ...c, add: (c.add ?? []).filter((a) => a.base !== ref),
      units: Object.fromEntries(Object.entries(c.units ?? {}).flatMap(([id, u]) => { if (u.base !== ref) return [[id, u]]; const { base: _, ...rest } = u; return Object.keys(rest).length ? [[id, rest]] : []; })),
    }));
  }
  return { ...out, goals: withoutGoalBase(out, ref) };
}
const withoutGoalBase = (s: Scenario, ref: string) => s.goals.flatMap((g): ScenarioGoal[] => {
  if (g.kind !== "named" && g.kind !== "protect") return [g];
  const bases = g.bases.filter((b) => b !== ref);
  return bases.length ? [{ ...g, bases }] : [];
});

export const resetCountry = (s: Scenario, iso: string): Scenario => patch(s, iso, () => ({}));

/** The file of a country in the war being made, with its changes. */
export function fileOf(s: Scenario, iso: string): { f: CheckedForces; side: Side } | null {
  const at = scenarioFiles(s);
  for (const side of ["A", "B"] as const) { const f = at[side].find((x) => x.id === iso); if (f) return { f, side }; }
  return null;
}
/** The countries in the war, by ISO code, side A first. */
export const countriesIn = (s: Scenario): { f: CheckedForces; side: Side }[] => { const at = scenarioFiles(s); return [...at.A.map((f) => ({ f, side: "A" as const })), ...at.B.map((f) => ({ f, side: "B" as const }))]; };

/** One line of the forces list: a unit of the country file or an added one, also when it is set to none. */
export interface UnitRow {
  ref: string;
  name: string;
  equipment: string;
  n: number;
  /** The number in the country file; null for an added unit. */
  was: number | null;
  /** Where it starts, "ISO:base". */
  base: string;
  /** It starts at another base than in the country file. */
  moved: boolean;
  /** A ship that carries aircraft sails with its own group, and satellites have no base. */
  stays: boolean;
}
export function unitRows(s: Scenario, iso: string): UnitRow[] {
  const f = originalOf(s, iso), c = s.changes[iso];
  if (!f) return [];
  const rows = f.units.map((u): UnitRow => {
    const ref = `${iso}:${u.id}`, x = c?.units?.[ref], was = Math.max(1, Math.round(u.count.value)), home = `${iso}:${u.base}`;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    return { ref, name: u.name, equipment: u.equipment, n: x?.n ?? was, was, base: x?.base ?? home, moved: x?.base !== undefined && x.base !== home, stays: carriesAircraft(u) || (!!e && classOf(e) === "space") };
  });
  return [...rows, ...(c?.add ?? []).map((a): UnitRow => ({ ref: `${iso}:${a.id}`, name: equipmentName(a.equipment), equipment: a.equipment, n: a.n, was: null, base: a.base, moved: false, stays: false }))];
}

/** A base by its full name, in the war being made. */
export function baseIn(s: Scenario, ref: string): Base | undefined {
  return fileOf(s, isoOf(ref))?.f.bases.find((b) => b.id === ref.slice(4));
}
export const baseName = (s: Scenario, ref: string): string => (baseIn(s, ref)?.name ?? ref.slice(4)).replace(/ \(.*\)$/, "");

/** What was changed in a country, one line each, with the change that takes it back. */
export function changesOf(s: Scenario, iso: string): { text: string; undo: (s: Scenario) => Scenario }[] {
  const c = s.changes[iso];
  if (!c) return [];
  const out: { text: string; undo: (s: Scenario) => Scenario }[] = [];
  for (const u of unitRows(s, iso)) {
    if (u.was === null) { out.push({ text: `Added: ${u.n} × ${u.name} at ${baseName(s, u.base)}`, undo: (x) => withoutAdded(x, u.ref) }); continue; }
    if (u.n !== u.was) out.push({ text: `${u.name}: ${u.n === 0 ? "not in this war" : u.n} (was ${u.was})`, undo: (x) => withUnit(x, u.ref, { n: u.was! }) });
    const home = originalOf(s, iso)?.units.find((y) => `${iso}:${y.id}` === u.ref)?.base;
    if (u.moved && home) out.push({ text: `${u.name}: starts at ${baseName(s, u.base)}`, undo: (x) => withUnit(x, u.ref, { base: `${iso}:${home}` }) });
  }
  for (const [id, n] of Object.entries(c.stocks ?? {})) out.push({ text: `${equipmentName(id)}: ${n.toLocaleString("en")} in stock`, undo: (x) => withStock(x, iso, id, null) });
  for (const ref of Object.keys(c.places ?? {})) out.push({ text: `${baseName(s, ref)}: starts somewhere else`, undo: (x) => { const r = withPlace(x, ref, null); return r.ok ? r.value : x; } });
  for (const b of c.bases ?? []) out.push({ text: `Extra base: ${b.name}`, undo: (x) => withoutBase(x, `${iso}:${b.id}`) });
  return out;
}
export const changeCount = (s: Scenario, iso: string): number => changesOf(s, iso).length;
/** An extra base under another name. */
export const withBaseName = (s: Scenario, ref: string, name: string): Scenario =>
  patch(s, isoOf(ref), (c) => ({ ...c, bases: (c.bases ?? []).map((b) => (b.id === ref.slice(4) ? { ...b, name: name.slice(0, 60) } : b)) }));
