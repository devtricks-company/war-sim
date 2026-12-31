/**
 * Damaged bases, repairs, and equipment that comes back. Step 11.
 *
 * Every hit on a part of a base that matters gives its engineers hours of work. Until the work is
 * done the base suffers, in one of three ways:
 *
 * - closed: a runway with more than one hit's work left stops take-offs; blocked tunnels keep a
 *   missile base's launchers from firing; wrecked piers stop ships from reloading;
 * - slow start: with the command post hit, or one hit on the runway, everything takes an hour longer
 *   to get ready;
 * - slow turnaround: with the fuel store or the workshops hit, aircraft and launchers need twice as
 *   long before they can go again.
 *
 * Small warheads give less work than large ones: a drone does not close a runway, a few missiles do.
 * A country can name one base to repair first: its work goes twice as fast. The share of a base's aim
 * points hit (World.damage, which the goals count) is a record of the war and is not repaired.
 *
 * Radars are repaired too: an early-warning radar that was hit, and an air defence battery whose radar
 * was hit by an anti-radar missile, come back after a day or two. What a bomb destroyed does not.
 *
 * The hours are game values. For comparison: air forces train to have a cratered runway usable in
 * hours, not days; struck tunnel entrances were dug open again within weeks in the real war (README).
 */
import { EQUIPMENT_BY_ID } from "../data";
import type { Outcome, Side, SideOf, UnitClass } from "./deployment";
import type { World } from "./missions";
import { addNote } from "./recon";
import { clockText } from "./prewar";

/** What a base suffers while a part of it is being repaired. */
export type PartRole = "close" | "start" | "turn";

export const REPAIR_RULES = {
  /** Hours of work one hit by a 450 kg warhead gives, and what the damage does until then, by part of the base. */
  parts: {
    "Runway and taxiways": { hours: 4, role: "close", stops: "aircraft" },
    "Tunnels and missile stores": { hours: 10, role: "close", stops: "launcher" },
    "Piers and ships in port": { hours: 12, role: "close", stops: "ship" },
    "Fuel store": { hours: 12, role: "turn" },
    "Hangars and workshops": { hours: 12, role: "turn" },
    Workshops: { hours: 12, role: "turn" },
    "Launch pads": { hours: 8, role: "turn" },
    "Gun and launcher positions": { hours: 4, role: "turn" },
    "Command and operations": { hours: 8, role: "start" },
    Command: { hours: 8, role: "start" },
    // A command post (base kind "command"). While enough work is left here, the network it runs is cut (src/sim/network.ts).
    "Command buildings": { hours: 12, role: "start" },
    Communications: { hours: 6, role: "start" },
    Bunker: { hours: 24, role: "start" },
    // An army group at the front fights with less strength while these are being replaced (src/sim/land.ts).
    "Supply dumps": { hours: 12, role: "turn" },
    "Field command posts": { hours: 8, role: "start" },
  } as Readonly<Record<string, { hours: number; role: PartRole; stops?: UnitClass }>>,
  /** Work on one part never adds up to more than this many hits. */
  maxHits: 4,
  /** A part that closes the base does so while more than this many hits' work is left on it. */
  closedAboveHits: 1,
  /** Work for a warhead of another size: by the area it destroys, (kg / 450)^(2/3), at most this many hits. */
  maxPerHit: 1.5,
  /** Repairs at the base a country repairs first go this many times faster. */
  firstFactor: 2,
  /** Hours longer to get ready while the base is slow to start. */
  slowStartH: 1,
  /** Turnaround and reloading take this many times longer while the base is slow. */
  slowTurnFactor: 2,
  /** Hours until an early-warning radar that was hit works again, and a battery whose radar an anti-radar missile hit. */
  radarBackH: 48,
  batteryBackH: 36,
} as const;

const H = 3600;

/** When the work on each damaged part of a base is done, game seconds, by the part's name. */
export type Repairs = Readonly<Record<string, number>>;

/** Equipment knocked out for a while: which unit gets how many back, and when. */
export interface OutOfAction {
  unit: string;
  count: number;
  backS: number;
  /** Hidden group (battery) it belongs to; null for radars at a base. */
  group: string | null;
}

/** How many ordinary hits' work one hit by this weapon gives (1 for a 450 kg warhead). */
export function repairSize(weapon: string): number {
  const e = EQUIPMENT_BY_ID.get(weapon);
  const kg = e && "warheadKg" in e && e.warheadKg ? e.warheadKg.value : 450;
  return Math.min(REPAIR_RULES.maxPerHit, (kg / 450) ** (2 / 3));
}

