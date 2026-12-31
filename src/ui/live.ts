import type { World } from "../sim";

/**
 * Engagements that were just decided are shown in 3D by themselves, one after the other, while the clock of the war
 * waits. This says which ones, and in what order.
 */
export const LIVE = {
  /** Most that wait to be shown. A large wave decides more at once than anybody wants to sit through: the rest is in the list. */
  most: 4,
  /** How long the result stays before the next one begins or the clock goes on, and how much longer the last one stays before the view goes back, milliseconds. */
  gapMs: 2500,
  stayMs: 3500,
  /** How long each thing that goes on now is shown, when there is more than one. */
  turnMs: 12_000,
} as const;

export interface Waiting { key: string; /** War time it happened. */ s: number; weight: number }

/** The line with the new ones in it: the greatest when there are too many, in the order they happened. Pure. */
export function lineUp<T extends Waiting>(line: readonly T[], news: readonly T[]): T[] {
  const all = [...line, ...news.filter((x) => !line.some((y) => y.key === x.key))];
  return all.sort((a, b) => b.weight - a.weight || b.s - a.s || a.key.localeCompare(b.key)).slice(0, LIVE.most).sort((a, b) => a.s - b.s || b.weight - a.weight || a.key.localeCompare(b.key));
}

/** Whether a fight ended between two moments: a strike or attack was decided, or an aircraft or boat was lost. A quick look, for every step of the clock. Pure. */
export function decided(before: World, now: World): boolean {
  if (before.missions !== now.missions) for (const id in now.missions) {
    const m = now.missions[id]!, old = before.missions[id];
    if (m !== old && ((m.result !== null && !old?.result) || (m.lost && !old?.lost) || (m.downed?.length ?? 0) > (old?.downed?.length ?? 0))) return true;
  }
  if (before.boats !== now.boats) for (const id in now.boats?.raids) if (now.boats!.raids[id]!.sunk.length > (before.boats?.raids[id]?.sunk.length ?? 0)) return true;
  return false;
}
