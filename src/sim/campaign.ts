/**
 * Goals, victory and defeat. Step 9.
 *
 * A war has attack goals (destroy launchers, hit missile bases) and limits (bases of yours badly hit,
 * aircraft lost, ground lost). Meeting every attack goal wins at once; breaking a limit loses at once; when time
 * runs out without the goals met, the war is lost. The score shows how close it was.
 *
 * Goals are counted with the sides from the start of the war: a base of a country that has left still counts.
 *
 * The goals belong to one side, the attacker. Seen from the other side the same war is turned round: it
 * wins when the time runs out or when it breaks one of the attacker's limits, and loses when every
 * attack goal is met (step 10). One side's victory is always the other side's defeat.
 */
import { EQUIPMENT_BY_ID, forceOf, type Campaign, type GoalDef } from "../data";
import { isFlotilla, type Side, type SideOf } from "./deployment";
import type { World } from "./missions";
import { groundOf } from "./land";
import { canLeave, leftOf } from "./politics";
import { beforeWar } from "./prewar";

export interface GoalState {
  kind: GoalDef["kind"];
  text: string;
  /** Where it stands, e.g. "2 of 3". */
  now: string;
  /** The same as a number, to hold against `goalTarget`: how many launchers, bases, aircraft or partners. */
  n: number;
  /** 0 to 1: how far an attack goal is; for a limit, how much of it is used up. */
  progress: number;
  limit: boolean;
  /** A goal of the enemy's, to be stopped: `progress` is how far the enemy is. */
  enemy?: true;
  met: boolean;
  broken: boolean;
}

export type WarOutcome = "playing" | "victory" | "defeat";

export interface WarStatus {
  goals: GoalState[];
  outcome: WarOutcome;
  reason: string;
  /** 0 to 100. */
  score: number;
  /** Game seconds left. */
  leftS: number;
  endS: number;
}

const other = (s: Side): Side => (s === "A" ? "B" : "A");
const pct = (x: number) => `${Math.round(x * 100)}%`;
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** Limits must not be broken; the other goals must be reached. */
export const isLimit = (g: GoalDef): boolean => g.kind === "defend" || g.kind === "protect" || g.kind === "aircraft" || g.kind === "coalition" || g.kind === "line";
/** The number that decides a goal: at least this many to reach it, or for a limit no more than this many. */
export function goalTarget(g: GoalDef): number {
  switch (g.kind) {
    case "launchers": case "bases": case "destroy": case "defend": case "push": return g.count;
    case "named": return g.bases.length;
    case "protect": return 0;
    case "aircraft": case "coalition": return g.max;
    case "line": return g.km;
  }
}

/** Enemy launchers destroyed and how many there were at the start. */
export function launcherCount(w: World, side: Side, sideOf: SideOf): { lost: number; total: number } {
  let lost = 0, total = 0;
  for (const u of Object.values(w.deployment.units)) {
    if (u.cls !== "launcher" || sideOf(u.mapId) !== side) continue;
    let l = 0;
    for (const [id, n] of Object.entries(w.losses)) if (id.startsWith(`grp:${u.id}#`)) l += n;
    lost += l;
    total += u.count + l;
  }
  return { lost, total };
}

/** Your aircraft lost so far, since the war began: whole flights shot down, single aircraft lost from flights, and aircraft destroyed on the ground. */
export function aircraftLost(w: World, side: Side): number {
  let n = 0;
  const from = w.beganS === undefined ? -Infinity : w.beganS ?? Infinity;
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "flight") continue;
    n += (m.downed?.filter((d) => d.s >= from).length ?? 0) + (m.lost && m.lost.s >= from ? m.count : 0);
  }
  return n + groundLosses(w, side);
}

/** Aircraft of a side destroyed on the ground by the other side's strikes. */
export function groundLosses(w: World, side: Side): number {
  let n = 0;
  for (const m of Object.values(w.missions)) {
    // A stand-off weapon's report is copied to the aircraft that released it: count it once.
    if (m.side === side || !m.report || m.parent) continue;
    for (const d of m.report.destroyed) if (d.what === "aircraft") n += d.count;
  }
  return n;
}

