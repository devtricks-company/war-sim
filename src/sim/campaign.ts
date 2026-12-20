/**
 * Goals, victory and defeat. Step 9.
 *
 * A war has attack goals (destroy launchers, hit missile bases) and limits (bases of yours badly hit,
 * aircraft lost). Meeting every attack goal wins at once; breaking a limit loses at once; when time
 * runs out without the goals met, the war is lost. The score shows how close it was.
 */
import type { Campaign, GoalDef } from "../data";
import type { Side, SideOf } from "./deployment";
import type { World } from "./missions";

export interface GoalState {
  kind: GoalDef["kind"];
  text: string;
  /** Where it stands, e.g. "2 of 3". */
  now: string;
  /** 0 to 1: how far an attack goal is; for a limit, how much of it is used up. */
  progress: number;
  limit: boolean;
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

/** Your aircraft lost so far: whole flights shot down, single aircraft lost from flights, and aircraft destroyed on the ground. */
export function aircraftLost(w: World, side: Side): number {
  let n = 0;
  for (const m of Object.values(w.missions)) {
    if (m.side !== side || m.kind !== "flight") continue;
    n += (m.downed?.length ?? 0) + (m.lost ? m.count : 0);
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

function basesHit(w: World, side: Side, sideOf: SideOf, share: number, kinds: string[] | null): number {
  let n = 0;
  for (const b of Object.values(w.deployment.bases)) {
    const c = w.deployment.countries[b.country];
    if (!c || sideOf(c.mapId) !== side) continue;
    if (kinds && !kinds.includes(b.kind)) continue;
    if ((w.damage[b.id] ?? 0) >= share) n++;
  }
  return n;
}

export function warStatus(w: World, c: Campaign, sideOf: SideOf, startS: number): WarStatus {
  const me = c.player;
  const enemy = other(me);
  const goals: GoalState[] = c.goals.map((g) => {
    switch (g.kind) {
      case "launchers": {
        const { lost, total } = launcherCount(w, enemy, sideOf);
        return { kind: g.kind, limit: false, text: `Destroy ${g.count} of the enemy's ${total} missile and drone launchers`, now: `${lost} of ${g.count}`, progress: Math.min(1, lost / g.count), met: lost >= g.count, broken: false };
      }
      case "bases": {
        const n = basesHit(w, enemy, sideOf, g.share, g.baseKinds);
        return { kind: g.kind, limit: false, text: `Hit ${pct(g.share)} of the aim points at ${g.count} enemy ${g.baseKinds.join(" or ")} bases`, now: `${n} of ${g.count}`, progress: Math.min(1, n / g.count), met: n >= g.count, broken: false };
      }
      case "defend": {
        const n = basesHit(w, me, sideOf, g.share, null);
        return { kind: g.kind, limit: true, text: `No more than ${g.count} of your bases badly hit (${pct(g.share)} or more)`, now: `${n} of ${g.count}`, progress: Math.min(1, n / g.count), met: n <= g.count, broken: n > g.count };
      }
      case "aircraft": {
        const n = aircraftLost(w, me);
        return { kind: g.kind, limit: true, text: `Lose no more than ${g.max} aircraft`, now: `${n} of ${g.max}`, progress: Math.min(1, n / g.max), met: n <= g.max, broken: n > g.max };
      }
    }
  });
  const endS = startS + c.lengthH * 3600;
  const leftS = Math.max(0, endS - w.timeS);
  const attack = goals.filter((g) => !g.limit);
  const limits = goals.filter((g) => g.limit);
  const broken = limits.find((g) => g.broken);
  let outcome: WarOutcome = "playing";
  let reason = "";
  if (broken) { outcome = "defeat"; reason = `Limit broken: ${broken.text.toLowerCase()}. You have ${broken.now}.`; }
  else if (attack.every((g) => g.met)) { outcome = "victory"; reason = "Every goal met."; }
  else if (leftS <= 0) { outcome = "defeat"; reason = `Time ran out with ${attack.filter((g) => !g.met).length} goal${attack.filter((g) => !g.met).length === 1 ? "" : "s"} not met.`; }
  const attackScore = attack.reduce((s, g) => s + g.progress, 0) / Math.max(1, attack.length);
  const limitScore = limits.reduce((s, g) => s + (1 - g.progress), 0) / Math.max(1, limits.length);
  const score = Math.round(Math.max(0, Math.min(100, 70 * attackScore + 30 * limitScore)));
  return { goals, outcome, reason, score, leftS, endS };
}