const isFirst = (w: World, baseId: string) => {
  const c = w.deployment.bases[baseId]?.country;
  return !!c && w.repairFirst?.[c] === baseId;
};
const speedOf = (first: boolean) => (first ? REPAIR_RULES.firstFactor : 1);

/** Adds the work of one hit on a part of a base. Parts that nothing depends on need none. */
export function addRepair(r: Repairs | undefined, part: string, size: number, at: number, first: boolean): Repairs {
  const rule = REPAIR_RULES.parts[part];
  const old = r ?? {};
  if (!rule) return old;
  const speed = speedOf(first);
  const left = Math.max(0, (old[part] ?? 0) - at) * speed;
  const work = Math.min(REPAIR_RULES.maxHits * rule.hours * H, left + size * rule.hours * H);
  return { ...old, [part]: Math.round(at + work / speed) };
}

/** One damaged part, for the screen. */
export interface PartState { name: string; role: PartRole; doneS: number; closedUntilS: number | null }

/** What a base can do now, given the repairs still to be done. */
export interface BaseState {
  /** Damaged parts, those that close the base first, then the ones that take longest. */
  parts: PartState[];
  /** No take-offs, launches or reloading in port until then; null when open. */
  closedUntilS: number | null;
  slowStart: boolean;
  slowTurn: boolean;
  /** When everything is repaired; null when nothing is damaged. */
  doneS: number | null;
  first: boolean;
}

function stateFrom(r: Repairs | undefined, t: number, first: boolean): BaseState {
  const parts: PartState[] = [];
  for (const [name, doneS] of Object.entries(r ?? {})) {
    const rule = REPAIR_RULES.parts[name];
    if (!rule || doneS <= t) continue;
    const opens = doneS - (REPAIR_RULES.closedAboveHits * rule.hours * H) / speedOf(first);
    parts.push({ name, role: rule.role, doneS, closedUntilS: rule.role === "close" && opens > t ? Math.round(opens) : null });
  }
  parts.sort((a, b) => Number(b.closedUntilS !== null) - Number(a.closedUntilS !== null) || b.doneS - a.doneS || a.name.localeCompare(b.name));
  const closed = parts.flatMap((p) => (p.closedUntilS === null ? [] : [p.closedUntilS]));
  return {
    parts, first,
    closedUntilS: closed.length ? Math.max(...closed) : null,
    slowStart: parts.some((p) => p.role !== "turn"),
    slowTurn: parts.some((p) => p.role === "turn"),
    doneS: parts.length ? Math.max(...parts.map((p) => p.doneS)) : null,
  };
}

/** What a base can do at a time. The truth: for the other side's bases, the screen uses believedState. */
export function baseState(w: World, baseId: string, t = w.timeS): BaseState {
  return stateFrom(w.repairs?.[baseId], t, isFirst(w, baseId));
}

/**
 * What a look at a base shows of its damage: how much work is left on each part, as if it goes on at
 * the usual speed (a photo does not show which base the other side repairs first).
 */
export function repairsSeen(w: World, baseId: string, t: number): Repairs {
  const speed = speedOf(isFirst(w, baseId));
  return Object.fromEntries(Object.entries(w.repairs?.[baseId] ?? {}).filter(([, s]) => s > t).map(([part, s]) => [part, Math.round(t + (s - t) * speed)]));
}

/** What a base with this work left can do, for damage seen on a photo. */
export const stateOfSeen = (r: Repairs, t: number): BaseState => stateFrom(r, t, false);

/**
 * What a side thinks a base it struck can do: from its last look at the base (isr.ts, a photo or a
 * drone), plus its own crews' reports of strikes since then, taking the usual repair times. It does
 * not know what the other side repairs first, or what was repaired since.
 */
export function believedState(w: World, side: Side, baseId: string, t = w.timeS): BaseState {
  const look = w.intel[side].contacts[`base:${baseId}`]?.damage;
  const seen = look && look.s <= t ? look : undefined;
  let r: Repairs = seen?.repairs ?? {};
  const strikes = Object.values(w.missions)
    .filter((m) => m.side === side && !m.parent && m.report?.baseId === baseId && m.report.parts.length)
    .map((m) => ({ m, at: m.arriveS[m.targetIndex]! })).filter((x) => x.at <= t && (!seen || x.at > seen.s)).sort((a, b) => a.at - b.at || a.m.id.localeCompare(b.m.id));
  for (const { m, at } of strikes) {
    const size = repairSize(m.aim?.weapon ?? m.equipment);
    for (const p of m.report!.parts) for (let i = 0; i < p.hits; i++) r = addRepair(r, p.name, size, at, false);
  }
  return stateFrom(r, t, false);
}