/** Warships of a side sunk or put out of action, and how many there were at the start. Fast boats are not counted. */
export function shipsLost(w: World, side: Side, sideOf: SideOf): { lost: number; total: number } {
  let left = 0, total = 0;
  for (const u of Object.values(w.deployment.units)) if (u.cls === "ship" && !isFlotilla(u) && sideOf(u.mapId) === side) left += u.count;
  for (const [iso, c] of Object.entries(w.deployment.countries)) {
    if (sideOf(c.mapId) !== side) continue;
    for (const u of forceOf(w, iso)?.units ?? []) if (EQUIPMENT_BY_ID.get(u.equipment)?.kind === "ship" && !isFlotilla(u)) total += Math.max(1, Math.round(u.count.value));
  }
  return { lost: Math.max(0, total - left), total };
}

/** Air defence batteries of a side that are destroyed or waiting for a new radar now, and how many there were at the start. */
export function batteriesOut(w: World, side: Side, sideOf: SideOf): { lost: number; total: number } {
  let lost = 0, total = 0;
  for (const u of Object.values(w.deployment.units)) {
    if (sideOf(u.mapId) !== side || EQUIPMENT_BY_ID.get(u.equipment)?.kind !== "air-defence") continue;
    let l = 0;
    for (const [id, n] of Object.entries(w.losses)) if (id.startsWith(`grp:${u.id}#`)) l += n;
    lost += l;
    total += u.count + l;
  }
  return { lost, total };
}

/** A goal to destroy things of the enemy's: how it reads for the side that has it (`mine`), or for the side that must stop it. */
function destroyText(what: "aircraft" | "ship" | "air-defence", count: number, total: number | null, mine: boolean): string {
  if (what === "aircraft") return mine ? `Destroy ${count} enemy aircraft, in the air or on the ground` : `The enemy wants to destroy ${count} of your aircraft, in the air or on the ground`;
  if (what === "ship") return mine ? `Sink or disable ${count} of the enemy's ${total} warships` : `The enemy wants to sink or disable ${count} of your ${total} warships`;
  return mine ? `Have ${count} of the enemy's ${total} air defence batteries out of action at the same time` : `The enemy wants ${count} of your ${total} air defence batteries out of action at the same time`;
}

/** Km as the goals show them: whole ones, and tenths below ten. */
const kms = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
const sectorsText = (n: number) => `${n} sector${n === 1 ? "" : "s"} of the front`;

const baseNames = (w: World, ids: readonly string[]) => list(ids.map((id) => (w.deployment.bases[id]?.name ?? id).replace(/ \(.*\)$/, "")));
const hitShare = (w: World, id: string) => Math.min(1, w.damage[id] ?? 0);

function basesHit(w: World, side: Side, sideOf: SideOf, share: number, kinds: string[] | null): number {
  let n = 0;
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || sideOf(c.mapId) !== side) continue;
    // A goal for ports means places on land: a ship hit at sea is not one of them.
    if (kinds && (b.atSea || !kinds.includes(b.kind))) continue;
    if ((w.damage[b.id] ?? 0) >= share) n++;
  }
  return n;
}

/** Where the war stands for one side: the campaign's player unless another is given. */
export function warStatus(w: World, c: Campaign, sideOf: SideOf, startS: number, viewer: Side = c.player): WarStatus {
  const a = attackerStatus(w, c, sideOf, startS);
  return viewer === c.attacker ? a : defenderView(w, c, sideOf, a);
}

