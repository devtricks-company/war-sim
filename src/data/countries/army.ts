import { EQUIPMENT_BY_ID } from "../equipment";
import { r } from "../sourced";
import type { CountryForces } from "./schema";

/**
 * A short way to write down army groups (step 14, land part): one entry per place, with its tanks, vehicles, guns
 * and infantry teams, instead of a base and five units each. Armies publish neither who stands where nor how many
 * vehicles work, so every number here is a game estimate: the published total of a type, split by hand.
 */
export interface ArmyGroup {
  id: string;
  /** Full name, and a short one for its units. */
  name: string;
  short: string;
  at: readonly [number, number];
  /** front: it faces the enemy in a sector (src/data/fronts.ts). army: a reserve behind the front, which goes there by road. */
  kind?: "front" | "army";
  host?: string;
  occupied?: true;
  /** What is known about the troops here, and where that is written. */
  source: string;
  note: string;
  troops: readonly (readonly [equipment: string, lo: number, hi: number])[];
}

const FRONT = "Game position about 14 km behind the front. ";
const BEHIND = "Game position of a reserve, chosen by us. ";

export function army(date: string, groups: readonly ArmyGroup[]): Pick<CountryForces, "bases" | "units"> {
  const troops = (g: ArmyGroup): CountryForces["units"] => g.troops.map(([equipment, lo, hi]) => unitOf(date, g.id, g.short, g.source, equipment, lo, hi));
  return {
    bases: groups.map((g) => ({
      id: g.id, name: g.name, lat: g.at[0], lon: g.at[1], kind: g.kind ?? "front", source: g.source, note: (g.kind === "army" ? BEHIND : FRONT) + g.note,
      ...(g.host ? { host: g.host } : {}), ...(g.occupied ? { occupied: true as const } : {}),
    })),
    units: groups.flatMap(troops),
  };
}

/** Troops of one country in a group that belongs to another, like the German brigade in Lithuania: `base` is "ISO:base". */
export const guests = (date: string, base: string, short: string, source: string, troops: ArmyGroup["troops"]): CountryForces["units"] =>
  troops.map(([equipment, lo, hi]) => ({ ...unitOf(date, base.split(":").at(-1)!, short, source, equipment, lo, hi), base }));

function unitOf(date: string, base: string, short: string, source: string, equipment: string, lo: number, hi: number): CountryForces["units"][number] {
  const e = EQUIPMENT_BY_ID.get(equipment);
  return {
    id: `${base}-${equipment}`, name: `${e?.name ?? equipment}, ${short}`, equipment, base,
    count: r(lo, hi, source, { estimate: true, date, note: e?.kind === "ground" && e.role === "infantry" ? "Game estimate. One team stands for about a platoon" : "Game estimate: the army's total is known roughly, how much of it is here is not" }),
  };
}