const STOPPED: Partial<Record<UnitClass, string>> = {
  aircraft: "The runway is damaged: no aircraft can take off",
  launcher: "The tunnels are blocked: its launchers cannot fire",
  ship: "The piers are damaged: ships cannot reload there",
};

/** Until when a base is closed for aircraft (take-offs), launchers (firing) or ships (reloading); null when open for them. */
export function closedFor(w: World, baseId: string, cls: UnitClass, t = w.timeS): number | null {
  if (!w.repairs?.[baseId]) return null;
  const until = baseState(w, baseId, t).parts.filter((p) => p.closedUntilS !== null && REPAIR_RULES.parts[p.name]?.stops === cls).map((p) => p.closedUntilS!);
  return until.length ? Math.max(...until) : null;
}

/** Why aircraft, launchers or ships at a base cannot go to work now, or null. */
export function closedReason(w: World, baseId: string, cls: UnitClass, t = w.timeS): string | null {
  const until = closedFor(w, baseId, cls, t);
  return until === null ? null : `${w.deployment.bases[baseId]!.name} is closed until about ${clockText(until, w)}. ${STOPPED[cls]}.`;
}

// ------------------------------------------------------------------ repair first

export interface RepairOrder {
  country: string;
  /** The base to repair first, or null for none. */
  base: string | null;
}

/** Names the base a country repairs first: twice as fast there. The base named before goes back to the usual speed. */
export function orderRepair(w: World, o: RepairOrder): Outcome<World> {
  const c = w.deployment.countries[o.country];
  if (!c) return { ok: false, reason: "Unknown country." };
  const was = w.repairFirst?.[o.country] ?? null;
  if (was === o.base) return { ok: false, reason: o.base ? "That base is already repaired first." : "No base is repaired first now." };
  const next = o.base ? w.deployment.bases[o.base] : undefined;
  if (o.base && (!next || next.country !== o.country)) return { ok: false, reason: "That is not one of its bases." };
  if (o.base && !baseState(w, o.base).parts.length) return { ok: false, reason: `${next!.name} has nothing to repair.` };
  const t = w.timeS;
  const repairs: Record<string, Repairs> = { ...w.repairs };
  /** The work left stays the same; the time it takes changes with the speed. */
  const rescale = (id: string, factor: number) => {
    const r = repairs[id];
    if (r) repairs[id] = Object.fromEntries(Object.entries(r).map(([k, s]) => [k, s <= t ? s : Math.round(t + (s - t) * factor)]));
  };
  if (was) rescale(was, REPAIR_RULES.firstFactor);
  if (o.base) rescale(o.base, 1 / REPAIR_RULES.firstFactor);
  const { [o.country]: _old, ...rest } = w.repairFirst ?? {};
  const out: World = { ...w, repairs, repairFirst: o.base ? { ...rest, [o.country]: o.base } : rest };
  if (!o.base) return { ok: true, value: out, why: `${c.name} repairs all its bases at the same speed.` };
  const s = baseState(out, o.base);
  return { ok: true, value: out, why: `${c.name} repairs ${next!.name} first: ${REPAIR_RULES.firstFactor} times as fast, ${s.closedUntilS ? `open again about ${clockText(s.closedUntilS, w)}, ` : ""}all done about ${clockText(s.doneS!, w)}.` };
}

// ------------------------------------------------------------------ every tick

/** Radars and batteries that were knocked out come back when they are repaired. */
export function repairTick(w: World, t: number, sideOf: SideOf): World {
  if (!w.outOfAction?.some((x) => x.backS <= t)) return w;
  let world: World = { ...w, outOfAction: w.outOfAction.filter((x) => x.backS > t) };
  for (const x of w.outOfAction) {
    if (x.backS > t) continue;
    const u = world.deployment.units[x.unit];
    if (!u) continue;
    world = { ...world, deployment: { ...world.deployment, units: { ...world.deployment.units, [u.id]: { ...u, count: u.count + x.count } } } };
    if (x.group) world = { ...world, losses: { ...world.losses, [x.group]: Math.max(0, (world.losses[x.group] ?? 0) - x.count) } };
    const side = sideOf(u.mapId);
    const at = world.deployment.bases[u.base]?.name ?? u.base;
    const name = EQUIPMENT_BY_ID.get(u.equipment)?.name ?? u.name;
    if (side) world = addNote(world, side, t, x.group ? `${name} battery near ${at} has a working radar again and can fire.` : `${name} at ${at} is repaired and watching again.`);
  }
  return world;
}
