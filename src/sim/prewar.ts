/**
 * The time before the war (Jay asked 31 Dec 2026).
 *
 * A war can begin with a time to get ready that has its own clock and no limit. The days of the war are
 * counted only from the moment the player presses Start the war (order "begin"). Until then:
 *
 * - nobody attacks, the computer included: no strike, missile, torpedo or boat attack can be ordered, ships,
 *   coastal batteries and submarines hold their fire, and the fronts stand still;
 * - both sides move, hide and look around as they do during the war;
 * - air defence fires only at aircraft that fly over land of its own side. A flight that stays outside is safe;
 * - no new weapons are delivered, so waiting longer changes the stocks of neither side;
 * - what is lost does not count in the goals.
 *
 * Wars with goals, wars made in the builder and free play all have it. In free play there are no days to count, but
 * nobody attacks before the button either.
 *
 * `World.beganS` says when the war began: null while it has not, and not set in games without such a time
 * (the war began when the clock did).
 */
import { countryAt, heldAt, regionOf } from "../data";
import type { LatLon, Outcome, Side, SideOf } from "./deployment";
import { missionAt, type Mission, type World } from "./missions";
import { addNote } from "./recon";

export type WarClock = Pick<World, "beganS">;

const DAY = 86400;

/** Whether the war has not begun yet: the time to get ready. */
export const beforeWar = (w: WarClock): boolean => w.beganS === null;

/** Game time at which the war began. 0 while it has not. */
export const warStartS = (w: WarClock): number => w.beganS ?? 0;

/** Why an attack cannot be ordered yet. */
export const NOT_YET = "The war has not begun, and until then nobody attacks. Press Start the war at the top first.";

/** The refusal of an attack before the war, or null when the war is on. */
export const tooEarly = (w: WarClock): { ok: false; reason: string } | null => (beforeWar(w) ? { ok: false, reason: NOT_YET } : null);

/** "Day 2, 14:30" of the war, or "Prep day 2, 14:30" for a moment before it began. */
export function clockText(s: number, w: WarClock): string {
  const m = Math.floor(s / 60);
  const prep = beforeWar(w) || s < warStartS(w);
  const d = Math.floor(m / 1440) + 1 - (prep ? 0 : Math.floor(warStartS(w) / DAY)), h = Math.floor((m % 1440) / 60), min = m % 60;
  return `${prep ? "Prep day" : "Day"} ${d}, ${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Starts the war: its days are counted from now. */
export function orderBegin(w: World): Outcome<World> {
  if (!beforeWar(w)) return { ok: false, reason: "The war has begun already." };
  const text = "The war begins.";
  return { ok: true, why: text, value: addNote(addNote({ ...w, beganS: w.timeS }, "A", w.timeS, text), "B", w.timeS, text) };
}

/** The side that a point on land belongs to, or holds. */
export function landOf(w: Pick<World, "region">, p: LatLon, sideOf: SideOf): Side | undefined {
  const held = heldAt(regionOf(w).held, p.lat, p.lon);
  if (held) return sideOf(held.by);
  const c = countryAt(p.lat, p.lon);
  return c && sideOf(c.id);
}

/** Whether a flight crosses land of a side, looked at every ten minutes of its way. Before the war it is shot at only there. */
export function crosses(w: Pick<World, "region">, m: Mission, side: Side, sideOf: SideOf): boolean {
  for (let t = m.leaveS[0]!; t < m.arriveS.at(-1)!; t += 600) if (landOf(w, missionAt(m, t).position, sideOf) === side) return true;
  return false;
}