/** The war as the other side sees it: the enemy's goals to stop, and its limits to break. */
function defenderView(w: World, c: Campaign, sideOf: SideOf, a: WarStatus): WarStatus {
  const total = launcherCount(w, other(c.attacker), sideOf).total;
  const goals: GoalState[] = c.goals.map((g, i) => {
    const st = a.goals[i]!;
    switch (g.kind) {
      case "launchers": return { ...st, limit: true, enemy: true, met: !st.met, text: `The enemy wants to destroy ${g.count} of your ${total} missile and drone launchers` };
      case "bases": return { ...st, limit: true, enemy: true, met: !st.met, text: `The enemy wants to hit ${pct(g.share)} of the aim points at ${g.count} of your ${g.baseKinds.join(" or ")} bases` };
      case "named": return { ...st, limit: true, enemy: true, met: !st.met, text: `The enemy wants to hit ${pct(g.share)} of the aim points at ${g.bases.length > 1 ? "each of these bases: " : ""}${baseNames(w, g.bases)}` };
      case "destroy": return { ...st, limit: true, enemy: true, met: !st.met, text: destroyText(g.what, g.count, g.what === "aircraft" ? null : (g.what === "ship" ? shipsLost : batteriesOut)(w, other(c.attacker), sideOf).total, false) };
      case "protect": return { ...st, limit: false, met: st.broken, broken: false, text: `Hit ${pct(g.share)} of the aim points at ${g.bases.length > 1 ? "one of these bases: " : ""}${baseNames(w, g.bases)}` };
      case "defend": { const n = st.n; return { kind: g.kind, n, limit: false, met: st.broken, broken: false, text: `Hit ${g.count + 1} enemy bases badly (${pct(g.share)} or more of their aim points)`, now: `${n} of ${g.count + 1}`, progress: Math.min(1, n / (g.count + 1)) }; }
      case "aircraft": { const n = st.n; return { kind: g.kind, n, limit: false, met: st.broken, broken: false, text: `Destroy ${g.max + 1} enemy aircraft, in the air or on the ground`, now: `${n} of ${g.max + 1}`, progress: Math.min(1, n / (g.max + 1)) }; }
      case "coalition": { const n = st.n; return { kind: g.kind, n, limit: false, met: st.broken, broken: false, text: `Make ${g.max + 1} countries leave the enemy's coalition`, now: `${n} of ${g.max + 1}`, progress: Math.min(1, n / (g.max + 1)) }; }
      case "push": return { ...st, limit: true, enemy: true, met: !st.met, text: `The enemy wants to push you back ${g.km} km in ${sectorsText(g.count)}` };
      case "line": return { ...st, limit: false, met: st.broken, broken: false, text: `Push the enemy back more than ${g.km} km in one sector of the front` };
    }
  });
  const outcome: WarOutcome = a.outcome === "playing" ? "playing" : a.outcome === "victory" ? "defeat" : "victory";
  const forced = goals.find((g) => !g.limit && g.met);
  const reason = outcome === "defeat" ? "The enemy met every goal it had."
    : outcome === "victory" ? (forced ? `The enemy had to stop. ${forced.text}: ${forced.now}.` : "You held out until the time ran out, and the enemy did not meet its goals.")
    : "";
  return { ...a, goals, outcome, reason, score: 100 - a.score };
}

/** How much of a limit is used up. With a limit of none, the first one breaks it. */
const used = (n: number, max: number) => (max > 0 ? Math.min(1, n / max) : n > 0 ? 1 : 0);

