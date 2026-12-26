/**
 * Trying out a war: the computer plays both sides a few times, so that the maker of a scenario sees whether
 * its goals can be reached and are not too easy (step 13).
 *
 * A trial keeps the count of every goal at every hour and plays on to the end whatever happens, so other
 * numbers for the goals can be tried on the same wars at once, without playing them again (`fairGoals`).
 */
import type { Campaign, GoalDef } from "../data";
import { goalTarget, isLimit, warStatus } from "./campaign";
import type { SideOf } from "./deployment";
import { step, type World } from "./missions";

const H = 3600;

export interface TrialRun {
  seed: number;
  /** The number of every goal (GoalState.n) after each hour. */
  hours: number[][];
}

/** Plays one war with the computer on both sides, one hour at each call of `next`, so the screen can stay alive in between. */
export function* trial(start: World, c: Campaign, seed: number, sideOf: SideOf): Generator<number, TrialRun> {
  let w: World = { ...start, seed, ai: Object.keys(start.deployment.countries).filter((iso) => sideOf(start.deployment.countries[iso]!.mapId)).sort() };
  const hours: number[][] = [];
  for (let h = 1; h <= c.lengthH; h++) {
    w = step(w, H, sideOf);
    hours.push(warStatus(w, c, sideOf, 0, c.attacker).goals.map((g) => g.n));
    yield h;
  }
  return { seed, hours };
}

export interface TrialEnd {
  /** The side with the goals reached them all, before it broke a limit and in time. */
  won: boolean;
  /** Game hour in which it was decided. */
  hour: number;
  /** The limit that was broken, by its place among the goals; null when the war was won or time ran out. */
  broke: number | null;
}

/** How a trial would have ended with these goals. */
export function endOf(run: TrialRun, goals: readonly GoalDef[]): TrialEnd {
  const target = goals.map(goalTarget), limit = goals.map(isLimit);
  for (let h = 0; h < run.hours.length; h++) {
    const n = run.hours[h]!;
    const broke = goals.findIndex((_, i) => limit[i] && n[i]! > target[i]!);
    if (broke >= 0) return { won: false, hour: h + 1, broke };
    if (goals.every((_, i) => limit[i] || n[i]! >= target[i]!)) return { won: true, hour: h + 1, broke: null };
  }
  return { won: false, hour: run.hours.length, broke: null };
}

const quantile = (xs: readonly number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.round(q * (s.length - 1))] ?? 0; };
/** Goals whose number the trial may set. Named bases are what they are. */
const free = (g: GoalDef) => g.kind !== "named" && g.kind !== "protect";
const withTarget = (g: GoalDef, n: number): GoalDef => {
  switch (g.kind) {
    case "launchers": case "bases": case "destroy": return { ...g, count: Math.max(1, n) };
    case "defend": return { ...g, count: Math.max(1, n), countVsPerson: Math.max(1, n) };
    case "aircraft": case "coalition": return { ...g, max: Math.max(1, n) };
    default: return g;
  }
};

/**
 * Numbers for the goals with which each side wins about as often in these trials: the goals near what was
 * reached, the limits near what was lost. Null when no numbers do that (one side wins whatever they are).
 */
export function fairGoals(runs: readonly TrialRun[], goals: readonly GoalDef[]): GoalDef[] | null {
  if (!runs.length) return null;
  const last = goals.map((_, i) => runs.map((r) => r.hours.at(-1)?.[i] ?? 0));
  // Wars that would end at once are no fun either: an hour or two in, nothing has been decided yet.
  const good = (ends: TrialEnd[]) => ends.every((e) => e.hour >= Math.min(12, (runs[0]!.hours.length) / 3));
  let best: { goals: GoalDef[]; score: number } | null = null;
  for (const reach of [1.1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) for (const lose of [0.8, 1, 1.2, 1.5, 2]) {
    const tried = goals.map((g, i) => (free(g) ? withTarget(g, Math.round(quantile(last[i]!, 0.5) * (isLimit(g) ? lose : reach))) : g));
    // A goal that nobody came near is not in the war at all: leave such numbers out.
    if (tried.some((g, i) => !isLimit(g) && Math.max(...last[i]!) < goalTarget(g))) continue;
    const ends = runs.map((r) => endOf(r, tried));
    const share = ends.filter((e) => e.won).length / runs.length;
    if (share === 0 || share === 1 || !good(ends)) continue;
    const score = Math.abs(share - 0.5) * 10 + Math.abs(reach - 0.8) + Math.abs(lose - 1.2) * 0.5;
    if (!best || score < best.score) best = { goals: tried, score };
  }
  return best?.goals ?? null;
}