function attackerStatus(w: World, c: Campaign, sideOf: SideOf, startS: number): WarStatus {
  const me = c.attacker;
  const enemy = other(me);
  const goals: GoalState[] = c.goals.map((g) => {
    switch (g.kind) {
      case "launchers": {
        const { lost, total } = launcherCount(w, enemy, sideOf);
        return { kind: g.kind, limit: false, text: `Destroy ${g.count} of the enemy's ${total} missile and drone launchers`, now: `${lost} of ${g.count}`, progress: Math.min(1, lost / g.count), n: lost, met: lost >= g.count, broken: false };
      }
      case "bases": {
        const n = basesHit(w, enemy, sideOf, g.share, g.baseKinds);
        return { kind: g.kind, limit: false, text: `Hit ${pct(g.share)} of the aim points at ${g.count} enemy ${g.baseKinds.join(" or ")} base${g.count === 1 ? "" : "s"}`, now: `${n} of ${g.count}`, progress: Math.min(1, n / g.count), n, met: n >= g.count, broken: false };
      }
      case "named": {
        const n = g.bases.filter((id) => hitShare(w, id) >= g.share).length;
        const far = g.bases.reduce((x, id) => x + Math.min(1, hitShare(w, id) / g.share), 0) / g.bases.length;
        return { kind: g.kind, limit: false, text: `Hit ${pct(g.share)} of the aim points at ${g.bases.length > 1 ? "each of these bases: " : ""}${baseNames(w, g.bases)}`, now: g.bases.length > 1 ? `${n} of ${g.bases.length}` : `${pct(hitShare(w, g.bases[0]!))} of ${pct(g.share)}`, progress: far, n, met: n >= g.bases.length, broken: false };
      }
      case "destroy": {
        const { lost, total } = g.what === "aircraft" ? { lost: aircraftLost(w, enemy), total: null } : (g.what === "ship" ? shipsLost : batteriesOut)(w, enemy, sideOf);
        return { kind: g.kind, limit: false, text: destroyText(g.what, g.count, total, true), now: `${lost} of ${g.count}`, progress: Math.min(1, lost / g.count), n: lost, met: lost >= g.count, broken: false };
      }
      case "protect": {
        const worst = Math.max(...g.bases.map((id) => hitShare(w, id)));
        const n = g.bases.filter((id) => hitShare(w, id) >= g.share).length;
        return { kind: g.kind, limit: true, text: `Keep ${g.bases.length > 1 ? "each of these bases" : baseNames(w, g.bases)} below ${pct(g.share)} hit${g.bases.length > 1 ? `: ${baseNames(w, g.bases)}` : ""}`, now: `${pct(worst)} of ${pct(g.share)}`, progress: Math.min(1, worst / g.share), n, met: n === 0, broken: n > 0 };
      }
      case "defend": {
        const n = basesHit(w, me, sideOf, g.share, null);
        return { kind: g.kind, limit: true, text: `No more than ${g.count} of your bases badly hit (${pct(g.share)} or more)`, now: `${n} of ${g.count}`, progress: used(n, g.count), n, met: n <= g.count, broken: n > g.count };
      }
      case "aircraft": {
        const n = aircraftLost(w, me);
        return { kind: g.kind, limit: true, text: `Lose no more than ${g.max} aircraft`, now: `${n} of ${g.max}`, progress: used(n, g.max), n, met: n <= g.max, broken: n > g.max };
      }
      case "coalition": {
        const n = leftOf(w, me).length;
        const could = Object.entries(w.deployment.countries).filter(([iso, x]) => sideOf(x.mapId) === me && canLeave(w, iso)).length;
        return { kind: g.kind, limit: true, text: `No more than ${g.max} of your ${could} partners leave the war`, now: `${n} of ${g.max}`, progress: used(n, g.max), n, met: n <= g.max, broken: n > g.max };
      }
      case "push": {
        const gained = groundOf(w, me, sideOf).map((x) => Math.max(0, x.km)).sort((a, b) => b - a);
        const n = gained.filter((x) => x >= g.km).length;
        const far = gained.slice(0, g.count).reduce((sum, x) => sum + Math.min(1, x / g.km), 0) / g.count;
        return { kind: g.kind, limit: false, text: `Push the front ${g.km} km forward in ${sectorsText(g.count)}`, now: g.count > 1 ? `${n} of ${g.count}` : `${kms(gained[0] ?? 0)} of ${g.km} km`, progress: far, n, met: n >= g.count, broken: false };
      }
      case "line": {
        const n = Math.max(0, ...groundOf(w, me, sideOf).map((x) => -x.km));
        return { kind: g.kind, limit: true, text: `Do not let the enemy push the front back more than ${g.km} km in any sector`, now: `${kms(n)} of ${g.km} km`, progress: used(n, g.km), n, met: n <= g.km, broken: n > g.km };
      }
    }
  });
  // Before the war its days do not run.
  const before = beforeWar(w);
  const endS = (before ? w.timeS : startS) + c.lengthH * 3600;
  const leftS = Math.max(0, endS - w.timeS);
  const attack = goals.filter((g) => !g.limit);
  const limits = goals.filter((g) => g.limit);
  const broken = limits.find((g) => g.broken);
  let outcome: WarOutcome = "playing";
  let reason = "";
  if (before) outcome = "playing";
  else if (broken) { outcome = "defeat"; reason = broken.kind === "protect" ? `Limit broken: ${broken.text}. It is at ${broken.now.split(" ")[0]}.` : `Limit broken: ${broken.text.toLowerCase()}. You have ${broken.now}.`; }
  else if (attack.every((g) => g.met)) { outcome = "victory"; reason = "Every goal met."; }
  else if (leftS <= 0) { outcome = "defeat"; reason = `Time ran out with ${attack.filter((g) => !g.met).length} goal${attack.filter((g) => !g.met).length === 1 ? "" : "s"} not met.`; }
  const attackScore = attack.reduce((s, g) => s + g.progress, 0) / Math.max(1, attack.length);
  const limitScore = limits.reduce((s, g) => s + (1 - g.progress), 0) / Math.max(1, limits.length);
  // A made war can do without limits: then only the goals count.
  const score = Math.round(Math.max(0, Math.min(100, limits.length ? 70 * attackScore + 30 * limitScore : 100 * attackScore)));
  return { goals, outcome, reason, score, leftS, endS };
}
